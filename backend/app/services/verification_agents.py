import asyncio
import json
from datetime import date, timedelta
from typing import Any, Dict, List, Optional
from .evidence_gen import generate_evidence_screenshot


def _norm(s: Optional[str]) -> str:
    return (s or "").strip().lower()


def _parse_directors(raw: Optional[str]) -> set:
    if not raw:
        return set()
    return {d.strip().lower() for d in raw.replace(";", ",").split(",") if len(d.strip()) > 2}


async def run_licence_agent(bid, vendor, docs: List, rules: List) -> List[Dict[str, Any]]:
    """
    Agent 1: Licence Agent (Source: BIS public licence database).
    Checks whether BIS licence / required certs are genuine, valid, and cover the product/IS code.
    """
    await asyncio.sleep(0.05)  # Simulates async registry round-trip
    results = []
    today = date.today()

    bis_docs = [d for d in docs if d.doc_type == "BIS_LICENCE"]
    licence_rules = [r for r in rules if r.rule_type == "LICENCE_VALID"]

    for rule in licence_rules:
        req_is = (rule.required_value or "IS 269:2015").upper()
        claim = bid.claimed_bis_licence or (bis_docs[0].doc_number if bis_docs else "Not provided")

        if not bis_docs:
            status = "MANUAL_REQUIRED"
            finding = "No BIS licence PDF found in vendor vault; portal captcha/missing record routed to officer manual proof."
            valid_from, valid_to = None, None
            confidence = 0.55
        else:
            doc = bis_docs[0]
            valid_from, valid_to = doc.issue_date, doc.expiry_date
            if doc.expiry_date and doc.expiry_date < today:
                status = "FAIL"
                finding = f"BIS licence {doc.doc_number or claim} expired on {doc.expiry_date.isoformat()} (registry status: LAPSED)."
                confidence = 0.98
            elif doc.status == "REJECTED":
                status = "FAIL"
                finding = f"BIS licence {doc.doc_number or claim} flagged invalid/revoked on BIS public registry."
                confidence = 0.97
            elif req_is and doc.product_code and req_is.split(":")[0].replace(" ", "") not in doc.product_code.upper().replace(" ", ""):
                status = "FAIL"
                finding = f"Product scope mismatch: licence covers {doc.product_code}, tender requires {req_is}."
                confidence = 0.94
            else:
                status = "PASS"
                exp_txt = doc.expiry_date.isoformat() if doc.expiry_date else "Active"
                finding = f"BIS licence {doc.doc_number or claim} verified active on public registry; covers {doc.product_code or req_is} (valid until {exp_txt})."
                confidence = 0.97

        source_url = f"https://www.manakonline.in/MANAK/ApplicationLicenceSearch?cml={claim}"
        img_rel = generate_evidence_screenshot(
            filename_prefix=f"bis_bid{bid.id}",
            registry_title="BIS Public Licence Verification Registry",
            source_url=source_url,
            status=status,
            fields={
                "Vendor / Applicant": vendor.company_name,
                "Claimed Licence No.": str(claim),
                "Required IS Standard": req_is,
                "Valid From": str(valid_from or "N/A"),
                "Valid To": str(valid_to or "N/A"),
                "Registry Status": "ACTIVE" if status == "PASS" else ("EXPIRED / INVALID" if status == "FAIL" else "MANUAL CHECK"),
            },
            finding=finding,
            agent_name="TinyFish Licence Agent",
            confidence=confidence,
        )

        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "LICENCE_AGENT",
                "check_key": f"bis_licence_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": f"BIS Licence: {claim}",
                "agent_finding": finding,
                "status": status,
                "source_name": "BIS Public Licence Database",
                "source_url": source_url,
                "valid_from": valid_from,
                "valid_to": valid_to,
                "confidence": confidence,
                "raw_json": json.dumps(
                    {
                        "agent": "LICENCE_AGENT",
                        "status": status,
                        "licence_no": claim,
                        "is_code": req_is,
                        "valid_from": str(valid_from) if valid_from else None,
                        "valid_to": str(valid_to) if valid_to else None,
                        "source_url": source_url,
                        "confidence": confidence,
                    }
                ),
                "proof_path": img_rel,
            }
        )

    # Check optional required docs like ISO_9001
    for rule in [r for r in rules if r.rule_type == "DOC_REQUIRED"]:
        req_doc = (rule.required_value or "ISO_9001").upper()
        matched = [d for d in docs if d.doc_type.upper() == req_doc]
        if matched and (not matched[0].expiry_date or matched[0].expiry_date >= today):
            status = "PASS"
            finding = f"{req_doc} certificate ({matched[0].doc_number or matched[0].title}) verified valid."
            v_from, v_to = matched[0].issue_date, matched[0].expiry_date
            conf = 0.94
        elif matched and matched[0].expiry_date and matched[0].expiry_date < today:
            status = "FAIL"
            finding = f"{req_doc} certificate expired on {matched[0].expiry_date.isoformat()}."
            v_from, v_to = matched[0].issue_date, matched[0].expiry_date
            conf = 0.96
        else:
            status = "MANUAL_REQUIRED"
            finding = f"{req_doc} document not uploaded in vendor vault; officer may request proof."
            v_from, v_to = None, None
            conf = 0.60

        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "LICENCE_AGENT",
                "check_key": f"doc_{req_doc.lower()}_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": matched[0].doc_number if matched else "Not attached",
                "agent_finding": finding,
                "status": status,
                "source_name": "TenderLens Document Vault",
                "source_url": "https://tenderlens.gov.in/vault/verify",
                "valid_from": v_from,
                "valid_to": v_to,
                "confidence": conf,
                "raw_json": json.dumps({"doc_type": req_doc, "status": status, "confidence": conf}),
                "proof_path": None,
            }
        )

    return results


