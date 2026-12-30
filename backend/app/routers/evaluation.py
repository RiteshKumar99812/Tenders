import json
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_provider import ai_provider
from ..services.notification_service import create_notification, log_audit
from ..services.pdf_service import generate_evaluation_pdf
from ..services.rules_engine import evaluate_and_rank_bids
from ..services.upload_security import validate_and_save_upload
from ..services.verifiers.orchestrator import verify_bid_concurrently

router = APIRouter(prefix="/api/evaluation", tags=["Evaluation & Verification"])


def _serialize_bid(b: models.Bid) -> dict:
    checks_out = []
    for c in b.checks:
        checks_out.append(
            {
                "id": c.id,
                "bid_id": c.bid_id,
                "rule_id": c.rule_id,
                "agent_name": c.agent_name,
                "check_key": c.check_key,
                "requirement_text": c.requirement_text,
                "vendor_claim": c.vendor_claim,
                "agent_finding": c.agent_finding,
                "status": c.status,
                "source_name": c.source_name,
                "source_url": c.source_url,
                "is_simulated": c.is_simulated,
                "cached_hit": c.cached_hit,
                "valid_from": c.valid_from,
                "valid_to": c.valid_to,
                "confidence": c.confidence,
                "raw_json": c.raw_json,
                "checked_at": c.checked_at,
                "evidence": [
                    {
                        "id": ev.id,
                        "check_id": ev.check_id,
                        "artifact_type": ev.artifact_type,
                        "image_url": f"/api/files/evidence/{ev.id}" if not ev.file_path.startswith("http") else ev.file_path,
                        "source_url": ev.source_url,
                        "is_simulated": ev.is_simulated,
                        "notes": ev.notes,
                        "captured_at": ev.captured_at,
                    }
                    for ev in c.evidence
                ],
            }
        )
    v = b.vendor
    return {
        "id": b.id,
        "tender_id": b.tender_id,
        "vendor_id": b.vendor_id,
        "vendor_name": v.company_name if v else f"Vendor #{b.vendor_id}",
        "vendor_city": v.city if v else None,
        "vendor_gstin": v.gstin if v else None,
        "vendor_is_msme": bool(v.is_msme) if v else False,
        "quoted_price": b.quoted_price,
        "price_unit": b.price_unit,
        "technical_proposal": b.technical_proposal,
        "claimed_bis_licence": b.claimed_bis_licence,
        "claimed_gstin": b.claimed_gstin,
        "claimed_turnover_lakhs": b.claimed_turnover_lakhs,
        "claimed_years_exp": b.claimed_years_exp,
        "portal_bid_ref": b.portal_bid_ref,
        "status": b.status,
        "rank_label": b.rank_label,
        "technical_score": b.technical_score,
        "financial_score": b.financial_score,
        "composite_score": b.composite_score,
        "ai_verdict_summary": b.ai_verdict_summary,
        "ai_explanation_provider": b.ai_explanation_provider,
        "ai_explanation_fallback": b.ai_explanation_fallback,
        "improvement_feedback": b.improvement_feedback,
        "officer_decision": b.officer_decision,
        "officer_reason": b.officer_reason,
        "submitted_at": b.submitted_at,
        "checks": checks_out,
    }


