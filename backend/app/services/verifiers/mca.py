from typing import Any, Dict
from .base import VerifierResult, is_blocked_response, run_tinyfish_agent

MCA_URL = "https://www.mca.gov.in/content/mca/global/en/mca/fo-llp-services/findCinFinalZa.html"


async def verify_mca_company(
    cin: str,
    company_name: str,
    requirement_text: str,
    rule_code: str,
    mode: str,
) -> VerifierResult:
    claim = f"CIN: {cin or 'Not provided'} ({company_name})"
    if not cin:
        return VerifierResult(
            agent_name="MCA_VERIFIER",
            check_key=f"mca_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="No MCA CIN provided — officer must verify company status manually.",
            source_name="MCA Registry",
            source_url=MCA_URL,
            raw_json={"reason": "missing_cin"},
        )

    if mode == "demo":
        return VerifierResult(
            agent_name="MCA_VERIFIER",
            check_key=f"mca_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding="SIMULATED (demo mode): MCA registry lookup skipped.",
            source_name="MCA Registry (SIMULATED)",
            source_url=MCA_URL,
            raw_json={"simulated": True, "cin": cin},
            is_simulated=True,
        )

    try:
        raw: Dict[str, Any] = await run_tinyfish_agent(
            url=MCA_URL,
            goal=f"Look up company CIN '{cin}' ({company_name}) and return company_status.",
            output_schema={
                "type": "object",
                "properties": {
                    "company_status": {"type": "string"},
                    "blocked_reason": {"type": "string"},
                },
            },
        )
        blocked = is_blocked_response(raw)
        if blocked:
            return VerifierResult(
                agent_name="MCA_VERIFIER",
                check_key=f"mca_{rule_code}",
                requirement_text=requirement_text,
                vendor_claim=claim,
                status="MANUAL_REQUIRED",
                finding=blocked,
                source_name="MCA Registry",
                source_url=MCA_URL,
                raw_json=raw,
            )
        obj = raw.get("result") or raw
        st_raw = str(obj.get("company_status") or "").upper()
        if st_raw == "ACTIVE":
            st, finding = "PASS", f"MCA confirms {cin} is ACTIVE."
        elif "STRIKE" in st_raw or "DISSOLVED" in st_raw or "LIQUIDATION" in st_raw:
            st, finding = "FAIL", f"MCA reports {cin} status: {st_raw}."
        else:
            st, finding = "MANUAL_REQUIRED", "MCA status unclear — routed to manual review."
        return VerifierResult(
            agent_name="MCA_VERIFIER",
            check_key=f"mca_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status=st,
            finding=finding,
            source_name="MCA Registry",
            source_url=MCA_URL,
            raw_json=raw,
            evidence_url=(raw.get("screenshots") or [None])[0] if isinstance(raw.get("screenshots"), list) else None,
        )
    except Exception as exc:
        return VerifierResult(
            agent_name="MCA_VERIFIER",
            check_key=f"mca_{rule_code}",
            requirement_text=requirement_text,
            vendor_claim=claim,
            status="MANUAL_REQUIRED",
            finding=f"Live MCA check unavailable ({exc}) — routed to MANUAL_REQUIRED.",
            source_name="MCA Registry",
            source_url=MCA_URL,
            raw_json={"error": str(exc)},
        )