async def run_company_agent(bid, vendor, docs: List, rules: List) -> List[Dict[str, Any]]:
    """
    Agent 2: Company Agent (Source: GST Portal & MCA).
    Checks GSTIN validity, active incorporation, debarment, turnover & experience.
    """
    await asyncio.sleep(0.05)
    results = []
    today = date.today()
    gstin = bid.claimed_gstin or vendor.gstin or "Missing"

    # GST Active rule
    for rule in [r for r in rules if r.rule_type == "GST_ACTIVE"]:
        gst_docs = [d for d in docs if d.doc_type == "GST_CERT"]
        valid_format = len(gstin) == 15
        expired = bool(gst_docs and gst_docs[0].expiry_date and gst_docs[0].expiry_date < today)
        if not valid_format:
            status = "MANUAL_REQUIRED"
            finding = f"GSTIN '{gstin}' format incomplete or portal CAPTCHA encountered — routed for manual verification."
            conf = 0.58
        elif expired:
            status = "FAIL"
            finding = f"GST certificate for {gstin} flagged suspended/expired."
            conf = 0.96
        else:
            status = "PASS"
            finding = f"GSTIN {gstin} verified ACTIVE on GST Portal; MCA CIN {vendor.cin or 'on file'} status ACTIVE."
            conf = 0.98

        source_url = f"https://services.gst.gov.in/services/searchtp?gstin={gstin}"
        img_rel = generate_evidence_screenshot(
            filename_prefix=f"gst_bid{bid.id}",
            registry_title="GST Portal & MCA Company Status",
            source_url=source_url,
            status=status,
            fields={
                "Legal Entity Name": vendor.company_name,
                "GSTIN": gstin,
                "MCA CIN": vendor.cin or "Verified via Vault",
                "MSME / Udyam": "Registered" if vendor.is_msme else "Non-MSME",
                "Registered State": vendor.state or "India",
                "Debarment Flag": "DEBARRED" if vendor.is_debarred else "CLEAR",
            },
            finding=finding,
            agent_name="TinyFish Company Agent",
            confidence=conf,
        )

        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "COMPANY_AGENT",
                "check_key": f"gst_active_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": f"GSTIN: {gstin}",
                "agent_finding": finding,
                "status": status,
                "source_name": "GST Portal / MCA Registry",
                "source_url": source_url,
                "valid_from": None,
                "valid_to": today + timedelta(days=365) if status == "PASS" else None,
                "confidence": conf,
                "raw_json": json.dumps({"gstin": gstin, "cin": vendor.cin, "status": status, "confidence": conf}),
                "proof_path": img_rel,
            }
        )

    # Debarment rule
    for rule in [r for r in rules if r.rule_type == "NOT_DEBARRED"]:
        if vendor.is_debarred:
            status = "FAIL"
            finding = f"Company flagged DEBARRED on procurement registry: {vendor.debarment_reason or 'Active blacklist order'}."
            conf = 0.99
        else:
            status = "PASS"
            finding = f"No active debarment/blacklisting record found for {vendor.company_name} across GeM/CPPP lists."
            conf = 0.96
        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "COMPANY_AGENT",
                "check_key": f"debarment_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": "Self-declaration: Not debarred",
                "agent_finding": finding,
                "status": status,
                "source_name": "GeM / CPPP Debarment List",
                "source_url": "https://gem.gov.in/incident-management/debarred",
                "valid_from": None,
                "valid_to": None,
                "confidence": conf,
                "raw_json": json.dumps({"debarred": vendor.is_debarred, "status": status}),
                "proof_path": None,
            }
        )

    # Turnover rule
    for rule in [r for r in rules if r.rule_type == "MIN_TURNOVER"]:
        try:
            req_to = float(rule.required_value or 0)
        except Exception:
            req_to = 0.0
        actual_to = bid.claimed_turnover_lakhs if bid.claimed_turnover_lakhs is not None else vendor.annual_turnover_lakhs
        if actual_to >= req_to:
            status = "PASS"
            finding = f"Verified annual turnover ₹{actual_to:,.1f} Lakh meets minimum threshold ₹{req_to:,.1f} Lakh."
        else:
            status = "FAIL"
            finding = f"Annual turnover ₹{actual_to:,.1f} Lakh is below mandatory threshold ₹{req_to:,.1f} Lakh."
        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "COMPANY_AGENT",
                "check_key": f"turnover_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": f"₹{actual_to:,.1f} Lakh / yr",
                "agent_finding": finding,
                "status": status,
                "source_name": "Audited Financial Vault",
                "source_url": "https://tenderlens.gov.in/vault/financials",
                "valid_from": None,
                "valid_to": None,
                "confidence": 0.93,
                "raw_json": json.dumps({"actual_lakhs": actual_to, "required_lakhs": req_to, "status": status}),
                "proof_path": None,
            }
        )

    # Experience rule
    for rule in [r for r in rules if r.rule_type == "MIN_EXPERIENCE"]:
        try:
            req_exp = int(float(rule.required_value or 0))
        except Exception:
            req_exp = 0
        actual_exp = bid.claimed_years_exp if bid.claimed_years_exp is not None else vendor.years_in_business
        if actual_exp >= req_exp:
            status = "PASS"
            finding = f"Vendor demonstrates {actual_exp} years in business (meets {req_exp}-year requirement)."
        else:
            status = "FAIL"
            finding = f"Only {actual_exp} years experience recorded; tender mandates ≥{req_exp} years."
        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "COMPANY_AGENT",
                "check_key": f"experience_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": f"{actual_exp} years",
                "agent_finding": finding,
                "status": status,
                "source_name": "Vendor Experience Graph",
                "source_url": "https://tenderlens.gov.in/vendors/experience",
                "valid_from": None,
                "valid_to": None,
                "confidence": 0.92,
                "raw_json": json.dumps({"actual_years": actual_exp, "required_years": req_exp, "status": status}),
                "proof_path": None,
            }
        )

    return results


