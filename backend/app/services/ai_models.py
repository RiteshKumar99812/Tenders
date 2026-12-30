import json
import re
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from ..config import settings


def get_available_providers() -> List[Dict[str, Any]]:
    """Reports which AI models are configured and ready."""
    has_gemini = bool(settings.gemini_api_key)
    has_openai = bool(settings.openai_api_key)
    return [
        {
            "id": "gemini",
            "name": "Gemini 2.5 Flash",
            "vendor": "Google",
            "available": has_gemini,
            "mode": "live" if has_gemini else "requires_key",
            "role": "NIT extraction, document parsing & explainable summaries",
        },
        {
            "id": "openai",
            "name": "GPT-4o Mini",
            "vendor": "OpenAI",
            "available": has_openai,
            "mode": "live" if has_openai else "requires_key",
            "role": "Structured checklist JSON & vendor improvement coaching",
        },
        {
            "id": "local",
            "name": "TenderLens Local NLP Engine",
            "vendor": "Built-in Deterministic",
            "available": True,
            "mode": "live",
            "role": "Offline regex/NLP rule extraction & deterministic summaries",
        },
    ]


def _resolve_provider(requested: str) -> str:
    req = (requested or "auto").lower()
    if req == "gemini" and settings.gemini_api_key:
        return "gemini"
    if req == "openai" and settings.openai_api_key:
        return "openai"
    if req == "local":
        return "local"
    if req == "auto":
        if settings.gemini_api_key:
            return "gemini"
        if settings.openai_api_key:
            return "openai"
    return "local"


def _call_llm_json(prompt: str, provider: str) -> Optional[Dict[str, Any]]:
    try:
        if provider == "gemini" and settings.gemini_api_key:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            text = (resp.text or "").strip()
            match = re.search(r"\{.*\}", text, re.DOTALL)
            if match:
                return json.loads(match.group(0))
        if provider == "openai" and settings.openai_api_key:
            from openai import OpenAI

            client = OpenAI(api_key=settings.openai_api_key)
            resp = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            content = resp.choices[0].message.content or "{}"
            return json.loads(content)
    except Exception:
        return None
    return None


