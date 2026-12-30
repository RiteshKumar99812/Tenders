from datetime import date, datetime, timezone
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_provider import ai_provider
from ..services.notification_service import create_notification, log_audit
from ..services.pdf_service import extract_text_with_ocr
from ..services.upload_security import validate_and_save_upload

router = APIRouter(prefix="/api/tenders", tags=["Tenders & Bids"])


def _serialize_tender(t: models.Tender, db: Session, include_internal: bool = False) -> dict:
    bid_count = db.query(models.Bid).filter(models.Bid.tender_id == t.id).count()
    data = {
        "id": t.id,
        "tender_ref": t.tender_ref,
        "title": t.title,
        "department": t.department,
        "category": t.category,
        "portal_name": t.portal_name,
        "official_apply_url": t.official_apply_url,
        "description": t.description,
        "nit_text": t.nit_text,
        "nit_download_url": f"/api/files/nits/{t.id}" if t.nit_file_path else None,
        "estimated_value_lakhs": t.estimated_value_lakhs,
        "emd_amount": t.emd_amount,
        "price_benchmark": t.price_benchmark,
        "price_unit": t.price_unit,
        "evaluation_method": t.evaluation_method,
        "tech_weight": t.tech_weight,
        "fin_weight": t.fin_weight,
        "submission_deadline": t.submission_deadline,
        "status": t.status,
        "checklist_confirmed": t.checklist_confirmed,
        "checklist_confirmed_at": t.checklist_confirmed_at,
        "verification_mode_used": t.verification_mode_used,
        "ai_model_used": t.ai_model_used,
        "ai_fallback_used": t.ai_fallback_used,
        "created_at": t.created_at,
        "rules": [schemas.TenderRuleOut.model_validate(r) for r in t.rules],
        "bid_count": bid_count,
    }
    if include_internal:
        data["ai_summary"] = t.ai_summary
        data["ai_error"] = t.ai_error
        data["awarded_bid_id"] = t.awarded_bid_id
    return data


def _compute_vendor_match(tender: models.Tender, vendor: models.VendorProfile, docs: List[models.VendorDocument]) -> dict:
    today = date.today()
    met, missing = [], []
    for r in tender.rules:
        if r.rule_type == "LICENCE_VALID":
            bis = [d for d in docs if d.doc_type == "BIS_LICENCE" and (not (d.expiry_date or d.extracted_expiry_date) or (d.expiry_date or d.extracted_expiry_date) >= today)]
            (met if bis else missing).append(r.title if bis else f"{r.title} (upload valid BIS licence)")
        elif r.rule_type == "GST_ACTIVE":
            ok = bool(vendor.gstin and len(vendor.gstin) == 15)
            (met if ok else missing).append(r.title if ok else "Active 15-character GSTIN")
        elif r.rule_type == "NOT_DEBARRED":
            (met if not vendor.is_debarred else missing).append(r.title if not vendor.is_debarred else "Active debarment flag")
        elif r.rule_type == "MIN_TURNOVER" and r.required_value:
            try:
                req = float(r.required_value)
                ok = vendor.annual_turnover_lakhs >= req
                (met if ok else missing).append(r.title if ok else f"Turnover claim ₹{vendor.annual_turnover_lakhs:g}L < ₹{req:g}L")
            except ValueError:
                pass
        elif r.rule_type == "MIN_EXPERIENCE" and r.required_value:
            try:
                req = int(float(r.required_value))
                ok = vendor.years_in_business >= req
                (met if ok else missing).append(r.title if ok else f"Experience {vendor.years_in_business} yrs < {req} yrs")
            except ValueError:
                pass
    total = len(met) + len(missing)
    return {"match_percent": round((len(met) / total) * 100.0, 1) if total > 0 else 100.0, "met": met, "missing": missing}


