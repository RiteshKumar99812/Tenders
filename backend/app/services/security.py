import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from typing import Optional, Tuple
import httpx
from fastapi import HTTPException, status
from jose import JWTError, jwt
from ..config import settings


def generate_otp_code(digits: int = 6) -> str:
    """Cryptographically secure numeric OTP using Python secrets."""
    upper = 10 ** digits
    return str(secrets.randbelow(upper)).zfill(digits)


def hash_secret_token(raw_value: str) -> str:
    """HMAC-SHA256 keyed by SECRET_KEY for storing OTPs & reset tokens safely."""
    return hmac.new(
        settings.secret_key.encode("utf-8"),
        raw_value.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_secret_token(raw_value: str, expected_hash: str) -> bool:
    return hmac.compare_digest(hash_secret_token(raw_value), expected_hash)


def compute_device_fingerprint(ip_address: Optional[str], user_agent: Optional[str]) -> str:
    raw = f"{(user_agent or 'unknown')[:200]}|{(ip_address or 'unknown').split('.')[0]}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def create_revoke_link_token(token_id: str, user_id: int) -> str:
    """Creates a short-lived signed token allowing one-click revocation from a new-device email."""
    payload = {"purpose": "revoke_session", "jti": token_id, "uid": user_id, "exp": int(time.time()) + 86400}
    return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)


def verify_revoke_link_token(token: str) -> Optional[Tuple[str, int]]:
    try:
        decoded = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        if decoded.get("purpose") != "revoke_session":
            return None
        return str(decoded["jti"]), int(decoded["uid"])
    except (JWTError, KeyError, ValueError):
        return None


async def verify_recaptcha_if_configured(token: Optional[str], remote_ip: Optional[str] = None) -> bool:
    """
    Verifies Google reCAPTCHA token only when RECAPTCHA_SECRET_KEY is configured.
    Returns True if key is not configured or verification succeeded.
    """
    if not settings.recaptcha_secret_key:
        return True
    if not token:
        return False
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://www.google.com/recaptcha/api/siteverify",
                data={
                    "secret": settings.recaptcha_secret_key,
                    "response": token,
                    "remoteip": remote_ip or "",
                },
            )
            data = resp.json()
            return bool(data.get("success"))
    except Exception:
        return False


class SlidingWindowRateLimiter:
    """Thread-safe sliding window rate limiter keyed by (bucket, client_key)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, bucket: str, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        full_key = f"{bucket}:{key}"
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[full_key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait before trying again.",
                )
            q.append(now)

    def reset_all(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()
