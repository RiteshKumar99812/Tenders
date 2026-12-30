import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from . import database, models, schemas
from .config import settings
from .services.email_service import send_email
from .services.security import compute_device_fingerprint, create_revoke_link_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="login", auto_error=False)

SECRET_KEY = settings.secret_key
ALGORITHM = settings.algorithm
ACCESS_TOKEN_EXPIRE_MINUTES = settings.access_token_expire_minutes


def create_access_token_and_session(
    db: Session,
    user: models.User,
    request: Optional[Request] = None,
) -> Tuple[str, models.UserSession]:
    """Issues a JWT with a unique token_id (jti) backed by a revocable UserSession row."""
    token_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    ip_addr = request.client.host if (request and request.client) else "unknown"
    ua = request.headers.get("user-agent", "unknown")[:390] if request else "unknown"
    fp = compute_device_fingerprint(ip_addr, ua)

    known_device = (
        db.query(models.UserSession)
        .filter(
            models.UserSession.user_id == user.id,
            models.UserSession.device_fingerprint == fp,
        )
        .first()
    )
    has_any_prior = (
        db.query(models.UserSession)
        .filter(models.UserSession.user_id == user.id)
        .first()
    )
    is_new_device = bool(has_any_prior and not known_device)

    sess = models.UserSession(
        user_id=user.id,
        token_id=token_id,
        ip_address=ip_addr,
        user_agent=ua,
        device_fingerprint=fp,
        is_new_device=is_new_device,
        expires_at=expire,
    )
    db.add(sess)
    db.flush()

    if is_new_device:
        revoke_tok = create_revoke_link_token(token_id, user.id)
        revoke_url = f"{settings.backend_url.rstrip('/')}/auth/sessions/revoke-by-link?token={revoke_tok}"
        send_email(
            user.email,
            "New Device Login Alert — TenderLens",
            (
                f"A new sign-in occurred on your TenderLens account.\n"
                f"IP: {ip_addr}\nDevice: {ua}\nTime (UTC): {now.isoformat()}\n\n"
                f"If this was not you, revoke this session immediately:\n{revoke_url}\n"
            ),
            log_body_on_local=False,
        )

    encoded_jwt = jwt.encode(
        {
            "user_id": user.id,
            "role": user.role,
            "jti": token_id,
            "exp": expire,
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    return encoded_jwt, sess


def verify_access_token(token: str, credentials_exception) -> schemas.TokenData:
    try:
        decoded_token = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = decoded_token.get("user_id")
        role = decoded_token.get("role")
        jti = decoded_token.get("jti")
        if user_id is None or not jti:
            raise credentials_exception
        return schemas.TokenData(id=str(user_id), role=role, token_id=str(jti))
    except JWTError:
        raise credentials_exception


def get_current_user_and_session(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(database.get_db),
) -> Tuple[models.User, models.UserSession]:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    token_data = verify_access_token(token, credentials_exception)
    session = (
        db.query(models.UserSession)
        .filter(models.UserSession.token_id == token_data.token_id)
        .first()
    )
    if not session or session.revoked_at is not None:
        raise credentials_exception
    now = datetime.now(timezone.utc)
    exp = session.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < now:
        raise credentials_exception

    user = db.query(models.User).filter(models.User.id == int(token_data.id)).first()
    if user is None or not user.is_active:
        raise credentials_exception
    return user, session


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(database.get_db),
) -> models.User:
    pair = get_current_user_and_session(token=token, db=db)
    return pair[0]


def get_optional_current_user(
    token: Optional[str] = Depends(oauth2_scheme_optional),
    db: Session = Depends(database.get_db),
) -> Optional[models.User]:
    """Returns authenticated User when a valid active Bearer session is sent, otherwise None."""
    if not token:
        return None
    try:
        user, _ = get_current_user_and_session(token=token, db=db)
        return user
    except HTTPException:
        return None


def require_vendor(
    current_user: models.User = Depends(get_current_user),
) -> models.User:
    if current_user.role != "VENDOR":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vendor portal access required",
        )
    return current_user


def require_govt_officer(
    current_user: models.User = Depends(get_current_user),
) -> models.User:
    if current_user.role != "GOVT_OFFICER":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Government officer portal access required",
        )
    return current_user
