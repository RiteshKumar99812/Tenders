from typing import Any, Dict
from .base import VerifierResult, is_blocked_response, run_tinyfish_agent

DEBARMENT_URL = "https://gem.gov.in/incident-management/debarred"


async def verify_debarment(
    company_name: str,
    gstin: str,
    requirement_text: str,
    rule_code: str,
    mode: str,
) -> VerifierResult:
    claim = f"Non-debarment self-declaration ({company_name})"
    if mode == "demo":
        return VerifierResult(
            agent_name="DEBARMENT_VERIFIER",
            check_key=f"debarment_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="SIMULATED (demo mode): GeM/CPPP debarment check skipped.",
            source_name="GeM Debarment List (SIMULATED)",
            source_url=DEBARMENT_URL,
            raw_json={"simulated": True, "company_name": company_name},
            is_simulated=True,
        )

    try:
        raw: Dict[str, Any] = await run_tinyfish_agent(
            url=DEBARMENT_URL,
            goal=f"Check whether '{company_name}' (GSTIN: {gstin or 'N/A'}) appears on the active debarred/suspended list.",
            output_schema={
                "type": "object",
                "properties": {
                    "is_debarred": {"type": "boolean"},
                    "matched_entry": {"type": "string"},
                    "blocked_reason": {"type": "string"},
                },
            },
        )
        blocked = is_blocked_response(raw)
        if blocked:
            return VerifierResult(
                agent_name="DEBARMENT_VERIFIER",
                check_key=f"debarment_{rule_code}",
                requirement_text=requirement_text,
                vendor_claim=claim,
                status="MANUAL_REQUIRED",
                finding=blocked,
                source_name="GeM Debarment List",
                source_url=DEBARMENT_URL,
                raw_json=raw,
            )
        obj = raw.get("result") or raw
        if obj.get("is_debarred") is True:
            st, finding = "FAIL", f"Debarment match found: {obj.get('matched_entry') or company_name}."
        elif obj.get("is_debarred") is False:
            st, finding = "PASS", f"No active debarment match found for {company_name}."
        else:
            st, finding = "MANUAL_REQUIRED", "Debarment response ambiguous — manual officer review required."
        return VerifierResult(
            agent_name="DEBARMENT_VERIFIER",
            check_key=f"debarment_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status=st,
            finding=finding,
            source_name="GeM Debarment List",
            source_url=DEBARMENT_URL,
            raw_json=raw,
            evidence_url=(raw.get("screenshots") or [None])[0] if isinstance(raw.get("screenshots"), list) else None,
        )
    except Exception as exc:
        return VerifierResult(
            agent_name="DEBARMENT_VERIFIER",
            check_key=f"debarment_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding=f"Live debarment check unavailable ({exc}) — routed to MANUAL_REQUIRED.",
            source_name="GeM Debarment List",
            source_url=DEBARMENT_URL,
            raw_json={"error": str(exc)},
        )