def _local_extract_rules(nit_text: str, category: str, eval_method: str) -> List[Dict[str, Any]]:
    text_l = (nit_text or "").lower()
    rules: List[Dict[str, Any]] = []

    # 1. BIS / IS licence detection
    is_match = re.search(r"\b(IS\s*[-:]?\s*\d{3,5}(?::\d{4})?)", nit_text or "", re.IGNORECASE)
    if is_match or "bis" in text_l or "cement" in text_l or "steel" in text_l or "pipe" in text_l:
        code = is_match.group(1).upper().replace("  ", " ") if is_match else "IS 269:2015"
        rules.append(
            {
                "rule_code": "R1",
                "rule_type": "LICENCE_VALID",
                "title": f"Valid BIS Licence covering {code}",
                "description": f"Bidder must hold an active, non-expired BIS licence covering product standard {code} verified against BIS public registry.",
                "required_value": code,
                "is_mandatory": True,
                "weight": 25.0,
                "source_clause": "Clause 3.1 (Technical Standards)",
            }
        )

    # 2. GSTIN active check (always mandatory)
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "GST_ACTIVE",
            "title": "Active GSTIN & MCA Company Status",
            "description": "Company must have an active GST registration and active MCA incorporation status at the time of bid opening.",
            "required_value": "ACTIVE",
            "is_mandatory": True,
            "weight": 15.0,
            "source_clause": "Clause 2.2 (Statutory Eligibility)",
        }
    )

    # 3. Not debarred
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "NOT_DEBARRED",
            "title": "No Active Debarment / Blacklisting",
            "description": "Bidder must not be debarred or blacklisted on GeM, CPPP, or any State Procurement portal.",
            "required_value": "NOT_DEBARRED",
            "is_mandatory": True,
            "weight": 15.0,
            "source_clause": "Clause 2.4 (Integrity Declaration)",
        }
    )

    # 4. Minimum turnover
    to_match = re.search(r"turnover[^\d]{0,25}(\d+(?:\.\d+)?)\s*(lakh|lakhs|cr|crore)", text_l)
    turnover_lakhs = 50.0
    if to_match:
        val = float(to_match.group(1))
        unit = to_match.group(2)
        turnover_lakhs = val * 100 if "cr" in unit else val
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "MIN_TURNOVER",
            "title": f"Minimum Annual Turnover ≥ ₹{turnover_lakhs:.0f} Lakh",
            "description": "Average annual financial turnover during the last 3 audited financial years must meet or exceed the threshold.",
            "required_value": str(int(turnover_lakhs)),
            "is_mandatory": True,
            "weight": 15.0,
            "source_clause": "Clause 4.1 (Financial Capacity)",
        }
    )

    # 5. Experience requirement
    exp_match = re.search(r"(\d+)\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)", text_l)
    min_exp = int(exp_match.group(1)) if exp_match else 3
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "MIN_EXPERIENCE",
            "title": f"Minimum {min_exp} Years Relevant Experience",
            "description": f"At least {min_exp} years of supply/project execution experience in {category}.",
            "required_value": str(min_exp),
            "is_mandatory": True,
            "weight": 10.0,
            "source_clause": "Clause 4.3 (Past Performance)",
        }
    )

    # 6. ISO certificate if mentioned
    if "iso" in text_l or eval_method.upper() == "QCBS":
        rules.append(
            {
                "rule_code": f"R{len(rules)+1}",
                "rule_type": "DOC_REQUIRED",
                "title": "Valid ISO 9001 Quality Certification",
                "description": "Quality management system certificate (ISO 9001:2015 or equivalent) uploaded in document vault.",
                "required_value": "ISO_9001",
                "is_mandatory": False,
                "weight": 10.0,
                "source_clause": "Clause 3.4 (Quality Assurance)",
            }
        )

    # 7. Price benchmark & collusion guardrails
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "PRICE_BENCHMARK",
            "title": "Price Reasonableness vs Market Benchmark",
            "description": "Abnormally low bids (>18% below benchmark) or inflated bids (>25% above benchmark) are flagged for review.",
            "required_value": "-18% to +25%",
            "is_mandatory": False,
            "weight": 5.0,
            "source_clause": "Clause 5.2 (Financial Sanity Check)",
        }
    )
    rules.append(
        {
            "rule_code": f"R{len(rules)+1}",
            "rule_type": "NO_COLLUSION",
            "title": "No Shared Address / Phone / Director Across Bidders",
            "description": "Cross-bid entity resolution flags bidders sharing registered address, contact phone, or directors as potential bid-rigging.",
            "required_value": "UNIQUE_ENTITY",
            "is_mandatory": False,
            "weight": 5.0,
            "source_clause": "Clause 6.1 (Anti-Collusion Policy)",
        }
    )

    return rules


def extract_nit_checklist(
    nit_text: str,
    category: str = "Construction Materials",
    evaluation_method: str = "L1",
    provider: str = "auto",
) -> Tuple[List[Dict[str, Any]], str, str]:
    """
    Stage 1 (EXTRACT): Turns NIT text into a structured compliance checklist.
    Returns (rules_list, model_label, summary_note).
    """
    resolved = _resolve_provider(provider)
    if resolved in ("gemini", "openai"):
        prompt = f"""You are TenderLens Stage-1 NIT Extraction Engine.
Extract a structured compliance checklist from this Indian government tender NIT.
Category: {category}
Evaluation Method: {evaluation_method}
NIT Text:
{nit_text[:6000]}

Return strict JSON:
{{
  "summary": "2-sentence overview of tender scope and key qualification gates",
  "rules": [
    {{
      "rule_code": "R1",
      "rule_type": "LICENCE_VALID | GST_ACTIVE | NOT_DEBARRED | MIN_TURNOVER | MIN_EXPERIENCE | DOC_REQUIRED | PRICE_BENCHMARK | NO_COLLUSION",
      "title": "short rule title",
      "description": "clear requirement",
      "required_value": "threshold or code",
      "is_mandatory": true,
      "weight": 15,
      "source_clause": "Clause ref"
    }}
  ]
}}"""
        parsed = _call_llm_json(prompt, resolved)
        if parsed and isinstance(parsed.get("rules"), list) and len(parsed["rules"]) >= 2:
            model_name = "Gemini 2.5 Flash" if resolved == "gemini" else "GPT-4o Mini"
            return parsed["rules"], model_name, parsed.get("summary", "Extracted via live AI model.")

    rules = _local_extract_rules(nit_text, category, evaluation_method)
    summary = (
        f"Extracted {len(rules)} deterministic compliance rules for {category} "
        f"({evaluation_method} evaluation). Review thresholds and confirm before verifying bids."
    )
    return rules, "TenderLens Local NLP Engine", summary