@router.get("/")
def list_tenders(
    category: Optional[str] = None,
    portal: Optional[str] = None,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
    current_user: Optional[models.User] = Depends(oauth2.get_optional_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(models.Tender)
    if category:
        q = q.filter(models.Tender.category.ilike(f"%{category}%"))
    if portal:
        q = q.filter(models.Tender.portal_name.ilike(f"%{portal}%"))
    if status_filter:
        q = q.filter(models.Tender.status == status_filter)
    if search:
        q = q.filter(
            models.Tender.title.ilike(f"%{search}%")
            | models.Tender.tender_ref.ilike(f"%{search}%")
            | models.Tender.department.ilike(f"%{search}%")
        )
    include_internal = bool(current_user and current_user.role == "GOVT_OFFICER")
    return [
        _serialize_tender(t, db, include_internal=include_internal)
        for t in q.order_by(models.Tender.created_at.desc()).all()
    ]


@router.get("/vendor/discover")
def discover_tenders_for_vendor(
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.user_id == current_user.id).first()
    docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vp.id).all() if vp else []
    my_bids = {b.tender_id: b for b in db.query(models.Bid).filter(models.Bid.vendor_id == vp.id).all()} if vp else {}
    out = []
    for t in db.query(models.Tender).order_by(models.Tender.created_at.desc()).all():
        d = _serialize_tender(t, db)
        d["eligibility"] = _compute_vendor_match(t, vp, docs) if vp else {"match_percent": 0, "met": [], "missing": []}
        ex = my_bids.get(t.id)
        d["my_bid"] = (
            {"id": ex.id, "status": ex.status, "rank_label": ex.rank_label, "quoted_price": ex.quoted_price, "officer_decision": ex.officer_decision}
            if ex
            else None
        )
        out.append(d)
    return out


@router.post("/ai-extract")
async def preview_ai_extract(
    payload: schemas.AIExtractRequest,
    current_user: models.User = Depends(oauth2.require_govt_officer),
):
    res = await ai_provider.extract_nit_checklist(payload.nit_text, payload.category, payload.evaluation_method)
    return {
        "rules": [r.model_dump() for r in res.data.rules],
        "summary": res.data.summary,
        "provider_used": res.provider_used,
        "ai_model_used": res.model_used,
        "fallback_used": res.fallback_used,
        "error_detail": res.error_detail,
    }


@router.post("/", status_code=201)
async def create_tender(
    payload: schemas.TenderCreate,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    if db.query(models.Tender).filter(models.Tender.tender_ref == payload.tender_ref).first():
        raise HTTPException(status_code=409, detail="Tender reference already exists")

    tender = models.Tender(
        tender_ref=payload.tender_ref,
        title=payload.title,
        department=payload.department,
        category=payload.category,
        portal_name=payload.portal_name,
        official_apply_url=payload.official_apply_url,
        description=payload.description,
        nit_text=payload.nit_text,
        estimated_value_lakhs=payload.estimated_value_lakhs,
        emd_amount=payload.emd_amount,
        price_benchmark=payload.price_benchmark,
        price_unit=payload.price_unit,
        evaluation_method=payload.evaluation_method.upper(),
        tech_weight=payload.tech_weight,
        fin_weight=payload.fin_weight,
        submission_deadline=payload.submission_deadline,
        status="OPEN",
        checklist_confirmed=False,  # Always requires explicit officer confirmation!
        created_by_id=current_user.id,
    )
    db.add(tender)
    db.flush()

    if payload.nit_text and payload.nit_text.strip():
        res = await ai_provider.extract_nit_checklist(payload.nit_text, payload.category, payload.evaluation_method)
        tender.ai_model_used = res.model_used
        tender.ai_fallback_used = res.fallback_used
        tender.ai_error = res.error_detail
        tender.ai_summary = res.data.summary
        for r in res.data.rules:
            db.add(
                models.TenderRule(
                    tender_id=tender.id,
                    rule_code=r.rule_code,
                    rule_type=r.rule_type,
                    title=r.title,
                    description=r.description,
                    required_value=r.required_value,
                    is_mandatory=r.is_mandatory,
                    weight=r.weight,
                    source_clause=r.source_clause,
                )
            )

    log_audit(db, "TENDER_CREATED", "TENDER", tender.id, f"Created {tender.tender_ref}", actor=current_user)
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db, include_internal=True)


@router.post("/{tender_id}/upload-nit")
async def upload_nit_and_extract(
    tender_id: int,
    file: UploadFile = File(...),
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")

    rel_path, orig_name, _, _ = await validate_and_save_upload(file, subdir="nits", prefix=f"t{tender.id}")
    abs_path = str(Path(settings.storage_dir) / rel_path)
    extracted, ocr_used = extract_text_with_ocr(abs_path)
    tender.nit_file_path = rel_path
    if extracted:
        tender.nit_text = extracted[:15000]

    res = await ai_provider.extract_nit_checklist(extracted or "", tender.category, tender.evaluation_method)
    db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender.id).delete()
    for r in res.data.rules:
        db.add(
            models.TenderRule(
                tender_id=tender.id,
                rule_code=r.rule_code,
                rule_type=r.rule_type,
                title=r.title,
                description=r.description,
                required_value=r.required_value,
                is_mandatory=r.is_mandatory,
                weight=r.weight,
                source_clause=r.source_clause,
            )
        )
    tender.ai_model_used = res.model_used
    tender.ai_fallback_used = res.fallback_used
    tender.ai_error = res.error_detail
    tender.ai_summary = res.data.summary
    tender.checklist_confirmed = False
    tender.checklist_confirmed_by_id = None
    tender.checklist_confirmed_at = None
    log_audit(db, "NIT_EXTRACTED", "TENDER", tender.id, f"NIT {orig_name} (ocr={ocr_used}, fallback={res.fallback_used})", actor=current_user)
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db, include_internal=True)


