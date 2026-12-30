import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..config import settings
from ..database import get_db
from ..services.ai_models import (
    generate_tender_executive_summary,
    generate_vendor_improvement_plan,
)
from ..services.notification_service import create_notification, log_audit
from ..services.pdf_service import generate_evaluation_pdf
from ..services.rules_engine import evaluate_and_rank_bids
from ..services.verification_agents import run_all_agents_for_bid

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
                        "image_url": f"/media/{ev.file_path}",
                        "source_url": ev.source_url,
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
    order = {"AWARDED": 0, "QUALIFIED": 1, "VERIFIED": 2, "FLAGGED": 3, "SUBMITTED": 4, "DISQUALIFIED": 5, "REJECTED": 6}
    bids.sort(key=lambda b: (order.get(b.status, 9), -b.composite_score, b.quoted_price))
    return {
        "tender_id": tender.id,
        "tender_ref": tender.tender_ref,
        "evaluation_method": tender.evaluation_method,
        "price_benchmark": tender.price_benchmark,
        "price_unit": tender.price_unit,
        "ai_summary": tender.ai_summary,
        "ai_model_used": tender.ai_model_used,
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
    Runs TenderLens Stages 2, 3 & 4:
      2. VERIFY — Parallel TinyFish-style Licence, Company & Price/Fraud agents per bid (asyncio.gather)
      3. COMPLY — Deterministic Python rules engine grades PASS/FAIL/FLAGGED/MANUAL_REQUIRED & ranks L1/QCBS
      4. RECOMMEND — Generates explainable executive summary + vendor improvement post-mortems
    """
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    rules = db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender_id).all()
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()
    if not bids:
        raise HTTPException(status_code=400, detail="No bids submitted on this tender yet")

    vendor_map = {v.id: v for v in db.query(models.VendorProfile).all()}

    for bid in bids:
        vendor = vendor_map.get(bid.vendor_id)
        if not vendor:
            continue
        docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vendor.id).all()

        # Clear previous checks so re-running is clean and deterministic
        db.query(models.VerificationCheck).filter(models.VerificationCheck.bid_id == bid.id).delete()
        db.flush()

        agent_outputs = await run_all_agents_for_bid(bid, vendor, docs, tender, bids, vendor_map, rules)
        for out in agent_outputs:
            chk = models.VerificationCheck(
                bid_id=bid.id,
                rule_id=out["rule_id"],
                agent_name=out["agent_name"],
                check_key=out["check_key"],
                requirement_text=out["requirement_text"],
                vendor_claim=out["vendor_claim"],
                agent_finding=out["agent_finding"],
                status=out["status"],
                source_name=out["source_name"],
                source_url=out["source_url"],
                valid_from=out["valid_from"],
                valid_to=out["valid_to"],
                confidence=out["confidence"],
                raw_json=out["raw_json"],
            )
            db.add(chk)
            db.flush()
            if out.get("proof_path"):
                db.add(
                    models.EvidenceArtifact(
                        check_id=chk.id,
                        artifact_type="AGENT_SCREENSHOT",
                        file_path=out["proof_path"],
                        source_url=out["source_url"],
                        notes=f"Auto-captured by {out['agent_name']}",
                    )
                )

    db.flush()
    db.refresh(tender)
    bids = db.query(models.Bid).filter(models.Bid.tender_id == tender_id).all()

    # Stage 3: Deterministic Rules Engine
    evaluate_and_rank_bids(tender, bids, rules)

    # Stage 4: AI Explainable Summary + Vendor LinkedIn Improvement Post-Mortems
    summary, model_used = generate_tender_executive_summary(tender, bids, provider=payload.ai_provider)
    tender.ai_summary = summary
    tender.ai_model_used = model_used
    tender.status = "EVALUATED"
    tender.checklist_confirmed = True

    for bid in bids:
        vendor = vendor_map.get(bid.vendor_id)
        if not vendor:
            continue
        feedback = generate_vendor_improvement_plan(
            vendor.company_name, tender.title, bid.status, bid.checks, provider=payload.ai_provider
        )
        bid.improvement_feedback = json.dumps(feedback)
        failed_cnt = sum(1 for c in bid.checks if c.status == "FAIL")
        flagged_cnt = sum(1 for c in bid.checks if c.status == "FLAGGED")
        bid.ai_verdict_summary = (
            f"{bid.rank_label}: {sum(1 for c in bid.checks if c.status == 'PASS')}/{len(bid.checks)} checks passed"
            + (f", {failed_cnt} failed" if failed_cnt else "")
            + (f", {flagged_cnt} flagged" if flagged_cnt else "")
        )

    log_audit(
        db,
        "EVALUATION_PIPELINE_RUN",
        "TENDER",
        tender.id,
        f"Ran 3 parallel agents + deterministic {tender.evaluation_method} engine on {len(bids)} bids ({model_used})",
        actor=current_user,
    )
    db.commit()

    return get_tender_bids(tender_id, current_user=current_user, db=db)


@router.post("/checks/{check_id}/manual-proof")
async def upload_manual_proof(
    check_id: int,
    new_status: str = Form(...),  # PASS | FAIL | FLAGGED
    notes: str = Form(...),
    file: Optional[UploadFile] = File(None),
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    chk = db.query(models.VerificationCheck).filter(models.VerificationCheck.id == check_id).first()
    if not chk:
        raise HTTPException(status_code=404, detail="Verification check not found")

    if file and file.filename:
        ev_dir = Path(settings.storage_dir) / "evidence"
        ev_dir.mkdir(parents=True, exist_ok=True)
        safe = re.sub(r"[^a-zA-Z0-9._-]", "_", file.filename)
        fname = f"manual_chk{chk.id}_{int(datetime.now(timezone.utc).timestamp())}_{safe}"
        (ev_dir / fname).write_bytes(await file.read())
        db.add(
            models.EvidenceArtifact(
                check_id=chk.id,
                artifact_type="MANUAL_UPLOAD",
                file_path=f"evidence/{fname}",
                source_url="Officer Manual Verification",
                uploaded_by_id=current_user.id,
                notes=notes,
            )
        )

    chk.status = new_status.upper() if new_status.upper() in ("PASS", "FAIL", "FLAGGED") else chk.status
    chk.agent_finding = f"[Officer Manual Override] {notes}"
    chk.confidence = 1.0
    db.flush()

    bid = chk.bid
    tender = bid.tender
    all_bids = db.query(models.Bid).filter(models.Bid.tender_id == tender.id).all()
    rules = db.query(models.TenderRule).filter(models.TenderRule.tender_id == tender.id).all()
    evaluate_and_rank_bids(tender, all_bids, rules)
    log_audit(
        db,
        "MANUAL_PROOF_OVERRIDE",
        "VERIFICATION_CHECK",
        chk.id,
        f"Officer set status={chk.status} on bid #{bid.id}: {notes}",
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
        raise HTTPException(status_code=400, detail="Decision must be APPROVED, REJECTED, or FLAGGED_COMMITTEE")

    bid.officer_decision = dec
    bid.officer_reason = payload.reason
    bid.decided_by_id = current_user.id
    bid.decided_at = datetime.now(timezone.utc)

    tender = bid.tender
    if dec == "APPROVED":
        bid.status = "AWARDED"
        tender.status = "AWARDED"
        tender.awarded_bid_id = bid.id
        sev, title = "SUCCESS", f"Bid Approved / Recommended: {tender.tender_ref}"
    elif dec == "REJECTED":
        bid.status = "REJECTED"
        sev, title = "CRITICAL", f"Bid Disqualified by Officer: {tender.tender_ref}"
    else:
        bid.status = "FLAGGED"
        sev, title = "WARNING", f"Bid Sent to Committee Review: {tender.tender_ref}"

    if bid.vendor:
        create_notification(
            db,
            bid.vendor.user_id,
            "BID_UPDATE",
            sev,
            title,
            f"Decision: {dec}. Reason: {payload.reason}. View improvement insights in your Vendor Profile.",
            "/vendor/profile",
        )

    log_audit(
        db,
        f"OFFICER_DECISION_{dec}",
        "BID",
        bid.id,
        f"{tender.tender_ref} | {bid.vendor.company_name if bid.vendor else bid.vendor_id} — {payload.reason}",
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
