from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas
from ..database import get_db
from ..services.notification_service import scan_document_expiries

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("/", response_model=list[schemas.NotificationOut])
def list_notifications(
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.Notification)
        .filter(models.Notification.user_id == current_user.id)
        .order_by(models.Notification.created_at.desc())
        .all()
    )


@router.get("/unread-count")
def unread_count(
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    cnt = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == current_user.id, models.Notification.is_read == False)
        .count()
    )
    return {"unread": cnt}


@router.post("/{notif_id}/read")
def mark_read(
    notif_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    n = (
        db.query(models.Notification)
        .filter(models.Notification.id == notif_id, models.Notification.user_id == current_user.id)
        .first()
    )
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.commit()
    return {"status": "read"}


@router.post("/read-all")
def mark_all_read(
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    db.query(models.Notification).filter(models.Notification.user_id == current_user.id).update(
        {"is_read": True}
    )
    db.commit()
    return {"status": "ok"}


@router.post("/scan-expiries")
def trigger_expiry_scan(
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    """Triggers deduplicated 60/30/7/0-day expiry alert scan (in-app + email)."""
    return scan_document_expiries(db)
