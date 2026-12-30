import json
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_provider import ai_provider
from ..services.notification_service import log_audit, recompute_vendor_readiness
from ..services.pdf_service import extract_text_with_ocr
from ..services.upload_security import validate_and_save_upload

router = APIRouter(prefix="/api/vendor", tags=["Vendor Portal"])


def _serialize_doc(doc: models.VendorDocument) -> dict:
    eff_expiry = doc.expiry_date or doc.extracted_expiry_date
    days_remaining = (eff_expiry - date.today()).days if eff_expiry else None
    return {
        "id": doc.id,
        "vendor_id": doc.vendor_id,
        "doc_type": doc.doc_type,
        "title": doc.title,
        # Vendor claims (NOT proof)
        "doc_number": doc.doc_number,
        "issuing_authority": doc.issuing_authority,
        "product_code": doc.product_code,
        "issue_date": doc.issue_date,
        "expiry_date": doc.expiry_date,
        # AI extracted fields (pending vendor confirm)
        "extracted_doc_number": doc.extracted_doc_number,
        "extracted_authority": doc.extracted_authority,
        "extracted_product_code": doc.extracted_product_code,
        "extracted_issue_date": doc.extracted_issue_date,
        "extracted_expiry_date": doc.extracted_expiry_date,
        "vendor_confirmed": doc.vendor_confirmed,
        "days_remaining": days_remaining,
        "file_download_url": f"/api/files/documents/{doc.id}" if doc.file_path else None,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "file_size_bytes": doc.file_size_bytes,
        "ocr_used": doc.ocr_used,
        "status": doc.status,
        "verification_notes": doc.verification_notes,
        "source_url": doc.source_url,
        "is_simulated": doc.is_simulated,
        "ai_model_used": doc.ai_model_used,
        "ai_fallback_used": doc.ai_fallback_used,
        "ai_error": doc.ai_error,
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
        .order_by(models.VendorDocument.created_at.desc())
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
        if parsed_feedback and (parsed_feedback.get("issues") or b.status in ("DISQUALIFIED", "FLAGGED", "REJECTED", "MANUAL_REQUIRED")):
            improvement_items.append(
                {
                    "bid_id": b.id,
                    "tender_id": b.tender_id,
                    "tender_ref": tender.tender_ref if tender else "",
                    "tender_title": tender.title if tender else "",
                    "status": b.status,
                    "rank_label": b.rank_label,
                    "fallback_used": b.ai_explanation_fallback,
                    "provider_used": b.ai_explanation_provider,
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
            "manual_review": sum(1 for b in bids if b.status == "MANUAL_REQUIRED"),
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
    log_audit(db, "VENDOR_PROFILE_UPDATED", "VENDOR", vp.id, "Updated vendor profile", actor=current_user)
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
async def upload_document(
    doc_type: str = Form(...),
    title: str = Form(...),
    doc_number: Optional[str] = Form(None),
    issuing_authority: Optional[str] = Form(None),
    product_code: Optional[str] = Form(None),
    issue_date: Optional[str] = Form(None),
    expiry_date: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    """
    Validates PDF/JPG/PNG upload strictly (magic bytes + size limit + UUID name),
    extracts metadata via Gemini (with OCR fallback for scans), stores extracted fields
    separately from vendor claims, and sets status=MANUAL_REQUIRED (never fakes PASS!).
    """
    vp = _get_vendor_profile(current_user, db)
    rel_path, orig_name, mime_type, size_bytes = await validate_and_save_upload(
        file, subdir="vendor_docs", prefix=f"v{vp.id}"
    )
    abs_path = str(Path(settings.storage_dir) / rel_path)
    extracted_text, ocr_used = extract_text_with_ocr(abs_path)

    ai_res = await ai_provider.extract_document_metadata(extracted_text, doc_type, orig_name)
    meta = ai_res.data

    def _parse_dt(s: Optional[str]) -> Optional[date]:
        if not s:
            return None
        try:
            return date.fromisoformat(str(s)[:10])
        except Exception:
            return None

    doc = models.VendorDocument(
        vendor_id=vp.id,
        doc_type=doc_type,
        title=title,
        # Vendor claims (explicitly NOT proof!)
        doc_number=doc_number or None,
        issuing_authority=issuing_authority or None,
        product_code=product_code or None,
        issue_date=_parse_dt(issue_date),
        expiry_date=_parse_dt(expiry_date),
        # AI-extracted candidates for vendor confirmation
        extracted_doc_number=meta.doc_number,
        extracted_authority=meta.issuing_authority,
        extracted_product_code=meta.product_code,
        extracted_issue_date=_parse_dt(meta.issue_date),
        extracted_expiry_date=_parse_dt(meta.expiry_date),
        vendor_confirmed=False,
        file_path=rel_path,
        original_filename=orig_name,
        mime_type=mime_type,
        file_size_bytes=size_bytes,
        extracted_text=extracted_text[:6000] if extracted_text else None,
        ocr_used=ocr_used,
        status="MANUAL_REQUIRED",
        verification_notes=(
            "Uploaded and extracted. Vendor must confirm extracted fields; "
            "PASS requires live registry verification or a named officer confirmation."
        ),
        ai_model_used=ai_res.model_used,
        ai_fallback_used=ai_res.fallback_used,
        ai_error=ai_res.error_detail,
    )
    db.add(doc)
    db.flush()
    recompute_vendor_readiness(db, vp)
    log_audit(
        db,
        "DOCUMENT_UPLOADED",
        "VENDOR_DOCUMENT",
        doc.id,
        f"{doc_type} ({orig_name}, {size_bytes}B, ocr={ocr_used}, model={ai_res.model_used})",
        actor=current_user,
    )
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


@router.post("/documents/{doc_id}/confirm")
def confirm_document_fields(
    doc_id: int,
    payload: schemas.DocumentConfirmRequest,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    """Vendor confirms extracted fields. Remains MANUAL_REQUIRED until verified by live source or officer."""
    vp = _get_vendor_profile(current_user, db)
    doc = (
        db.query(models.VendorDocument)
        .filter(models.VendorDocument.id == doc_id, models.VendorDocument.vendor_id == vp.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    for k in ("doc_number", "issuing_authority", "product_code", "issue_date", "expiry_date"):
        val = getattr(payload, k)
        if val is not None:
            setattr(doc, k, val)
    doc.vendor_confirmed = True
    doc.vendor_confirmed_at = datetime.now(timezone.utc)
    if doc.expiry_date and doc.expiry_date < date.today():
        doc.status = "EXPIRED"
    recompute_vendor_readiness(db, vp)
    log_audit(db, "DOCUMENT_FIELDS_CONFIRMED", "VENDOR_DOCUMENT", doc.id, "Vendor confirmed extracted claim fields", actor=current_user)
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
    if doc.file_path:
        p = Path(settings.storage_dir) / doc.file_path
        if p.exists():
            p.unlink(missing_ok=True)
    db.delete(doc)
    db.flush()
    recompute_vendor_readiness(db, vp)
    db.commit()


@router.get("/public/{vendor_id}")
def get_public_vendor_profile(
    vendor_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    """
    Requires authentication.
    Only GOVT_OFFICER and the owning vendor may view sensitive fields:
    PAN, contact_phone, GSTIN, registered_address, directors, annual_turnover_lakhs, and doc_number.
    """
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.id == vendor_id).first()
    if not vp:
        raise HTTPException(status_code=404, detail="Vendor not found")

    is_privileged = current_user.role == "GOVT_OFFICER" or current_user.id == vp.user_id

    docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vp.id).all()
    exps = (
        db.query(models.VendorExperience)
        .filter(models.VendorExperience.vendor_id == vp.id)
        .order_by(models.VendorExperience.completion_year.desc().nullslast())
        .all()
    )
    bids = db.query(models.Bid).filter(models.Bid.vendor_id == vp.id).all()

    profile_data = {
        "id": vp.id,
        "user_id": vp.user_id,
        "company_name": vp.company_name,
        "headline": vp.headline,
        "about": vp.about,
        "category": vp.category,
        "cin": vp.cin,
        "udyam_number": vp.udyam_number,
        "is_msme": vp.is_msme,
        "city": vp.city,
        "state": vp.state,
        "website": vp.website,
        "years_in_business": vp.years_in_business,
        "is_debarred": vp.is_debarred,
        "verification_status": vp.verification_status,
        "readiness_score": vp.readiness_score,
        "created_at": vp.created_at,
    }
    if is_privileged:
        profile_data.update(
            {
                "pan": vp.pan,
                "contact_phone": vp.contact_phone,
                "gstin": vp.gstin,
                "registered_address": vp.registered_address,
                "directors": vp.directors,
                "annual_turnover_lakhs": vp.annual_turnover_lakhs,
                "debarment_reason": vp.debarment_reason,
            }
        )

    credentials = []
    for d in docs:
        cred = {
            "id": d.id,
            "doc_type": d.doc_type,
            "title": d.title,
            "product_code": d.product_code,
            "expiry_date": d.expiry_date or d.extracted_expiry_date,
            "status": d.status,
            "is_simulated": d.is_simulated,
        }
        if is_privileged:
            cred["doc_number"] = d.doc_number
        credentials.append(cred)

    return {
        "profile": profile_data,
        "is_redacted": not is_privileged,
        "verified_credentials": credentials,
        "experiences": [schemas.ExperienceOut.model_validate(e) for e in exps],
        "track_record": {
            "total_bids": len(bids),
            "qualified_or_won": sum(1 for b in bids if b.status in ("QUALIFIED", "AWARDED")),
            "disqualified": sum(1 for b in bids if b.status in ("DISQUALIFIED", "REJECTED")),
            "flagged": sum(1 for b in bids if b.status == "FLAGGED"),
            "avg_tech_score": round(sum(b.technical_score for b in bids) / len(bids), 1) if bids else 0.0,
        },
    }
