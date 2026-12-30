import re
from datetime import date, datetime, timezone
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_models import extract_nit_checklist
from ..services.notification_service import create_notification, log_audit
from ..services.pdf_service import extract_text_from_file

router = APIRouter(prefix="/api/tenders", tags=["Tenders & Bids"])


def _serialize_tender(t: models.Tender, db: Session) -> dict:
    bid_count = db.query(models.Bid).filter(models.Bid.tender_id == t.id).count()
    return {
        "id": t.id,
        "tender_ref": t.tender_ref,
        "title": t.title,
        "department": t.department,
        "category": t.category,
        "portal_name": t.portal_name,
        "official_apply_url": t.official_apply_url,
        "description": t.description,
        "nit_text": t.nit_text,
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
        "ai_model_used": t.ai_model_used,
        "ai_summary": t.ai_summary,
        "awarded_bid_id": t.awarded_bid_id,
        "created_at": t.created_at,
        "rules": [schemas.TenderRuleOut.model_validate(r) for r in t.rules],
        "bid_count": bid_count,
    }


def _compute_vendor_match(tender: models.Tender, vendor: models.VendorProfile, docs: List[models.VendorDocument]) -> dict:
    today = date.today()
    met, missing = [], []
    for r in tender.rules:
        if r.rule_type == "LICENCE_VALID":
            bis = [d for d in docs if d.doc_type == "BIS_LICENCE" and (not d.expiry_date or d.expiry_date >= today)]
            if bis:
                met.append(r.title)
            else:
                missing.append(f"{r.title} (upload active BIS licence)")
        elif r.rule_type == "GST_ACTIVE":
            if vendor.gstin and len(vendor.gstin) == 15:
                met.append(r.title)
            else:
                missing.append("Active 15-character GSTIN")
        elif r.rule_type == "NOT_DEBARRED":
            if not vendor.is_debarred:
                met.append(r.title)
            else:
                missing.append("Active debarment flag on profile")
        elif r.rule_type == "MIN_TURNOVER":
            try:
                req = float(r.required_value or 0)
            except Exception:
                req = 0.0
            if vendor.annual_turnover_lakhs >= req:
                met.append(r.title)
            else:
                missing.append(f"Turnover ₹{vendor.annual_turnover_lakhs:.0f}L < ₹{req:.0f}L")
        elif r.rule_type == "MIN_EXPERIENCE":
            try:
                req = int(float(r.required_value or 0))
            except Exception:
                req = 0
            if vendor.years_in_business >= req:
                met.append(r.title)
            else:
                missing.append(f"Experience {vendor.years_in_business} yrs < {req} yrs")
        elif r.rule_type == "DOC_REQUIRED":
            req_doc = (r.required_value or "").upper()
            matched = [d for d in docs if d.doc_type.upper() == req_doc and (not d.expiry_date or d.expiry_date >= today)]
            if matched:
                met.append(r.title)
            else:
                missing.append(f"Upload valid {req_doc}")
    total = len(met) + len(missing)
    pct = round((len(met) / total) * 100.0, 1) if total > 0 else 100.0
    return {"match_percent": pct, "met": met, "missing": missing}


@router.get("/")
def list_tenders(
    category: Optional[str] = None,
    portal: Optional[str] = None,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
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
    tenders = q.order_by(models.Tender.created_at.desc()).all()
    return [_serialize_tender(t, db) for t in tenders]


@router.get("/vendor/discover")
def discover_tenders_for_vendor(
    current_user: models.User = Depends(oauth2.require_vendor),
    db: Session = Depends(get_db),
):
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.user_id == current_user.id).first()
    docs = (
        db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vp.id).all()
        if vp
        else []
    )
    tenders = db.query(models.Tender).order_by(models.Tender.created_at.desc()).all()
    my_bids = {
        b.tender_id: b
        for b in db.query(models.Bid).filter(models.Bid.vendor_id == vp.id).all()
    } if vp else {}

    out = []
    for t in tenders:
        data = _serialize_tender(t, db)
        data["eligibility"] = _compute_vendor_match(t, vp, docs) if vp else {"match_percent": 0, "met": [], "missing": []}
        existing = my_bids.get(t.id)
        data["my_bid"] = (
            {
                "id": existing.id,
                "status": existing.status,
                "rank_label": existing.rank_label,
                "quoted_price": existing.quoted_price,
                "officer_decision": existing.officer_decision,
            }
            if existing
            else None
        )
        out.append(data)
    return out


@router.post("/ai-extract")
def preview_ai_extract(
    payload: schemas.AIExtractRequest,
    current_user: models.User = Depends(oauth2.require_govt_officer),
):
    rules, model_used, summary = extract_nit_checklist(
        payload.nit_text, payload.category, payload.evaluation_method, payload.ai_provider
    )
    return {"rules": rules, "ai_model_used": model_used, "summary": summary}