@router.get("/tenders/{tender_id}/bids")
def get_tender_bids(
    tender_id: int,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()
    order = {"AWARDED": 0, "QUALIFIED": 1, "MANUAL_REQUIRED": 2, "FLAGGED": 3, "SUBMITTED": 4, "DISQUALIFIED": 5, "REJECTED": 6}
    bids.sort(key=lambda b: (order.get(b.status, 9), -b.composite_score, b.quoted_price))
    return {
        "tender_id": tender.id,
        "tender_ref": tender.tender_ref,
        "evaluation_method": tender.evaluation_method,
        "price_benchmark": tender.price_benchmark,
        "price_unit": tender.price_unit,
        "checklist_confirmed": tender.checklist_confirmed,
        "verification_mode_used": tender.verification_mode_used,
        "ai_summary": tender.ai_summary,
        "ai_model_used": tender.ai_model_used,
        "ai_fallback_used": tender.ai_fallback_used,
        "ai_error": tender.ai_error,
        "bids": [_serialize_bid(b) for b in bids],
    }


@router.post("/tenders/{tender_id}/run")
async def run_full_evaluation_pipeline(
    tender_id: int,
    payload: schemas.EvalRunRequest = schemas.EvalRunRequest(),
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    """
    Non-negotiable Rule #5: Evaluation CANNOT run until officer explicitly confirmed the checklist.
    NEVER auto-confirms `checklist_confirmed`.
    """
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    if not tender.checklist_confirmed:
        raise HTTPException(
            status_code=409,
            detail="Checklist must be reviewed and confirmed by an officer before running evaluation.",
        )
    if tender.submission_deadline is None:
        raise HTTPException(
            status_code=409,
            detail="Tender must have a submission deadline set, and evaluation is allowed only after the deadline has passed.",
        )
    if date.today() <= tender.submission_deadline:
        raise HTTPException(
            status_code=409,
            detail=f"Evaluation is allowed only after the submission deadline ({tender.submission_deadline.isoformat()}).",
        )

    rules = db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender_id).all()
    if not rules:
        raise HTTPException(status_code=400, detail="Tender has no confirmed compliance rules.")
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()
    if not bids:
        raise HTTPException(status_code=400, detail="No bids submitted on this tender yet.")

    mode = settings.verification_mode
    if payload.verification_mode in ("live", "demo") and settings.is_local:
        mode = payload.verification_mode

    vendor_map = {v.id: v for v in db.query(models.VendorProfile).all()}
    run_budget = {"remaining": settings.verification_max_runs_per_eval}

    for bid in bids:
        vendor = vendor_map.get(bid.vendor_id)
        if not vendor:
            continue
        db.query(models.VerificationCheck).filter(models.VerificationCheck.bid_id == bid.id).delete()
        db.flush()

        pairs = await verify_bid_concurrently(
            db, bid, vendor, tender, bids, vendor_map, rules, mode, run_budget
        )
        for rule_id, vr in pairs:
            chk = models.VerificationCheck(
                bid_id=bid.id,
                rule_id=rule_id,
                agent_name=vr.agent_name,
                check_key=vr.check_key,
                requirement_text=vr.requirement_text,
                vendor_claim=vr.vendor_claim,
                agent_finding=vr.finding,
                status=vr.status,
                source_name=vr.source_name,
                source_url=vr.source_url,
                is_simulated=vr.is_simulated,
                cached_hit=vr.cached_hit,
                valid_from=vr.valid_from,
                valid_to=vr.valid_to,
                confidence=vr.confidence,
                raw_json=json.dumps(vr.raw_json),
            )
            db.add(chk)
            db.flush()
            if vr.evidence_url:
                db.add(
                    models.EvidenceArtifact(
                        check_id=chk.id,
                        artifact_type="TINYFISH_CAPTURE",
                        file_path=vr.evidence_url,
                        source_url=vr.source_url,
                        is_simulated=vr.is_simulated,
                        notes=f"Captured by {vr.agent_name}",
                    )
                )

    db.flush()
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()

    # Deterministic rules engine decides pass/fail & ranking
    evaluate_and_rank_bids(tender, bids, rules)

    # Groq explains outcomes (never decides them)
    bids_snap = [
        {
            "vendor": b.vendor.company_name if b.vendor else b.vendor_id,
            "quoted_price": b.quoted_price,
            "status": b.status,
            "rank": b.rank_label,
            "tech_score": b.technical_score,
            "composite_score": b.composite_score,
        }
        for b in bids
    ]
    exp_res = await ai_provider.explain_evaluation(tender.title, tender.evaluation_method, bids_snap)
    tender.ai_summary = exp_res.data.summary
    tender.ai_model_used = exp_res.model_used
    tender.ai_fallback_used = exp_res.fallback_used
    tender.ai_error = exp_res.error_detail
    tender.verification_mode_used = mode
    tender.status = "EVALUATED"

    # Failure-linked vendor coaching strictly from each bid's actual checks
    for bid in bids:
        v = vendor_map.get(bid.vendor_id)
        if not v:
            continue
        actual_checks = [
            {"requirement": c.requirement_text, "status": c.status, "finding": c.agent_finding}
            for c in bid.checks
        ]
        coach_res = await ai_provider.generate_vendor_coaching(v.company_name, tender.title, bid.status, actual_checks)
        bid.improvement_feedback = json.dumps(coach_res.data.model_dump())
        bid.ai_explanation_provider = coach_res.model_used
        bid.ai_explanation_fallback = coach_res.fallback_used
        passed = sum(1 for c in bid.checks if c.status == "PASS")
        failed = sum(1 for c in bid.checks if c.status == "FAIL")
        mr = sum(1 for c in bid.checks if c.status == "MANUAL_REQUIRED")
        bid.ai_verdict_summary = f"{bid.rank_label}: {passed}/{len(bid.checks)} PASS, {failed} FAIL, {mr} MANUAL"

    log_audit(
        db,
        "EVALUATION_RUN",
        "TENDER",
        tender.id,
        f"mode={mode}, runs_used={settings.verification_max_runs_per_eval - run_budget['remaining']}, fallback={exp_res.fallback_used}",
        actor=current_user,
    )
    db.commit()
    return get_tender_bids(tender_id, current_user=current_user, db=db)


@router.post("/checks/{check_id}/manual-proof")
async def upload_manual_proof(
    check_id: int,
    new_status: str = Form(...),
    notes: str = Form(...),
    file: UploadFile = File(...),  # Proof file is MANDATORY for officer override!
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    """Officer override requires BOTH a written reason AND an uploaded proof file (PDF/JPG/PNG)."""
    if len(notes.strip()) < 5:
        raise HTTPException(status_code=400, detail="A written reason (min 5 chars) is required for override.")
    st_up = new_status.upper()
    if st_up not in ("PASS", "FAIL", "FLAGGED"):
        raise HTTPException(status_code=400, detail="Override status must be PASS, FAIL, or FLAGGED.")

    chk = db.query(models.VerificationCheck).filter(models.VerificationCheck.id == check_id).first()
    if not chk:
        raise HTTPException(status_code=404, detail="Verification check not found")

    rel_path, orig_name, _, _ = await validate_and_save_upload(
        file, subdir="evidence", prefix=f"override_chk{chk.id}"
    )
    db.add(
        models.EvidenceArtifact(
            check_id=chk.id,
            artifact_type="MANUAL_UPLOAD",
            file_path=rel_path,
            source_url="Officer Manual Verification",
            uploaded_by_id=current_user.id,
            is_simulated=False,
            notes=f"{current_user.email}: {notes}",
        )
    )

    chk.status = st_up
    chk.is_simulated = False
    chk.agent_finding = f"[Officer {current_user.full_name} ({current_user.email}) Override] {notes}"
    chk.confidence = 1.0
    db.flush()

    bid = chk.bid
    tender = bid.tender
    all_bids = db.query(models.Bid).filter(models.Bid.tender_id == tender.id).all()
    rules = db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender.id).all()
    evaluate_and_rank_bids(tender, all_bids, rules)

    log_audit(
        db,
        "OFFICER_CHECK_OVERRIDE",
        "VERIFICATION_CHECK",
        chk.id,
        f"bid={bid.id} set {st_up} with proof={orig_name}; reason={notes}",
        actor=current_user,
    )
    db.commit()
    return {"status": "ok", "check_status": chk.status, "bid_status": bid.status, "rank_label": bid.rank_label}


@router.post("/bids/{bid_id}/decision")
def officer_decide_bid(
    bid_id: int,
    payload: schemas.OfficerDecision,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    bid = db.query(models.Bid).filter(models.Bid.id == bid_id).first()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")

    dec = payload.decision.upper()
    if dec not in ("APPROVED", "REJECTED", "FLAGGED_COMMITTEE"):
        raise HTTPException(status_code=400, detail="Invalid decision value.")

    bid.officer_decision = dec
    bid.officer_reason = payload.reason
    bid.decided_by_id = current_user.id
    bid.decided_at = datetime.now(timezone.utc)

    tender = bid.tender
    if dec == "APPROVED":
        bid.status = "AWARDED"
        tender.status = "AWARDED"
        tender.awarded_bid_id = bid.id
        sev, title = "SUCCESS", f"Bid Approved: {tender.tender_ref}"
    elif dec == "REJECTED":
        bid.status = "REJECTED"
        sev, title = "CRITICAL", f"Bid Disqualified: {tender.tender_ref}"
    else:
        bid.status = "FLAGGED"
        sev, title = "WARNING", f"Bid Escalated to Committee: {tender.tender_ref}"

    if bid.vendor:
        create_notification(
            db,
            bid.vendor.user_id,
            "BID_UPDATE",
            sev,
            title,
            f"Decision: {dec}. Reason: {payload.reason}",
            "/vendor/profile",
        )

    log_audit(
        db,
        f"OFFICER_DECISION_{dec}",
        "BID",
        bid.id,
        f"{tender.tender_ref} | {payload.reason}",
        actor=current_user,
    )
    db.commit()
    return _serialize_bid(bid)


@router.get("/tenders/{tender_id}/report-pdf")
def download_evaluation_pdf(
    tender_id: int,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    rules = db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender_id).all()
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()
    pdf_bytes = generate_evaluation_pdf(tender, bids, rules)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="TenderLens_{tender.tender_ref}_Report.pdf"'},
    )