def extract_document_fields(
    text: str, doc_type: str, filename: str, provider: str = "auto"
) -> Dict[str, Any]:
    """Extracts doc number, issuing authority, product code, and expiry cues from uploaded vendor documents."""
    resolved = _resolve_provider(provider)
    if resolved in ("gemini", "openai") and text:
        prompt = f"""Extract certificate metadata from this vendor document text.
Document type: {doc_type}, Filename: {filename}
Text: {text[:4000]}
Return strict JSON with nullable fields:
{{"doc_number": "", "issuing_authority": "", "product_code": "", "issue_date": "YYYY-MM-DD", "expiry_date": "YYYY-MM-DD", "summary": ""}}"""
        parsed = _call_llm_json(prompt, resolved)
        if parsed:
            parsed["ai_model_used"] = "Gemini 2.5 Flash" if resolved == "gemini" else "GPT-4o Mini"
            return parsed

    doc_num = None
    m_bis = re.search(r"(CM/L[-\s]*\d{6,10})", text or "", re.IGNORECASE)
    m_gst = re.search(r"(\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d])", text or "")
    m_iso = re.search(r"(ISO\s*\d{4,5}(?::\d{4})?)", text or "", re.IGNORECASE)
    if m_bis:
        doc_num = m_bis.group(1).upper()
    elif m_gst:
        doc_num = m_gst.group(1).upper()

    product_code = None
    m_is = re.search(r"(IS\s*[-:]?\s*\d{3,5}(?::\d{4})?)", text or "", re.IGNORECASE)
    if m_is:
        product_code = m_is.group(1).upper()
    elif m_iso:
        product_code = m_iso.group(1).upper()

    authority_map = {
        "BIS_LICENCE": "Bureau of Indian Standards (BIS)",
        "GST_CERT": "GST Council / CBIC India",
        "MCA_INC": "Ministry of Corporate Affairs (MCA)",
        "ISO_9001": "Accredited ISO Certification Body",
        "MSME_UDYAM": "Ministry of MSME (Udyam Portal)",
        "BALANCE_SHEET": "Chartered Accountant / ICAI",
        "PAN": "Income Tax Department of India",
    }
    return {
        "doc_number": doc_num,
        "issuing_authority": authority_map.get(doc_type, "Authorized Issuing Body"),
        "product_code": product_code,
        "issue_date": None,
        "expiry_date": None,
        "summary": f"Parsed metadata for {filename} using TenderLens Local NLP Engine.",
        "ai_model_used": "TenderLens Local NLP Engine",
    }


def generate_tender_executive_summary(tender, bids: List, provider: str = "auto") -> Tuple[str, str]:
    """Generates a concise explainable recommendation report for the officer."""
    resolved = _resolve_provider(provider)
    qualified = [b for b in bids if b.status in ("QUALIFIED", "AWARDED")]
    disqualified = [b for b in bids if b.status in ("DISQUALIFIED", "REJECTED")]
    flagged = [b for b in bids if b.status == "FLAGGED"]

    top_bid = None
    if qualified:
        if tender.evaluation_method == "L1":
            top_bid = sorted(qualified, key=lambda x: x.quoted_price)[0]
        else:
            top_bid = sorted(qualified, key=lambda x: x.composite_score, reverse=True)[0]

    if resolved in ("gemini", "openai"):
        brief_bids = [
            {
                "vendor": b.vendor.company_name if b.vendor else b.vendor_id,
                "price": b.quoted_price,
                "status": b.status,
                "rank": b.rank_label,
                "tech_score": b.technical_score,
                "composite": b.composite_score,
            }
            for b in bids
        ]
        prompt = f"""Write a concise, objective 3-sentence government procurement evaluation summary.
Remember: deterministic rules already decided pass/fail and ranking; you only explain.
Tender: {tender.title} ({tender.evaluation_method}), Benchmark: {tender.price_benchmark}
Results: {json.dumps(brief_bids)}
Return strict JSON: {{"summary": "..."}}"""
        parsed = _call_llm_json(prompt, resolved)
        if parsed and parsed.get("summary"):
            return parsed["summary"], ("Gemini 2.5 Flash" if resolved == "gemini" else "GPT-4o Mini")

    if top_bid:
        t_name = top_bid.vendor.company_name if top_bid.vendor else f"Vendor #{top_bid.vendor_id}"
        rec_line = (
            f"Recommended awardee: {t_name} ({top_bid.rank_label}) at ₹{top_bid.quoted_price:,.2f} "
            f"{tender.price_unit or ''} with technical compliance score {top_bid.technical_score:.1f}/100."
        )
    else:
        rec_line = "No bids currently pass all mandatory deterministic checks; manual review is required."

    dq_part = (
        f" {len(disqualified)} bid(s) disqualified on verified mandatory rule failures."
        if disqualified
        else ""
    )
    flag_part = (
        f" {len(flagged)} bid(s) flagged for committee review (price anomaly or cross-bid collusion signals)."
        if flagged
        else ""
    )
    return (
        f"Evaluated {len(bids)} bid(s) under {tender.evaluation_method} rules. {rec_line}{dq_part}{flag_part} "
        "Final award requires human officer approval with attached evidence proofs.",
        "TenderLens Local NLP Engine",
    )