@router.post("/", status_code=201)
def create_tender(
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
        created_by_id=current_user.id,
    )
    db.add(tender)
    db.flush()

    if payload.nit_text:
        rules, model_used, summary = extract_nit_checklist(
            payload.nit_text, payload.category, payload.evaluation_method, payload.ai_provider or "auto"
        )
        tender.ai_model_used = model_used
        tender.ai_summary = summary
        for r in rules:
            db.add(
                models.TenderRule(
                    tender_id=tender.id,
                    rule_code=r["rule_code"],
                    rule_type=r["rule_type"],
                    title=r["title"],
                    description=r.get("description"),
                    required_value=str(r.get("required_value", "")),
                    is_mandatory=bool(r.get("is_mandatory", True)),
                    weight=float(r.get("weight", 10.0)),
                    source_clause=r.get("source_clause"),
                )
            )

    log_audit(
        db,
        "TENDER_CREATED",
        "TENDER",
        tender.id,
        f"Created {tender.tender_ref} ({tender.portal_name}) with AI extraction",
        actor=current_user,
    )
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db)


@router.post("/{tender_id}/upload-nit")
async def upload_nit_and_extract(
    tender_id: int,
    ai_provider: str = Form("auto"),
    file: UploadFile = File(...),
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")

    nit_dir = Path(settings.storage_dir) / "nits"
    nit_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", file.filename or "nit.pdf")
    filename = f"t{tender.id}_{int(datetime.now(timezone.utc).timestamp())}_{safe_name}"
    abs_path = nit_dir / filename
    abs_path.write_bytes(await file.read())

    extracted = extract_text_from_file(str(abs_path))
    tender.nit_file_path = f"nits/{filename}"
    if extracted:
        tender.nit_text = extracted[:15000]

    source_text = extracted or tender.description or tender.title
    rules, model_used, summary = extract_nit_checklist(
        source_text, tender.category, tender.evaluation_method, ai_provider
    )
    # Replace rules with fresh extraction
    db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender.id).delete()
    for r in rules:
        db.add(
            models.TenderRule(
                tender_id=tender.id,
                rule_code=r["rule_code"],
                rule_type=r["rule_type"],
                title=r["title"],
                description=r.get("description"),
                required_value=str(r.get("required_value", "")),
                is_mandatory=bool(r.get("is_mandatory", True)),
                weight=float(r.get("weight", 10.0)),
                source_clause=r.get("source_clause"),
            )
        )
    tender.ai_model_used = model_used
    tender.ai_summary = summary
    tender.checklist_confirmed = False
    log_audit(db, "NIT_EXTRACTED", "TENDER", tender.id, f"Extracted {len(rules)} rules using {model_used}", actor=current_user)
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db)


@router.get("/{tender_id}")
def get_tender(tender_id: int, db: Session = Depends(get_db)):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    return _serialize_tender(tender, db)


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
    rule = (
        db.query(models.TenderRule)
        .filter(models.TenderRule.id == rule_id, models.TenderRule.tender_id == tender_id)
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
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
    tender.checklist_confirmed = True
    if tender.status in ("DRAFT", "OPEN"):
        tender.status = "CHECKLIST_CONFIRMED"
    log_audit(db, "CHECKLIST_CONFIRMED", "TENDER", tender.id, "Human officer confirmed compliance rulebook", actor=current_user)
    db.commit()
    db.refresh(tender)
    return _serialize_tender(tender, db)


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
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.user_id == current_user.id).first()
    if not vp:
        raise HTTPException(status_code=404, detail="Vendor profile missing")

    existing = (
        db.query(models.Bid)
        .filter(models.Bid.tender_id == tender_id, models.Bid.vendor_id == vp.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="You have already submitted a bid for this tender")

    bis_doc = (
        db.query(models.VendorDocument)
        .filter(models.VendorDocument.vendor_id == vp.id, models.VendorDocument.doc_type == "BIS_LICENCE")
        .first()
    )
    bid = models.Bid(
        tender_id=tender_id,
        vendor_id=vp.id,
        quoted_price=payload.quoted_price,
        price_unit=payload.price_unit or tender.price_unit,
        technical_proposal=payload.technical_proposal,
        claimed_bis_licence=payload.claimed_bis_licence or (bis_doc.doc_number if bis_doc else None),
        claimed_gstin=payload.claimed_gstin or vp.gstin,
        claimed_turnover_lakhs=payload.claimed_turnover_lakhs if payload.claimed_turnover_lakhs is not None else vp.annual_turnover_lakhs,
        claimed_years_exp=payload.claimed_years_exp if payload.claimed_years_exp is not None else vp.years_in_business,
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
        f"Bid Recorded for Verification: {tender.tender_ref}",
        f"Your quote of ₹{payload.quoted_price:,.2f} is queued for TenderLens 3-agent verification. Remember to complete official submission on {tender.portal_name}.",
        "/vendor/profile",
    )
    log_audit(db, "BID_SUBMITTED", "BID", bid.id, f"{vp.company_name} quoted ₹{payload.quoted_price:,.2f} on {tender.tender_ref}", actor=current_user)
    db.commit()
    db.refresh(bid)
    return {"id": bid.id, "status": bid.status, "portal_bid_ref": bid.portal_bid_ref}
