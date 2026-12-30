from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security.oauth2 import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas, utils
from ..database import get_db
from ..services.ai_models import get_available_providers
from ..services.notification_service import log_audit, recompute_vendor_readiness

router = APIRouter(tags=["Authentication"])


def _build_token_response(user: models.User) -> dict:
    access_token = oauth2.create_access_token(
        data={"user_id": user.id, "role": user.role, "email": user.email}
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "user_id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "vendor_profile_id": user.vendor_profile.id if user.vendor_profile else None,
    }


@router.post("/login", response_model=schemas.Token)
def login(
    user_credentials: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Standard OAuth2 password login matching Sociall repository conventions."""
    user = (
        db.query(models.User)
        .filter(models.User.email == user_credentials.username.strip().lower())
        .first()
    )
    if not user or not utils.verify_password(user_credentials.password, user.password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid Credentials",
        )
    log_audit(db, "USER_LOGIN", "USER", user.id, f"OAuth2 login via /login ({user.role})", actor=user)
    db.commit()
    return _build_token_response(user)


@router.post("/auth/portal-login", response_model=schemas.Token)
def portal_login(payload: schemas.PortalLogin, db: Session = Depends(get_db)):
    """Strict role-isolated portal login for Vendor Portal or Government Officer Portal."""
    user = (
        db.query(models.User)
        .filter(models.User.email == payload.email.strip().lower())
        .first()
    )
    if not user or not utils.verify_password(payload.password, user.password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid Credentials",
        )
    expected_role = payload.portal.upper()
    if user.role != expected_role:
        portal_name = "Vendor Portal" if user.role == "VENDOR" else "Government Officer Portal"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account belongs to the {portal_name}. Please sign in through the correct portal.",
        )
    log_audit(db, "PORTAL_LOGIN", "USER", user.id, f"Authenticated to {expected_role} portal", actor=user)
    db.commit()
    return _build_token_response(user)


@router.post("/auth/register/vendor", status_code=status.HTTP_201_CREATED, response_model=schemas.Token)
def register_vendor(payload: schemas.VendorRegister, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    user = models.User(
        email=email,
        password=utils.Hash(payload.password),
        full_name=payload.full_name,
        phone_number=payload.phone_number,
        role="VENDOR",
    )
    db.add(user)
    db.flush()

    profile = models.VendorProfile(
        user_id=user.id,
        company_name=payload.company_name,
        headline=f"{payload.category} Supplier | TenderLens Registered Vendor",
        category=payload.category,
        gstin=payload.gstin,
        cin=payload.cin,
        registered_address=payload.registered_address,
        city=payload.city,
        state=payload.state,
        contact_phone=payload.phone_number,
        is_msme=payload.is_msme,
        years_in_business=payload.years_in_business,
        annual_turnover_lakhs=payload.annual_turnover_lakhs,
        verification_status="PENDING",
    )
    db.add(profile)
    db.flush()
    recompute_vendor_readiness(db, profile)
    log_audit(db, "VENDOR_REGISTERED", "VENDOR", profile.id, f"Registered vendor: {profile.company_name}", actor=user)
    db.commit()
    db.refresh(user)
    return _build_token_response(user)


@router.post("/auth/register/govt", status_code=status.HTTP_201_CREATED, response_model=schemas.Token)
def register_govt(payload: schemas.GovtRegister, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    user = models.User(
        email=email,
        password=utils.Hash(payload.password),
        full_name=payload.full_name,
        phone_number=payload.phone_number,
        role="GOVT_OFFICER",
        department=payload.department,
        officer_id=payload.officer_id,
    )
    db.add(user)
    db.flush()
    log_audit(db, "OFFICER_REGISTERED", "USER", user.id, f"Registered officer ({payload.department})", actor=user)
    db.commit()
    db.refresh(user)
    return _build_token_response(user)


@router.get("/auth/me", response_model=schemas.UserOut)
def get_me(current_user: models.User = Depends(oauth2.get_current_user)):
    return current_user


@router.get("/auth/ai-providers")
def list_ai_providers():
    return {"providers": get_available_providers()}
