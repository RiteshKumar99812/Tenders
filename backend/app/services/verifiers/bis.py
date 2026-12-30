from typing import Any, Dict
from ...config import settings
from .base import VerifierResult, is_blocked_response, run_tinyfish_agent

BIS_REGISTRY_URL = "https://www.manakonline.in/MANAK/ApplicationLicenceSearch"


async def verify_bis_licence(
    licence_no: str,
    required_is_code: str,
    requirement_text: str,
    rule_code: str,
    mode: str,
) -> VerifierResult:
    claim = f"BIS Licence: {licence_no or 'Not provided'}"
    if not licence_no:
        return VerifierResult(
            agent_name="BIS_VERIFIER",
            check_key=f"bis_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="No BIS licence number provided; officer must verify manually.",
            source_name="BIS Public Licence Registry",
            source_url=BIS_REGISTRY_URL,
            raw_json={"reason": "missing_licence_no"},
        )

    if mode == "demo":
        return VerifierResult(
            agent_name="BIS_VERIFIER",
            check_key=f"bis_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="SIMULATED (demo mode): live BIS check skipped. Real PASS requires live TinyFish verification or officer confirmation.",
            source_name="BIS Public Licence Registry (SIMULATED)",
            source_url=BIS_REGISTRY_URL,
            raw_json={"simulated": True, "licence_no": licence_no, "required_is_code": required_is_code},
            is_simulated=True,
        )

    try:
        raw: Dict[str, Any] = await run_tinyfish_agent(
            url=BIS_REGISTRY_URL,
            goal=(
                f"Look up BIS licence number '{licence_no}' and verify whether it is active/valid "
                f"and covers IS standard '{required_is_code}'. Return licence_status, valid_to, is_code."
            ),
            output_schema={
                "type": "object",
                "properties": {
                    "licence_status": {"type": "string"},
                    "valid_to": {"type": "string"},
                    "is_code": {"type": "string"},
                    "blocked_reason": {"type": "string"},
                },
            },
        )
        blocked = is_blocked_response(raw)
        if blocked:
            return VerifierResult(
                agent_name="BIS_VERIFIER",
                check_key=f"bis_{rule_code}",
                requirement_text=requirement_text,
                vendor_claim=claim,
                status="MANUAL_REQUIRED",
                finding=blocked,
                source_name="BIS Public Licence Registry",
                source_url=BIS_REGISTRY_URL,
                raw_json=raw,
            )
        result_obj = raw.get("result") or raw
        lic_status = str(result_obj.get("licence_status") or "").upper()
        if lic_status in ("ACTIVE", "OPERATIVE", "VALID"):
            st = "PASS"
            finding = f"Verified {licence_no} active on BIS registry (status={lic_status}, covers={result_obj.get('is_code')})."
        elif lic_status in ("EXPIRED", "CANCELLED", "LAPSED", "SUSPENDED"):
            st = "FAIL"
            finding = f"BIS registry reports {licence_no} is {lic_status}."
        else:
            st = "MANUAL_REQUIRED"
            finding = "BIS registry response ambiguous; officer must inspect raw result and verify manually."

        return VerifierResult(
            agent_name="BIS_VERIFIER",
            check_key=f"bis_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status=st,
            finding=finding,
            source_name="BIS Public Licence Registry",
            source_url=BIS_REGISTRY_URL,
            raw_json=raw,
            evidence_url=(raw.get("screenshots") or [None])[0] if isinstance(raw.get("screenshots"), list) else None,
        )
    except Exception as exc:
        return VerifierResult(
            agent_name="BIS_VERIFIER",
            check_key=f"bis_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding=f"Live BIS check unavailable ({exc}) — routed to MANUAL_REQUIRED.",
            source_name="BIS Public Licence Registry",
            source_url=BIS_REGISTRY_URL,
            raw_json={"error": str(exc)},
        )
