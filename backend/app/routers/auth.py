from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from fastapi.security.oauth2 import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from .. import models, oauth2, schemas, utils
from ..config import settings
from ..database import get_db
from ..services.email_service import send_email
from ..services.notification_service import log_audit, recompute_vendor_readiness
from ..services.security import (
    generate_otp_code,
    hash_secret_token,
    rate_limiter,
    verify_recaptcha_if_configured,
    verify_revoke_link_token,
    verify_secret_token,
)

router = APIRouter(tags=["Authentication"])

GENERIC_OTP_MSG = {
    "message": "If this email is eligible for registration, a verification OTP has been sent."
}
GENERIC_RESET_MSG = {
    "message": "If an account exists for this email, a password reset code has been sent."
}


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _build_token_response(user: models.User, token: str, token_id: str) -> dict:
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "user_id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "token_id": token_id,
        "vendor_profile_id": user.vendor_profile.id if user.vendor_profile else None,
    }


def _utc_aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


# --- 1. Vendor Email OTP Signup (PendingSignup) ---
@router.post("/auth/signup/request-otp", status_code=status.HTTP_202_ACCEPTED)
def signup_request_otp(
    payload: schemas.VendorSignupRequestOTP,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("signup_otp", ip, max_requests=8, window_seconds=300)
    email = payload.email.strip().lower()

    # Always return identical response to prevent account enumeration
    existing_user = db.query(models.User).filter(models.User.email == email).first()
    if existing_user:
        return GENERIC_OTP_MSG

    now = datetime.now(timezone.utc)
    pending = db.query(models.PendingSignup).filter(models.PendingSignup.email == email).first()
    if pending:
        elapsed = (now - _utc_aware(pending.last_sent_at)).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds:
            return GENERIC_OTP_MSG

    otp = generate_otp_code(6)
    otp_hash = hash_secret_token(otp)
    expires_at = now + timedelta(minutes=settings.otp_expire_minutes)

    if pending:
        pending.password_hash = utils.Hash(payload.password)
        pending.full_name = payload.full_name
        pending.phone_number = payload.phone_number
        pending.company_name = payload.company_name
        pending.category = payload.category
        pending.gstin = payload.gstin
        pending.cin = payload.cin
        pending.registered_address = payload.registered_address
        pending.city = payload.city
        pending.state = payload.state
        pending.is_msme = payload.is_msme
        pending.otp_hash = otp_hash
        pending.attempts = 0
        pending.expires_at = expires_at
        pending.last_sent_at = now
    else:
        pending = models.PendingSignup(
            email=email,
            password_hash=utils.Hash(payload.password),
            full_name=payload.full_name,
            phone_number=payload.phone_number,
            company_name=payload.company_name,
            category=payload.category,
            gstin=payload.gstin,
            cin=payload.cin,
            registered_address=payload.registered_address,
            city=payload.city,
            state=payload.state,
            is_msme=payload.is_msme,
            otp_hash=otp_hash,
            attempts=0,
            expires_at=expires_at,
            last_sent_at=now,
        )
        db.add(pending)

    db.commit()
    send_email(
        email,
        "Your TenderLens Verification Code",
        f"Your 6-digit OTP is: {otp}\nThis code expires in {settings.otp_expire_minutes} minutes.",
        log_body_on_local=True,
    )
    return GENERIC_OTP_MSG


@router.post("/auth/signup/resend-otp", status_code=status.HTTP_202_ACCEPTED)
def signup_resend_otp(
    payload: schemas.ResendOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("resend_otp", ip, max_requests=6, window_seconds=300)
    email = payload.email.strip().lower()
    pending = db.query(models.PendingSignup).filter(models.PendingSignup.email == email).first()
    if not pending:
        return GENERIC_OTP_MSG

    now = datetime.now(timezone.utc)
    elapsed = (now - _utc_aware(pending.last_sent_at)).total_seconds()
    if elapsed < settings.otp_resend_cooldown_seconds:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {int(settings.otp_resend_cooldown_seconds - elapsed)} seconds before resending OTP.",
        )

    otp = generate_otp_code(6)
    pending.otp_hash = hash_secret_token(otp)
    pending.attempts = 0
    pending.expires_at = now + timedelta(minutes=settings.otp_expire_minutes)
    pending.last_sent_at = now
    db.commit()

    send_email(
        email,
        "Your New TenderLens Verification Code",
        f"Your new 6-digit OTP is: {otp}\nThis code expires in {settings.otp_expire_minutes} minutes.",
        log_body_on_local=True,
    )
    return GENERIC_OTP_MSG


@router.post("/auth/signup/verify-otp", status_code=status.HTTP_201_CREATED, response_model=schemas.Token)
def signup_verify_otp(
    payload: schemas.VerifyOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("verify_otp", ip, max_requests=12, window_seconds=300)
    email = payload.email.strip().lower()

    pending = db.query(models.PendingSignup).filter(models.PendingSignup.email == email).first()
    invalid_exc = HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Invalid or expired verification code.",
    )
    if not pending:
        raise invalid_exc

    now = datetime.now(timezone.utc)
    if pending.attempts >= settings.otp_max_attempts:
        db.delete(pending)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP attempts exceeded. Please request a new signup code.",
        )

    if _utc_aware(pending.expires_at) < now:
        db.delete(pending)
        db.commit()
        raise invalid_exc

    if not verify_secret_token(payload.otp_code.strip(), pending.otp_hash):
        pending.attempts += 1
        db.commit()
        raise invalid_exc

    # Create verified VENDOR user (never GOVT_OFFICER!)
    user = models.User(
        email=pending.email,
        password=pending.password_hash,
        full_name=pending.full_name,
        phone_number=pending.phone_number,
        role="VENDOR",
        email_verified=True,
    )
    db.add(user)
    db.flush()

    profile = models.VendorProfile(
        user_id=user.id,
        company_name=pending.company_name,
        headline=f"{pending.category} Supplier",
        category=pending.category,
        gstin=pending.gstin,
        cin=pending.cin,
        registered_address=pending.registered_address,
        city=pending.city,
        state=pending.state,
        contact_phone=pending.phone_number,
        is_msme=pending.is_msme,
        verification_status="PENDING",
    )
    db.add(profile)
    db.flush()
    recompute_vendor_readiness(db, profile)
    db.delete(pending)

    token, sess = oauth2.create_access_token_and_session(db, user, request)
    log_audit(
        db,
        "VENDOR_REGISTERED_OTP",
        "VENDOR",
        profile.id,
        f"Vendor verified email via OTP and registered: {profile.company_name}",
        actor=user,
    )
    db.commit()
    db.refresh(user)
    return _build_token_response(user, token, sess.token_id)


