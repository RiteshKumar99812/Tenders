from datetime import date, datetime, timezone
from sqlalchemy.orm import Session
from .. import models
from ..config import settings


def log_audit(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str = "",
    details: str = "",
    actor: models.User = None,
):
    entry = models.AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else "system@tenderlens.gov.in",
        actor_role=actor.role if actor else "SYSTEM",
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details=details,
    )
    db.add(entry)


def create_notification(
    db: Session,
    user_id: int,
    notif_type: str,
    severity: str,
    title: str,
    message: str,
    link_url: str = None,
):
    n = models.Notification(
        user_id=user_id,
        notif_type=notif_type,
        severity=severity,
        title=title,
        message=message,
        link_url=link_url,
    )
    db.add(n)
    return n


def recompute_vendor_readiness(db: Session, vendor: models.VendorProfile) -> float:
    """Computes vendor readiness score (0–100) based on valid vault docs & experiences."""
    today = date.today()
    docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vendor.id).all()
    exps = db.query(models.VendorExperience).filter(models.VendorExperience.vendor_id == vendor.id).all()

    score = 15.0  # Base profile
    if vendor.gstin:
        score += 10.0
    if vendor.registered_address and vendor.contact_phone:
        score += 5.0

    valid_types = set()
    expired_penalty = 0.0
    for d in docs:
        if d.expiry_date and d.expiry_date < today:
            expired_penalty += 10.0
        elif d.status in ("VERIFIED", "EXPIRING_SOON"):
            valid_types.add(d.doc_type)

    score += min(45.0, len(valid_types) * 11.25)
    score += min(25.0, len(exps) * 8.5)
    score -= expired_penalty
    if vendor.is_debarred:
        score = min(score, 20.0)

    final_score = round(max(0.0, min(100.0, score)), 1)
    vendor.readiness_score = final_score
    return final_score


def scan_document_expiries(db: Session, alert_window_days: int = None) -> int:
    """
    Updates VendorDocument expiry statuses and generates deduplicated notifications
    for expired or soon-to-expire vendor certificates.
    Returns count of new notifications created.
    """
    window = alert_window_days or settings.expiry_alert_days
    today = date.today()
    created_count = 0

    docs = db.query(models.VendorDocument).all()
    for doc in docs:
        if not doc.expiry_date:
            continue
        days_left = (doc.expiry_date - today).days
        vendor = doc.vendor
        if not vendor:
            continue

        new_notif = None
        if days_left < 0:
            doc.status = "EXPIRED"
            title = f"Document Expired: {doc.title}"
            msg = (
                f"Your {doc.doc_type.replace('_', ' ')} ({doc.doc_number or doc.title}) expired "
                f"{abs(days_left)} day(s) ago on {doc.expiry_date.isoformat()}. "
                "Bids relying on this document will be auto-disqualified until renewed."
            )
            new_notif = ("DOC_EXPIRED", "CRITICAL", title, msg)
        elif days_left <= window:
            if doc.status in ("VERIFIED", "PENDING"):
                doc.status = "EXPIRING_SOON"
            sev = "WARNING" if days_left <= 30 else "INFO"
            title = f"Renewal Alert ({days_left}d left): {doc.title}"
            msg = (
                f"Your {doc.doc_type.replace('_', ' ')} ({doc.doc_number or doc.title}) expires on "
                f"{doc.expiry_date.isoformat()} ({days_left} day(s) remaining). Renew now to stay bid-ready."
            )
            new_notif = ("DOC_EXPIRY", sev, title, msg)

        if new_notif:
            ntype, sev, title, msg = new_notif
            existing = (
                db.query(models.Notification)
                .filter(
                    models.Notification.user_id == vendor.user_id,
                    models.Notification.notif_type == ntype,
                    models.Notification.title == title,
                )
                .first()
            )
            if not existing:
                create_notification(
                    db,
                    user_id=vendor.user_id,
                    notif_type=ntype,
                    severity=sev,
                    title=title,
                    message=msg,
                    link_url="/vendor/documents",
                )
                doc.last_alert_sent_at = datetime.now(timezone.utc)
                created_count += 1

    # Recompute readiness for all vendors
    for v in db.query(models.VendorProfile).all():
        recompute_vendor_readiness(db, v)

    db.commit()
    return created_count
