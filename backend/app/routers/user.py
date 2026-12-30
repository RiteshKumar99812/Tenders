from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas, utils
from ..database import get_db
from ..services.notification_service import log_audit

router = APIRouter(prefix="/users", tags=["Users"])


@router.post("/invite-officer", status_code=status.HTTP_201_CREATED, response_model=schemas.UserOut)
def invite_officer(
    payload: schemas.OfficerUserCreate,
    current_officer: models.User = Depends(oauth2.require_govt_officer),
    db: Session = Depends(get_db),
):
    """
    Officers can ONLY be created via CLI (scripts/create_officer.py) or by an
    existing authenticated GOVT_OFFICER invite. No public officer signup exists.
    """
    email = payload.email.strip().lower()
    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )
    new_officer = models.User(
        email=email,
        password=utils.Hash(payload.password),
        full_name=payload.full_name,
        phone_number=payload.phone_number,
        role="GOVT_OFFICER",
        department=payload.department,
        officer_id=payload.officer_id,
        email_verified=True,
    )
    db.add(new_officer)
    db.flush()
    log_audit(
        db,
        "OFFICER_INVITED",
        "USER",
        new_officer.id,
        f"Created officer {email} ({payload.department})",
        actor=current_officer,
    )
    db.commit()
    db.refresh(new_officer)
    return new_officer


@router.get("/{id}", response_model=schemas.UserOut)
def get_user(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(oauth2.get_current_user),
):
    """Strictly owner-only for vendors; officers may read user records for evaluation."""
    if current_user.role != "GOVT_OFFICER" and current_user.id != id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view this user record.",
        )
    user = db.query(models.User).filter(models.User.id == id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id {id} not found",
        )
    return user