# --- 2. Forgot & Reset Password ---
@router.post("/auth/forgot-password", status_code=status.HTTP_202_ACCEPTED)
def forgot_password(
    payload: schemas.ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("forgot_pw", ip, max_requests=6, window_seconds=300)
    email = payload.email.strip().lower()
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        return GENERIC_RESET_MSG

    code = generate_otp_code(6)
    now = datetime.now(timezone.utc)
    rec = models.PasswordResetToken(
        user_id=user.id,
        token_hash=hash_secret_token(code),
        attempts=0,
        expires_at=now + timedelta(minutes=settings.reset_token_expire_minutes),
    )
    db.add(rec)
    db.commit()

    send_email(
        user.email,
        "TenderLens Password Reset Code",
        f"Your password reset code is: {code}\nThis code expires in {settings.reset_token_expire_minutes} minutes.",
        log_body_on_local=True,
    )
    return GENERIC_RESET_MSG


@router.post("/auth/reset-password")
def reset_password(
    payload: schemas.ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("reset_pw", ip, max_requests=10, window_seconds=300)
    email = payload.email.strip().lower()
    invalid_exc = HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Invalid or expired reset code.",
    )
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise invalid_exc

    rec = (
        db.query(models.PasswordResetToken)
        .filter(
            models.PasswordResetToken.user_id == user.id,
            models.PasswordResetToken.used_at.is_(None),
        )
        .order_by(models.PasswordResetToken.created_at.desc())
        .first()
    )
    if not rec:
        raise invalid_exc

    if rec.attempts >= settings.reset_max_attempts:
        rec.used_at = datetime.now(timezone.utc)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum reset attempts exceeded. Please request a new reset code.",
        )

    now = datetime.now(timezone.utc)
    if _utc_aware(rec.expires_at) < now:
        rec.used_at = now
        db.commit()
        raise invalid_exc

    if not verify_secret_token(payload.reset_code.strip(), rec.token_hash):
        rec.attempts += 1
        db.commit()
        raise invalid_exc

    user.password = utils.Hash(payload.new_password)
    user.failed_login_count = 0
    rec.used_at = now
    # Revoke all existing sessions on password reset
    db.query(models.UserSession).filter(
        models.UserSession.user_id == user.id,
        models.UserSession.revoked_at.is_(None),
    ).update({"revoked_at": now})
    log_audit(db, "PASSWORD_RESET", "USER", user.id, "Password reset & all sessions revoked", actor=user)
    db.commit()
    return {"message": "Password updated successfully. Please sign in again."}


# --- 3. Standard OAuth2 /login & Role-Isolated /auth/portal-login ---
@router.post("/login", response_model=schemas.Token)
def login(
    request: Request,
    user_credentials: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("login", ip, max_requests=20, window_seconds=300)
    email = user_credentials.username.strip().lower()
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user or not utils.verify_password(user_credentials.password, user.password):
        if user:
            user.failed_login_count += 1
            user.last_failed_login_at = datetime.now(timezone.utc)
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid Credentials",
        )

    user.failed_login_count = 0
    token, sess = oauth2.create_access_token_and_session(db, user, request)
    log_audit(db, "USER_LOGIN", "USER", user.id, f"OAuth2 login ({user.role})", actor=user)
    db.commit()
    return _build_token_response(user, token, sess.token_id)


