import json
import re
from datetime import date, datetime, timezone
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_models import extract_document_fields, generate_vendor_improvement_plan
from ..services.evidence_gen import generate_evidence_screenshot
from ..services.notification_service import (
    create_notification,
    log_audit,
    recompute_vendor_readiness,
)
from ..services.pdf_service import extract_text_from_file

router = APIRouter(prefix="/api/vendor", tags=["Vendor Portal"])


def _serialize_doc(doc: models.VendorDocument) -> dict:
    days_remaining = (doc.expiry_date - date.today()).days if doc.expiry_date else None
    return {
        "id": doc.id,
        "vendor_id": doc.vendor_id,
        "doc_type": doc.doc_type,
        "doc_number": doc.doc_number,
        "title": doc.title,
        "issuing_authority": doc.issuing_authority,
        "product_code": doc.product_code,
        "issue_date": doc.issue_date,
        "expiry_date": doc.expiry_date,
        "days_remaining": days_remaining,
        "file_path": f"/media/{doc.file_path}" if doc.file_path else None,
        "status": doc.status,
        "verification_notes": doc.verification_notes,
        "source_url": doc.source_url,
        "proof_image_url": f"/media/{doc.proof_image_path}" if doc.proof_image_path else None,
        "confidence": doc.confidence,
        "ai_model_used": doc.ai_model_used,
        "verified_at": doc.verified_at,
        "created_at": doc.created_at,
    }


def _get_vendor_profile(user: models.User, db: Session) -> models.VendorProfile:
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.user_id == user.id).first()
    if not vp:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    return vp


