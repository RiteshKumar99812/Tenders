from datetime import date
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from .. import models, oauth2
from ..config import settings
from ..database import get_db
from ..services.ai_provider import ai_provider

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Audit"])


def _norm(s: str) -> str:
    return (s or "").strip().lower()


def _parse_dirs(s: str) -> set:
    if not s:
        return set()
    return {d.strip().lower() for d in s.replace(";", ",").split(",") if len(d.strip()) > 2}


@router.get("/public-stats")
def public_landing_stats(db: Session = Depends(get_db)):
    return {
        "tenders_active": db.query(models.Tender).count(),
        "vendors_registered": db.query(models.VendorProfile).count(),
        "bids_verified": db.query(models.Bid).count(),
        "evidence_proofs": db.query(models.EvidenceArtifact).count(),
        "flagged_risks": db.query(models.Bid).filter(models.Bid.status == "FLAGGED").count(),
    }


@router.get("/govt-dashboard")
def govt_dashboard_stats(
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    today = date.today()
    tenders = db.query(models.Tender).all()
    bids = db.query(models.Bid).all()
    vendors = db.query(models.VendorProfile).all()
    docs = db.query(models.VendorDocument).all()
    proofs = db.query(models.EvidenceArtifact).count()

    return {
        "kpis": {
            "total_tenders": len(tenders),
            "evaluated_tenders": sum(1 for t in tenders if t.status in ("EVALUATED", "AWARDED")),
            "total_bids": len(bids),
            "qualified_bids": sum(1 for b in bids if b.status in ("QUALIFIED", "AWARDED")),
            "disqualified_bids": sum(1 for b in bids if b.status in ("DISQUALIFIED", "REJECTED")),
            "flagged_bids": sum(1 for b in bids if b.status == "FLAGGED"),
            "manual_review_bids": sum(1 for b in bids if b.status == "MANUAL_REQUIRED"),
            "registered_vendors": len(vendors),
            "evidence_proofs": proofs,
            "expired_vendor_docs": sum(
                1 for d in docs if (d.expiry_date or d.extracted_expiry_date) and (d.expiry_date or d.extracted_expiry_date) < today
            ),
        },
        "verification_mode": settings.verification_mode,
        "tinyfish_configured": bool(settings.tinyfish_api_key),
        "ai_providers": ai_provider.status_summary(),
        "recent_tenders": [
            {
                "id": t.id,
                "tender_ref": t.tender_ref,
                "title": t.title,
                "portal_name": t.portal_name,
                "evaluation_method": t.evaluation_method,
                "status": t.status,
                "checklist_confirmed": t.checklist_confirmed,
                "bid_count": len(t.bids),
                "flagged_count": sum(1 for b in t.bids if b.status == "FLAGGED"),
            }
            for t in sorted(tenders, key=lambda x: x.created_at or date.min, reverse=True)[:6]
        ],
    }


@router.get("/fraud-graph")
def fraud_collusion_graph(
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    vendors = db.query(models.VendorProfile).all()
    nodes = [
        {
            "id": v.id,
            "label": v.company_name,
            "city": v.city or "India",
            "gstin": v.gstin,
            "category": v.category,
            "flagged_bids": sum(1 for b in v.bids if b.status == "FLAGGED"),
            "disqualified_bids": sum(1 for b in v.bids if b.status in ("DISQUALIFIED", "REJECTED")),
            "total_bids": len(v.bids),
        }
        for v in vendors
    ]
    edges = []
    for i in range(len(vendors)):
        for j in range(i + 1, len(vendors)):
            a, b = vendors[i], vendors[j]
            reasons = []
            if a.registered_address and b.registered_address and len(a.registered_address) > 10:
                if _norm(a.registered_address) == _norm(b.registered_address):
                    reasons.append("Shared Address")
            if a.contact_phone and b.contact_phone and len(a.contact_phone) >= 8:
                if _norm(a.contact_phone) == _norm(b.contact_phone):
                    reasons.append("Shared Phone")
            common = _parse_dirs(a.directors).intersection(_parse_dirs(b.directors))
            if common:
                reasons.append(f"Shared Director: {', '.join(sorted(common)).title()}")
            if reasons:
                edges.append(
                    {
                        "source": a.id,
                        "target": b.id,
                        "source_name": a.company_name,
                        "target_name": b.company_name,
                        "reasons": reasons,
                        "severity": "HIGH" if len(reasons) >= 2 else "MEDIUM",
                    }
                )

    anomalies = []
    for t in db.query(models.Tender).all():
        if not t.price_benchmark:
            continue
        for bid in t.bids:
            dev = ((bid.quoted_price - t.price_benchmark) / t.price_benchmark) * 100.0
            anomalies.append(
                {
                    "tender_ref": t.tender_ref,
                    "tender_title": t.title,
                    "vendor_name": bid.vendor.company_name if bid.vendor else f"Vendor #{bid.vendor_id}",
                    "quoted_price": bid.quoted_price,
                    "benchmark": t.price_benchmark,
                    "deviation_pct": round(dev, 1),
                    "status": bid.status,
                    "price_unit": t.price_unit,
                }
            )
    return {"nodes": nodes, "edges": edges, "price_anomalies": anomalies}


@router.get("/vendors")
def list_all_vendors(
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    today = date.today()
    vendors = db.query(models.VendorProfile).order_by(models.VendorProfile.readiness_score.desc()).all()
    return [
        {
            "id": v.id,
            "company_name": v.company_name,
            "category": v.category,
            "city": v.city,
            "state": v.state,
            "gstin": v.gstin,
            "is_msme": v.is_msme,
            "is_debarred": v.is_debarred,
            "years_in_business": v.years_in_business,
            "annual_turnover_lakhs": v.annual_turnover_lakhs,
            "verification_status": v.verification_status,
            "readiness_score": v.readiness_score,
            "doc_count": len(v.documents),
            "expired_docs": sum(
                1 for d in v.documents if (d.expiry_date or d.extracted_expiry_date) and (d.expiry_date or d.extracted_expiry_date) < today
            ),
            "expiring_docs": sum(
                1
                for d in v.documents
                if (d.expiry_date or d.extracted_expiry_date)
                and 0 <= ((d.expiry_date or d.extracted_expiry_date) - today).days <= 60
            ),
            "total_bids": len(v.bids),
        }
        for v in vendors
    ]


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = 100,
    current_user: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    logs = (
        db.query(models.AuditLog)
        .order_by(models.AuditLog.created_at.desc())
        .limit(min(limit, 250))
        .all()
    )
    return [
        {
            "id": l.id,
            "actor_email": l.actor_email,
            "actor_role": l.actor_role,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at,
        }
        for l in logs
    ]