def generate_vendor_improvement_plan(
    vendor_name: str,
    tender_title: str,
    bid_status: str,
    checks: List,
    provider: str = "auto",
) -> Dict[str, Any]:
    """
    Creates structured LinkedIn-style post-mortem feedback explaining exactly where
    a vendor's bid failed/flagged and concrete next steps to improve win rate.
    """
    issues = []
    actions = []
    for c in checks:
        if c.status == "FAIL":
            issues.append(f"{c.requirement_text}: {c.agent_finding}")
            if c.agent_name == "LICENCE_AGENT":
                actions.append("Renew your BIS / statutory licence on the official registry and upload the updated PDF to your Document Vault immediately.")
            elif "turnover" in c.check_key.lower():
                actions.append("Consider bidding via a registered consortium/JV or target tenders matching your audited 3-year average turnover band.")
            elif "experience" in c.check_key.lower():
                actions.append("Add verified past work-order completion certificates to your LinkedIn-style Vendor Profile to boost technical score.")
            elif "debar" in c.check_key.lower():
                actions.append("Submit official clearance/revocation letters from the procuring authority for officer manual review.")
            else:
                actions.append(f"Resolve mandatory compliance gap for '{c.requirement_text}' before re-applying on the government portal.")
        elif c.status == "FLAGGED":
            issues.append(f"{c.requirement_text}: {c.agent_finding}")
            if "price" in c.check_key.lower():
                actions.append("Attach a detailed cost-justification sheet (BOM, logistics, raw material quotes) whenever quoting >18% below benchmark.")
            elif "collusion" in c.check_key.lower():
                actions.append("Maintain distinct verified contact info, registered office proofs, and independent director declarations to avoid false collusion flags.")
        elif c.status == "MANUAL_REQUIRED":
            issues.append(f"Pending manual verification: {c.requirement_text}")
            actions.append("Upload a high-resolution signed copy of the missing document in your Document Vault to skip manual bottlenecks.")

    if not actions:
        if bid_status in ("QUALIFIED", "AWARDED"):
            summary = f"{vendor_name} passed all mandatory verification checks for '{tender_title}'. Keep vault documents renewed 60 days before expiry to preserve L1/QCBS competitiveness."
            actions = [
                "Keep BIS/ISO/GST certificates continuously renewed inside your Document Vault.",
                "Add newly awarded contracts to your Vendor Profile timeline to strengthen future QCBS scores.",
            ]
        else:
            summary = f"Review completed for '{tender_title}'. Keep your profile and vault documents up to date."
            actions = ["Run a document readiness check before your next government portal submission."]
    else:
        summary = (
            f"Your bid on '{tender_title}' received status {bid_status} due to {len(issues)} verified compliance/risk finding(s). "
            "Resolving the actions below is projected to raise your tender readiness score."
        )

    return {
        "tender_title": tender_title,
        "status": bid_status,
        "summary": summary,
        "issues": issues,
        "recommended_actions": actions,
        "estimated_readiness_boost": min(35, len(actions) * 12) if bid_status not in ("QUALIFIED", "AWARDED") else 0,
    }
