from typing import Any, Dict
from .base import VerifierResult, is_blocked_response, run_tinyfish_agent

GST_SEARCH_URL = "https://services.gst.gov.in/services/searchtp"


async def verify_gstin(
    gstin: str,
    requirement_text: str,
    rule_code: str,
    mode: str,
) -> VerifierResult:
    claim = f"GSTIN: {gstin or 'Not provided'}"
    if not gstin or len(gstin.strip()) != 15:
        return VerifierResult(
            agent_name="GST_VERIFIER",
            check_key=f"gst_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="GSTIN missing or invalid length (expected 15 characters) — manual review required.",
            source_name="GST Portal",
            source_url=GST_SEARCH_URL,
            raw_json={"reason": "invalid_or_missing_gstin"},
        )

    if mode == "demo":
        return VerifierResult(
            agent_name="GST_VERIFIER",
            check_key=f"gst_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="SIMULATED (demo mode): GST portal check skipped. Never fakes PASS without live source or officer confirmation.",
            source_name="GST Portal (SIMULATED)",
            source_url=GST_SEARCH_URL,
            raw_json={"simulated": True, "gstin": gstin},
            is_simulated=True,
        )

    try:
        raw: Dict[str, Any] = await run_tinyfish_agent(
            url=GST_SEARCH_URL,
            goal=f"Search taxpayer GSTIN '{gstin}' and return legal_name, gst_status (Active/Cancelled/Suspended).",
            output_schema={
                "type": "object",
                "properties": {
                    "legal_name": {"type": "string"},
                    "gst_status": {"type": "string"},
                    "blocked_reason": {"type": "string"},
                },
            },
        )
        blocked = is_blocked_response(raw)
        if blocked:
            return VerifierResult(
                agent_name="GST_VERIFIER",
                check_key=f"gst_{rule_code}",
                requirement_text=requirement_text,
                vendor_claim=claim,
                status="MANUAL_REQUIRED",
                finding=blocked,
                source_name="GST Portal",
                source_url=GST_SEARCH_URL,
                raw_json=raw,
            )
        result_obj = raw.get("result") or raw
        gst_st = str(result_obj.get("gst_status") or "").upper()
        if gst_st == "ACTIVE":
            st = "PASS"
            finding = f"GSTIN {gstin} verified ACTIVE on GST Portal ({result_obj.get('legal_name') or ''})."
        elif gst_st in ("CANCELLED", "SUSPENDED", "INACTIVE"):
            st = "FAIL"
            finding = f"GSTIN {gstin} is {gst_st} on GST Portal."
        else:
            st = "MANUAL_REQUIRED"
            finding = "GST Portal returned an unclear status — officer must confirm manually."
        return VerifierResult(
            agent_name="GST_VERIFIER",
            check_key=f"gst_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status=st,
            finding=finding,
            source_name="GST Portal",
            source_url=GST_SEARCH_URL,
            raw_json=raw,
            evidence_url=(raw.get("screenshots") or [None])[0] if isinstance(raw.get("screenshots"), list) else None,
        )
    except Exception as exc:
        return VerifierResult(
            agent_name="GST_VERIFIER",
            check_key=f"gst_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding=f"Live GST verification unavailable ({exc}) — routed to MANUAL_REQUIRED.",
            source_name="GST Portal",
            source_url=GST_SEARCH_URL,
            raw_json={"error": str(exc)},
        )