@router.post("/auth/portal-login", response_model=schemas.Token)
async def portal_login(
    payload: schemas.PortalLogin,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    rate_limiter.check("portal_login", ip, max_requests=20, window_seconds=300)
    email = payload.email.strip().lower()
    user = db.query(models.User).filter(models.User.email == email).first()

    # Check optional reCAPTCHA after threshold failed logins
    if user and user.failed_login_count >= settings.login_recaptcha_threshold and settings.recaptcha_secret_key:
        ok = await verify_recaptcha_if_configured(payload.recaptcha_token, ip)
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="reCAPTCHA verification required after multiple failed attempts.",
            )

    if not user or not utils.verify_password(payload.password, user.password):
        if user:
            user.failed_login_count += 1
            user.last_failed_login_at = datetime.now(timezone.utc)
            db.commit()
            if (
                user.failed_login_count >= settings.login_recaptcha_threshold
                and settings.recaptcha_secret_key
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Invalid Credentials. reCAPTCHA required on next attempt.",
                )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid Credentials",
        )

    expected_role = payload.portal.upper()
    if user.role != expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account cannot sign in to this portal.",
        )

    user.failed_login_count = 0
    token, sess = oauth2.create_access_token_and_session(db, user, request)
    log_audit(db, "PORTAL_LOGIN", "USER", user.id, f"Signed in to {expected_role} portal", actor=user)
    db.commit()
    return _build_token_response(user, token, sess.token_id)


@router.get("/auth/login-config")
def login_config():
    return {
        "recaptcha_enabled": bool(settings.recaptcha_secret_key),
        "recaptcha_threshold": settings.login_recaptcha_threshold,
        "verification_mode": settings.verification_mode,
        "seed_demo": settings.seed_demo,
    }


# --- 4. Session Management & Revocation ---
@router.post("/auth/logout")
def logout(
    pair=Depends(oauth2.get_current_user_and_session),
    db: Session = Depends(get_db),
):
    user, sess = pair
    sess.revoked_at = datetime.now(timezone.utc)
    log_audit(db, "USER_LOGOUT", "USER_SESSION", sess.token_id, "Session revoked on logout", actor=user)
    db.commit()
    return {"message": "Signed out and session revoked."}


@router.get("/auth/sessions", response_model=List[schemas.UserSessionOut])
def list_sessions(
    pair=Depends(oauth2.get_current_user_and_session),
    db: Session = Depends(get_db),
):
    user, current_sess = pair
    sessions = (
        db.query(models.UserSession)
        .filter(models.UserSession.user_id == user.id)
        .order_by(models.UserSession.created_at.desc())
        .limit(25)
        .all()
    )
    return [
        schemas.UserSessionOut(
            token_id=s.token_id,
            ip_address=s.ip_address,
            user_agent=s.user_agent,
            is_new_device=s.is_new_device,
            is_current=(s.token_id == current_sess.token_id),
            revoked_at=s.revoked_at,
            expires_at=s.expires_at,
            created_at=s.created_at,
        )
        for s in sessions
    ]


@router.post("/auth/sessions/{token_id}/revoke")
def revoke_session(
    token_id: str,
    pair=Depends(oauth2.get_current_user_and_session),
    db: Session = Depends(get_db),
):
    user, _ = pair
    sess = (
        db.query(models.UserSession)
        .filter(models.UserSession.token_id == token_id, models.UserSession.user_id == user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    sess.revoked_at = datetime.now(timezone.utc)
    log_audit(db, "SESSION_REVOKED", "USER_SESSION", token_id, "User revoked device session", actor=user)
    db.commit()
    return {"message": "Session revoked."}


@router.get("/auth/sessions/revoke-by-link", response_class=HTMLResponse)
def revoke_session_by_link(token: str = Query(...), db: Session = Depends(get_db)):
    parsed = verify_revoke_link_token(token)
    if not parsed:
        return HTMLResponse("<h3>Invalid or expired revocation link.</h3>", status_code=400)
    token_id, user_id = parsed
    sess = (
        db.query(models.UserSession)
        .filter(models.UserSession.token_id == token_id, models.UserSession.user_id == user_id)
        .first()
    )
    if sess and sess.revoked_at is None:
        sess.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return HTMLResponse(
        "<h2>Session revoked</h2><p>That device has been signed out of TenderLens. "
        "We recommend changing your password if you did not recognize the login.</p>"
    )


@router.get("/auth/me", response_model=schemas.UserOut)
def get_me(current_user: models.User = Depends(oauth2.get_current_user)):
    return current_user