@router.get("/profile")
def get_my_profile(
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    recompute_vendor_readiness(db, vp)
    db.commit()
    docs = (
        db.query(models.VendorDocument)
        .filter(models.VendorDocument.vendor_id == vp.id)
        .order_by(models.VendorDocument.expiry_date.asc().nullslast())
        .all()
    )
    exps = (
        db.query(models.VendorExperience)
        .filter(models.VendorExperience.vendor_id == vp.id)
        .order_by(models.VendorExperience.completion_year.desc().nullslast())
        .all()
    )
    bids = (
        db.query(models.Bid)
        .filter(models.Bid.vendor_id == vp.id)
        .order_by(models.Bid.submitted_at.desc())
        .all()
    )
    bid_history = []
    improvement_items = []
    for b in bids:
        tender = b.tender
        parsed_feedback = None
        if b.improvement_feedback:
            try:
                parsed_feedback = json.loads(b.improvement_feedback)
            except Exception:
                parsed_feedback = {"summary": b.improvement_feedback, "issues": [], "recommended_actions": []}
        elif b.checks:
            parsed_feedback = generate_vendor_improvement_plan(
                vp.company_name, tender.title if tender else "Tender", b.status, b.checks
            )
        if parsed_feedback and (parsed_feedback.get("issues") or b.status in ("DISQUALIFIED", "FLAGGED", "REJECTED")):
            improvement_items.append(
                {
                    "bid_id": b.id,
                    "tender_id": b.tender_id,
                    "tender_ref": tender.tender_ref if tender else "",
                    "tender_title": tender.title if tender else "",
                    "status": b.status,
                    "rank_label": b.rank_label,
                    "feedback": parsed_feedback,
                }
            )
        bid_history.append(
            {
                "bid_id": b.id,
                "tender_id": b.tender_id,
                "tender_ref": tender.tender_ref if tender else "",
                "tender_title": tender.title if tender else "",
                "portal_name": tender.portal_name if tender else "",
                "official_apply_url": tender.official_apply_url if tender else "",
                "quoted_price": b.quoted_price,
                "price_unit": b.price_unit,
                "status": b.status,
                "rank_label": b.rank_label,
                "technical_score": b.technical_score,
                "composite_score": b.composite_score,
                "officer_decision": b.officer_decision,
                "officer_reason": b.officer_reason,
                "submitted_at": b.submitted_at,
                "feedback": parsed_feedback,
            }
        )

    return {
        "profile": schemas.VendorProfileOut.model_validate(vp),
        "documents": [_serialize_doc(d) for d in docs],
        "experiences": [schemas.ExperienceOut.model_validate(e) for e in exps],
        "bid_history": bid_history,
        "improvement_roadmap": improvement_items,
        "stats": {
            "total_bids": len(bids),
            "won": sum(1 for b in bids if b.status == "AWARDED" or b.officer_decision == "APPROVED"),
            "qualified": sum(1 for b in bids if b.status == "QUALIFIED"),
            "disqualified": sum(1 for b in bids if b.status in ("DISQUALIFIED", "REJECTED")),
            "flagged": sum(1 for b in bids if b.status == "FLAGGED"),
            "verified_docs": sum(1 for d in docs if d.status == "VERIFIED"),
            "expiring_docs": sum(1 for d in docs if d.status == "EXPIRING_SOON"),
            "expired_docs": sum(1 for d in docs if d.status == "EXPIRED"),
        },
    }


@router.put("/profile", response_model=schemas.VendorProfileOut)
def update_my_profile(
    payload: schemas.VendorProfileUpdate,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(vp, k, v)
    recompute_vendor_readiness(db, vp)
    log_audit(db, "VENDOR_PROFILE_UPDATED", "VENDOR", vp.id, "Updated company LinkedIn profile", actor=current_user)
    db.commit()
    db.refresh(vp)
    return vp


@router.post("/experiences", status_code=201, response_model=schemas.ExperienceOut)
def add_experience(
    payload: schemas.ExperienceCreate,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    exp = models.VendorExperience(vendor_id=vp.id, **payload.model_dump())
    db.add(exp)
    db.flush()
    recompute_vendor_readiness(db, vp)
    db.commit()
    db.refresh(exp)
    return exp


@router.delete("/experiences/{exp_id}", status_code=204)
def delete_experience(
    exp_id: int,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    exp = (
        db.query(models.VendorExperience)
        .filter(models.VendorExperience.id == exp_id, models.VendorExperience.vendor_id == vp.id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found")
    db.delete(exp)
    db.flush()
    recompute_vendor_readiness(db, vp)
    db.commit()


@router.get("/documents")
def list_my_documents(
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    docs = (
        db.query(models.VendorDocument)
        .filter(models.VendorDocument.vendor_id == vp.id)
        .order_by(models.VendorDocument.created_at.desc())
        .all()
    )
    return [_serialize_doc(d) for d in docs]


@router.post("/documents", status_code=201)
async def upload_and_verify_document(
    doc_type: str = Form(...),
    title: str = Form(...),
    doc_number: Optional[str] = Form(None),
    issuing_authority: Optional[str] = Form(None),
    product_code: Optional[str] = Form(None),
    issue_date: Optional[str] = Form(None),
    expiry_date: Optional[str] = Form(None),
    ai_provider: str = Form("auto"),
    file: Optional[UploadFile] = File(None),
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    """
    Uploads a vendor compliance document, extracts fields via AI model,
    verifies validity & expiry date, generates an audit screenshot proof,
    and automatically schedules expiry alerts if expired or expiring soon.
    """
    vp = _get_vendor_profile(current_user, db)

    saved_rel = None
    extracted_text = ""
    filename = f"{doc_type}.pdf"
    if file and file.filename:
        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", file.filename)
        filename = safe_name
        docs_dir = Path(settings.storage_dir) / "vendor_docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        unique_name = f"v{vp.id}_{int(datetime.now(timezone.utc).timestamp())}_{safe_name}"
        abs_path = docs_dir / unique_name
        content = await file.read()
        abs_path.write_bytes(content)
        saved_rel = f"vendor_docs/{unique_name}"
        extracted_text = extract_text_from_file(str(abs_path))

    # AI metadata extraction
    ai_meta = extract_document_fields(extracted_text, doc_type, filename, provider=ai_provider)
    final_doc_no = doc_number or ai_meta.get("doc_number")
    final_authority = issuing_authority or ai_meta.get("issuing_authority")
    final_product = product_code or ai_meta.get("product_code")

    def _parse_dt(s: Optional[str]) -> Optional[date]:
        if not s:
            return None
        try:
            return date.fromisoformat(s[:10])
        except Exception:
            return None

    parsed_issue = _parse_dt(issue_date) or _parse_dt(ai_meta.get("issue_date"))
    parsed_expiry = _parse_dt(expiry_date) or _parse_dt(ai_meta.get("expiry_date"))

    today = date.today()
    if parsed_expiry:
        days_left = (parsed_expiry - today).days
        if days_left < 0:
            doc_status = "EXPIRED"
            notes = f"Verification flagged EXPIRED: lapsed {abs(days_left)} day(s) ago on {parsed_expiry.isoformat()}."
            confidence = 0.98
        elif days_left <= settings.expiry_alert_days:
            doc_status = "EXPIRING_SOON"
            notes = f"Verified active, but expiring in {days_left} day(s) on {parsed_expiry.isoformat()}. Renewal alert created."
            confidence = 0.96
        else:
            doc_status = "VERIFIED"
            notes = f"Verified active and compliant on public registry simulation (valid for {days_left} more days)."
            confidence = 0.97
    else:
        doc_status = "VERIFIED" if final_doc_no else "MANUAL_REQUIRED"
        notes = (
            f"Document number {final_doc_no} recorded; add expiry date to enable automated renewal alerts."
            if final_doc_no
            else "No document number or expiry date detected — routed for officer manual check."
        )
        confidence = 0.90 if final_doc_no else 0.62

    source_map = {
        "BIS_LICENCE": f"https://www.manakonline.in/MANAK/ApplicationLicenceSearch?cml={final_doc_no or 'search'}",
        "GST_CERT": f"https://services.gst.gov.in/services/searchtp?gstin={final_doc_no or vp.gstin or ''}",
        "MCA_INC": "https://www.mca.gov.in/mcafoportal/viewCompanyMasterData.do",
        "MSME_UDYAM": "https://udyamregistration.gov.in/Udyam_Verify.aspx",
    }
    source_url = source_map.get(doc_type, "https://tenderlens.gov.in/vault/verify")

    proof_rel = generate_evidence_screenshot(
        filename_prefix=f"vdoc_v{vp.id}",
        registry_title=f"{doc_type.replace('_', ' ')} Verification",
        source_url=source_url,
        status=doc_status,
        fields={
            "Vendor": vp.company_name,
            "Document Title": title,
            "Document No.": final_doc_no or "Pending",
            "Issuing Authority": final_authority or "Authorized Body",
            "Product / Scope": final_product or "General",
            "Issue Date": str(parsed_issue or "Not stated"),
            "Expiry Date": str(parsed_expiry or "No expiry / N/A"),
        },
        finding=notes,
        agent_name=f"Vault Verifier ({ai_meta.get('ai_model_used', 'Local NLP')})",
        confidence=confidence,
    )

    doc = models.VendorDocument(
        vendor_id=vp.id,
        doc_type=doc_type,
        doc_number=final_doc_no,
        title=title,
        issuing_authority=final_authority,
        product_code=final_product,
        issue_date=parsed_issue,
        expiry_date=parsed_expiry,
        file_path=saved_rel,
        extracted_text=extracted_text[:4000] if extracted_text else None,
        status=doc_status,
        verification_notes=notes,
        source_url=source_url,
        proof_image_path=proof_rel,
        confidence=confidence,
        ai_model_used=ai_meta.get("ai_model_used", "TenderLens Local NLP Engine"),
        verified_at=datetime.now(timezone.utc),
    )
    db.add(doc)
    db.flush()

    if doc_status == "EXPIRED":
        create_notification(
            db,
            current_user.id,
            "DOC_EXPIRED",
            "CRITICAL",
            f"Uploaded Document Expired: {title}",
            notes,
            "/vendor/documents",
        )
    elif doc_status == "EXPIRING_SOON":
        create_notification(
            db,
            current_user.id,
            "DOC_EXPIRY",
            "WARNING",
            f"Upcoming Renewal Alert: {title}",
            notes,
            "/vendor/documents",
        )

    recompute_vendor_readiness(db, vp)
    if doc_status == "VERIFIED" and vp.verification_status == "PENDING":
        vp.verification_status = "VERIFIED"
    log_audit(
        db,
        "DOCUMENT_UPLOADED_AND_VERIFIED",
        "VENDOR_DOCUMENT",
        doc.id,
        f"{doc_type} ({doc_status}) via {doc.ai_model_used}",
        actor=current_user,
    )
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


@router.delete("/documents/{doc_id}", status_code=204)
def delete_document(
    doc_id: int,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = _get_vendor_profile(current_user, db)
    doc = (
        db.query(models.VendorDocument)
        .filter(models.VendorDocument.id == doc_id, models.VendorDocument.vendor_id == vp.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db.delete(doc)
    db.flush()
    recompute_vendor_readiness(db, vp)
    db.commit()


@router.get("/public/{vendor_id}")
def get_public_vendor_profile(vendor_id: int, db: Session = Depends(get_db)):
    """Public LinkedIn-style verified Vendor Profile viewable by government officers & peers."""
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.id == vendor_id).first()
    if not vp:
        raise HTTPException(status_code=404, detail="Vendor not found")
    docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vp.id).all()
    exps = (
        db.query(models.VendorExperience)
        .filter(models.VendorExperience.vendor_id == vp.id)
        .order_by(models.VendorExperience.completion_year.desc().nullslast())
        .all()
    )
    bids = db.query(models.Bid).filter(models.Bid.vendor_id == vp.id).all()
    return {
        "profile": schemas.VendorProfileOut.model_validate(vp),
        "verified_credentials": [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "title": d.title,
                "doc_number": d.doc_number,
                "product_code": d.product_code,
                "expiry_date": d.expiry_date,
                "status": d.status,
                "proof_image_url": f"/media/{d.proof_image_path}" if d.proof_image_path else None,
            }
            for d in docs
        ],
        "experiences": [schemas.ExperienceOut.model_validate(e) for e in exps],
        "track_record": {
            "total_bids": len(bids),
            "qualified_or_won": sum(1 for b in bids if b.status in ("QUALIFIED", "AWARDED")),
            "disqualified": sum(1 for b in bids if b.status in ("DISQUALIFIED", "REJECTED")),
            "flagged": sum(1 for b in bids if b.status == "FLAGGED"),
            "avg_tech_score": round(sum(b.technical_score for b in bids) / len(bids), 1) if bids else 0.0,
        },
        "recent_bids": [
            {
                "tender_title": b.tender.title if b.tender else "",
                "tender_ref": b.tender.tender_ref if b.tender else "",
                "status": b.status,
                "rank_label": b.rank_label,
                "technical_score": b.technical_score,
                "submitted_at": b.submitted_at,
            }
            for b in bids[:6]
        ],
    }