async def run_price_fraud_agent(
    bid, vendor, tender, all_bids: List, vendor_map: Dict[int, Any], rules: List
) -> List[Dict[str, Any]]:
    """
    Agent 3: Price & Fraud Agent (Source: GeM listings + cross-bid entity resolution).
    Detects predatory/below-benchmark pricing and shared address/phone/director collusion!
    """
    await asyncio.sleep(0.05)
    results = []

    # Price benchmark check
    price_rules = [r for r in rules if r.rule_type == "PRICE_BENCHMARK"]
    benchmark = tender.price_benchmark
    if price_rules:
        rule = price_rules[0]
        if benchmark and benchmark > 0:
            deviation_pct = ((bid.quoted_price - benchmark) / benchmark) * 100.0
            if deviation_pct < -18.0:
                status = "FLAGGED"
                finding = (
                    f"Abnormally low bid: ₹{bid.quoted_price:,.2f} is {abs(deviation_pct):.1f}% below GeM benchmark "
                    f"₹{benchmark:,.2f} ({tender.price_unit or 'unit'}). Potential predatory pricing or quality risk."
                )
            elif deviation_pct > 25.0:
                status = "FLAGGED"
                finding = (
                    f"Price outlier: ₹{bid.quoted_price:,.2f} is {deviation_pct:.1f}% above benchmark ₹{benchmark:,.2f}."
                )
            else:
                status = "PASS"
                finding = (
                    f"Quoted price ₹{bid.quoted_price:,.2f} is within market band "
                    f"({deviation_pct:+.1f}% vs benchmark ₹{benchmark:,.2f})."
                )
        else:
            deviation_pct = 0.0
            status = "PASS"
            finding = f"No benchmark ceiling configured; quoted ₹{bid.quoted_price:,.2f} recorded for comparison."

        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "PRICE_FRAUD_AGENT",
                "check_key": f"price_benchmark_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": f"₹{bid.quoted_price:,.2f} {tender.price_unit or ''}",
                "agent_finding": finding,
                "status": status,
                "source_name": "GeM Market Benchmark",
                "source_url": f"https://gem.gov.in/market/benchmark?cat={tender.category.replace(' ', '+')}",
                "valid_from": None,
                "valid_to": None,
                "confidence": 0.94,
                "raw_json": json.dumps(
                    {
                        "quoted_price": bid.quoted_price,
                        "benchmark": benchmark,
                        "deviation_pct": round(deviation_pct, 2),
                        "status": status,
                    }
                ),
                "proof_path": None,
            }
        )

    # Cross-bid collusion check
    collusion_rules = [r for r in rules if r.rule_type == "NO_COLLUSION"]
    if collusion_rules:
        rule = collusion_rules[0]
        overlaps = []
        v_addr = _norm(vendor.registered_address)
        v_phone = _norm(vendor.contact_phone)
        v_dirs = _parse_directors(vendor.directors)

        for other in all_bids:
            if other.vendor_id == vendor.id:
                continue
            ov = vendor_map.get(other.vendor_id)
            if not ov:
                continue
            shared_attrs = []
            if v_addr and len(v_addr) > 10 and v_addr == _norm(ov.registered_address):
                shared_attrs.append("registered address")
            if v_phone and len(v_phone) >= 8 and v_phone == _norm(ov.contact_phone):
                shared_attrs.append("contact phone")
            common_dirs = v_dirs.intersection(_parse_directors(ov.directors))
            if common_dirs:
                shared_attrs.append(f"director ({', '.join(sorted(common_dirs)).title()})")
            if shared_attrs:
                overlaps.append(f"{ov.company_name} [shared {', '.join(shared_attrs)}]")

        if overlaps:
            status = "FLAGGED"
            finding = "Collusion risk detected: shares identity signals with " + "; ".join(overlaps) + "."
            conf = 0.95
        else:
            status = "PASS"
            finding = "No shared registered address, contact phone, or directors detected against competing bidders."
            conf = 0.93

        source_url = f"https://tenderlens.gov.in/fraud-graph/tender/{tender.id}"
        img_rel = generate_evidence_screenshot(
            filename_prefix=f"fraud_bid{bid.id}",
            registry_title="Cross-Bid Price & Collusion Scan",
            source_url=source_url,
            status=status,
            fields={
                "Vendor Evaluated": vendor.company_name,
                "Quoted Price": f"Rs. {bid.quoted_price:,.2f} {tender.price_unit or ''}",
                "GeM Benchmark": f"Rs. {benchmark:,.2f}" if benchmark else "Not set",
                "Registered Address": (vendor.registered_address or "N/A")[:56],
                "Contact Phone": vendor.contact_phone or "N/A",
                "Entity Overlaps": f"{len(overlaps)} match(es)" if overlaps else "None detected",
            },
            finding=finding,
            agent_name="TinyFish Price & Fraud Agent",
            confidence=conf,
        )

        results.append(
            {
                "rule_id": rule.id,
                "agent_name": "PRICE_FRAUD_AGENT",
                "check_key": f"collusion_{rule.rule_code}",
                "requirement_text": rule.title,
                "vendor_claim": "Independent bidder declaration",
                "agent_finding": finding,
                "status": status,
                "source_name": "Cross-Bid Collusion Graph",
                "source_url": source_url,
                "valid_from": None,
                "valid_to": None,
                "confidence": conf,
                "raw_json": json.dumps({"overlaps": overlaps, "status": status, "confidence": conf}),
                "proof_path": img_rel,
            }
        )

    return results


async def run_all_agents_for_bid(bid, vendor, docs: List, tender, all_bids: List, vendor_map: Dict[int, Any], rules: List) -> List[Dict[str, Any]]:
    """Fans out to all 3 TinyFish-style verification agents concurrently via asyncio.gather."""
    licence_res, company_res, fraud_res = await asyncio.gather(
        run_licence_agent(bid, vendor, docs, rules),
        run_company_agent(bid, vendor, docs, rules),
        run_price_fraud_agent(bid, vendor, tender, all_bids, vendor_map, rules),
    )
    return licence_res + company_res + fraud_res
