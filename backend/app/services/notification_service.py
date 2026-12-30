from datetime import date, datetime, timezone
from typing import List
from sqlalchemy.orm import Session
from .. import models
from ..config import settings
from .email_service import send_email


def _thresholds() -> List[int]:
    vals = []
    for part in settings.expiry_alert_days.split(","):
        try:
            vals.append(int(part.strip()))
        except ValueError:
            continue
    return sorted(vals or [60, 30, 7, 0], reverse=True)


def log_audit(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str = "",
    details: str = "",
    actor: models.User = None,
):
    db.add(
        models.AuditLog(
            actor_id=actor.id if actor else None,
            actor_email=actor.email if actor else "system@tenderlens.local",
            actor_role=actor.role if actor else "SYSTEM",
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            details=details,
        )
    )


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
    """Computes vendor readiness from confirmed/verified documents & experiences."""
    today = date.today()
    docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == vendor.id).all()
    exps = db.query(models.VendorExperience).filter(models.VendorExperience.vendor_id == vendor.id).all()

    score = 10.0
    if vendor.gstin:
        score += 10.0
    if vendor.registered_address and vendor.contact_phone:
        score += 5.0

    verified_types = set()
    expired_penalty = 0.0
    for d in docs:
        eff_expiry = d.expiry_date or d.extracted_expiry_date
        if eff_expiry and eff_expiry < today:
            expired_penalty += 10.0
        elif d.status == "VERIFIED":
            verified_types.add(d.doc_type)
        elif d.vendor_confirmed and d.status in ("MANUAL_REQUIRED", "EXPIRING_SOON"):
            score += 5.0

    score += min(45.0, len(verified_types) * 15.0)
    score += min(25.0, len(exps) * 8.0)
    score -= expired_penalty
    if vendor.is_debarred:
        score = min(score, 20.0)

    final_score = round(max(0.0, min(100.0, score)), 1)
    vendor.readiness_score = final_score
    return final_score


def _match_threshold(days_left: int, thresholds: List[int]) -> int | None:
    if days_left <= 0:
        return 0
    for t in sorted(thresholds):
        if t > 0 and days_left <= t:
            return t
    return None


def scan_document_expiries(db: Session) -> dict:
    """
    Daily expiry alert engine for thresholds 60, 30, 7, and 0 (expired).
    Sends deduplicated IN_APP notifications and EMAIL alerts using NotificationDeliveryLog.
    """
    today = date.today()
    thresholds = _thresholds()
    in_app_sent = 0
    emails_sent = 0

    docs = db.query(models.VendorDocument).all()
    for doc in docs:
        eff_expiry = doc.expiry_date or doc.extracted_expiry_date
        if not eff_expiry or not doc.vendor or not doc.vendor.user:
            continue

        days_left = (eff_expiry - today).days
        bucket = _match_threshold(days_left, thresholds)
        if bucket is None:
            continue

        if bucket == 0:
            doc.status = "EXPIRED"
            ntype, sev = "DOC_EXPIRED", "CRITICAL"
            title = f"Document Expired: {doc.title}"
            msg = (
                f"Your {doc.doc_type.replace('_', ' ')} expired on {eff_expiry.isoformat()} "
                f"({abs(days_left)} day(s) ago). Upload a renewed copy to remain bid-eligible."
            )
        else:
            if doc.status not in ("EXPIRED", "REJECTED"):
                doc.status = "EXPIRING_SOON"
            ntype = "DOC_EXPIRY"
            sev = "WARNING" if bucket <= 30 else "INFO"
            title = f"Renewal Alert ({bucket}d threshold, {days_left}d left): {doc.title}"
            msg = (
                f"Your {doc.doc_type.replace('_', ' ')} expires on {eff_expiry.isoformat()} "
                f"({days_left} day(s) remaining). Please renew before submission deadlines."
            )

        user = doc.vendor.user

        # In-app deduplicated delivery
        has_in_app = (
            db.query(models.NotificationDeliveryLog)
            .filter_by(document_id=doc.id, threshold_days=bucket, channel="IN_APP")
            .first()
        )
        if not has_in_app:
            create_notification(db, user.id, ntype, sev, title, msg, "/vendor/documents")
            db.add(
                models.NotificationDeliveryLog(
                    document_id=doc.id, threshold_days=bucket, channel="IN_APP"
                )
            )
            doc.last_alert_sent_at = datetime.now(timezone.utc)
            in_app_sent += 1

        # Email deduplicated delivery
        has_email = (
            db.query(models.NotificationDeliveryLog)
            .filter_by(document_id=doc.id, threshold_days=bucket, channel="EMAIL")
            .first()
        )
        if not has_email:
            ok, _ = send_email(user.email, title, msg, log_body_on_local=False)
            if ok:
                db.add(
                    models.NotificationDeliveryLog(
                        document_id=doc.id, threshold_days=bucket, channel="EMAIL"
                    )
                )
                emails_sent += 1

    for v in db.query(models.VendorProfile).all():
        recompute_vendor_readiness(db, v)

    db.commit()
    return {"in_app_sent": in_app_sent, "emails_sent": emails_sent, "thresholds": thresholds}