@router.get("/{tender_id}")
def get_tender(
    tender_id: int,
    current_user: Optional[models.User] = Depends(oauth2.get_optional_current_user),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    include_internal = bool(current_user and current_user.role == "GOVT_OFFICER")
    return _serialize_tender(tender, db, include_internal=include_internal)


@router.post("/{tender_id}/rules", status_code=201, response_model=schemas.TenderRuleOut)
def add_rule(
    tender_id: int,
    payload: schemas.TenderRuleCreate,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    rule = models.TenderRule(tender_id=tender_id, **payload.model_dump())
    db.add(rule)
    tender.checklist_confirmed = False  # Editing rules requires re-confirmation
    db.commit()
    db.refresh(rule)
    return rule


@router.put("/{tender_id}/rules/{rule_id}", response_model=schemas.TenderRuleOut)
def update_rule(
    tender_id: int,
    rule_id: int,
    payload: schemas.TenderRuleUpdate,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    rule = db.query(models.TenderRule).filter(models.TenderRule.id == rule_id, models.TenderRule.tender_id == tender_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(rule, k, v)
    rule.tender.checklist_confirmed = False  # Editing rules requires re-confirmation
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/{tender_id}/rules/{rule_id}", status_code=204)
def delete_rule(
    tender_id: int,
    rule_id: int,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    rule = db.query(models.TenderRule).filter(models.TenderRule.id == rule_id, models.TenderRule.tender_id == tender_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    rule.tender.checklist_confirmed = False
    db.delete(rule)
    db.commit()


@router.post("/{tender_id}/confirm-checklist")
def confirm_checklist(
    tender_id: int,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    if not tender.rules:
        raise HTTPException(status_code=400, detail="Add at least one rule before confirming the checklist.")
    tender.checklist_confirmed = True
    tender.checklist_confirmed_by_id = current_user.id
    tender.checklist_confirmed_at = datetime.now(timezone.utc)
    if tender.status in ("DRAFT", "OPEN"):
        tender.status = "CHECKLIST_CONFIRMED"
    log_audit(db, "CHECKLIST_CONFIRMED", "TENDER", tender.id, f"Officer {current_user.email} confirmed {len(tender.rules)} rule(s)", actor=current_user)
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db, include_internal=True)


@router.post("/{tender_id}/bids", status_code=201)
def submit_bid(
    tender_id: int,
    payload: schemas.BidCreate,
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    if tender.status in ("EVALUATED", "AWARDED"):
        raise HTTPException(
            status_code=409,
            detail=f"Bidding is closed because this tender is already {tender.status}.",
        )
    if tender.submission_deadline and date.today() > tender.submission_deadline:
        raise HTTPException(
            status_code=400,
            detail=f"Submission deadline passed on {tender.submission_deadline.isoformat()}. Bids are no longer accepted.",
        )
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.user_id == current_user.id).first()
    if not vp:
        raise HTTPException(status_code=404, detail="Vendor profile missing")

    if db.query(models.Bid).filter(models.Bid.tender_id == tender_id, models.Bid.vendor_id == vp.id).first():
        raise HTTPException(status_code=409, detail="You have already submitted a bid for this tender")

    bid = models.Bid(
        tender_id=tender_id,
        vendor_id=vp.id,
        quoted_price=payload.quoted_price,
        price_unit=payload.price_unit or tender.price_unit,
        technical_proposal=payload.technical_proposal,
        claimed_bis_licence=payload.claimed_bis_licence,
        claimed_gstin=payload.claimed_gstin or vp.gstin,
        claimed_turnover_lakhs=payload.claimed_turnover_lakhs,
        claimed_years_exp=payload.claimed_years_exp,
        portal_bid_ref=payload.portal_bid_ref or f"{tender.portal_name}-{tender.id}-{vp.id}",
        status="SUBMITTED",
    )
    db.add(bid)
    db.flush()
    create_notification(
        db,
        current_user.id,
        "BID_UPDATE",
        "SUCCESS",
        f"Bid Recorded: {tender.tender_ref}",
        f"Quote ₹{payload.quoted_price:,.2f} recorded for evaluation. Remember to submit officially on {tender.portal_name}.",
        "/vendor/profile",
    )
    log_audit(db, "BID_SUBMITTED", "BID", bid.id, f"{vp.company_name} quoted ₹{payload.quoted_price:,.2f}", actor=current_user)
    db.commit()
    db.refresh(bid)
    return {"id": bid.id, "status": bid.status, "portal_bid_ref": bid.portal_bid_ref}
