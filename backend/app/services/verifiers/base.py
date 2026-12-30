import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import httpx
from sqlalchemy.orm import Session
from ...config import settings
from ... import models

logger = logging.getLogger("tenderlens.tinyfish")


@dataclass
class VerifierResult:
    agent_name: str
    check_key: str
    requirement_text: str
    vendor_claim: str
    status: str  # PASS | FAIL | FLAGGED | MANUAL_REQUIRED
    finding: str
    source_name: str
    source_url: str
    raw_json: Dict[str, Any] = field(default_factory=dict)
    confidence: Optional[float] = None
    is_simulated: bool = False
    cached_hit: bool = False
    evidence_url: Optional[str] = None
    valid_from: Any = None
    valid_to: Any = None


def check_cache(db: Session, cache_key: str) -> Optional[models.VerificationCache]:
    now = datetime.now(timezone.utc)
    row = (
        db.query(models.VerificationCache)
        .filter(models.VerificationCache.cache_key == cache_key)
        .first()
    )
    if not row:
        return None
    exp = row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < now:
        db.delete(row)
        db.flush()
        return None
    return row


def store_cache(db: Session, cache_key: str, res: VerifierResult) -> None:
    if res.status == "MANUAL_REQUIRED":
        return  # Do not cache transient manual/captcha errors
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.verification_cache_ttl_hours)
    existing = (
        db.query(models.VerificationCache)
        .filter(models.VerificationCache.cache_key == cache_key)
        .first()
    )
    payload = json.dumps(res.raw_json)
    if existing:
        existing.status = res.status
        existing.finding = res.finding
        existing.raw_json = payload
        existing.is_simulated = res.is_simulated
        existing.source_url = res.source_url
        existing.expires_at = expires_at
    else:
        db.add(
            models.VerificationCache(
                cache_key=cache_key,
                agent_name=res.agent_name,
                source_url=res.source_url,
                status=res.status,
                finding=res.finding,
                raw_json=payload,
                is_simulated=res.is_simulated,
                expires_at=expires_at,
            )
        )


async def run_tinyfish_agent(
    url: str,
    goal: str,
    output_schema: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Calls current TinyFish REST API (`POST https://agent.tinyfish.ai/v1/automation/run`)
    with `X-API-Key` header and `browser_profile="lite"`.
    NEVER attempts captcha bypass. Returns structured outcome or raises.
    """
    if not settings.tinyfish_api_key:
        raise RuntimeError("TINYFISH_API_KEY not configured")

    headers = {
        "Content-Type": "application/json",
        "X-API-Key": settings.tinyfish_api_key,
    }
    payload: Dict[str, Any] = {
        "url": url,
        "goal": (
            f"{goal} "
            "If you encounter a CAPTCHA, OTP prompt, or login wall, STOP immediately and "
            "return blocked_reason='CAPTCHA_OR_LOGIN_WALL'."
        ),
        "browser_profile": "lite",
        "agent_config": {
            "mode": "strict",
            "max_steps": 20,
            "max_duration_seconds": 90,
        },
        "capture_config": {
            "screenshots": True,
            "snapshots": True,
        },
    }
    if output_schema:
        payload["output_schema"] = output_schema

    async with httpx.AsyncClient(timeout=100.0) as client:
        resp = await client.post(settings.tinyfish_api_url, headers=headers, json=payload)
        resp.raise_for_status()
        return resp.json()


def is_blocked_response(data: Dict[str, Any]) -> Optional[str]:
    blob = json.dumps(data).lower()
    if any(k in blob for k in ("captcha", "recaptcha", "turnstile", "login_wall", "login wall", "otp")):
        return "Portal presented a CAPTCHA or login wall — routed to MANUAL_REQUIRED."
    status = str(data.get("status") or "").lower()
    if status in ("failed", "error", "timeout", "cancelled"):
        return f"TinyFish run status={status} — routed to MANUAL_REQUIRED."
    return None
