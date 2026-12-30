import asyncio
import json
from datetime import date
from typing import Any, Dict, List
from sqlalchemy.orm import Session
from ... import models
from ...config import settings
from .base import VerifierResult, check_cache, store_cache
from .bis import verify_bis_licence
from .debarment import verify_debarment
from .gst import verify_gstin
from .mca import verify_mca_company
from .price import verify_price_and_collusion


async def verify_bid_concurrently(
    db: Session,
    bid,
    vendor,
    tender,
    all_bids: List,
    vendor_map: Dict[int, Any],
    rules: List,
    mode: str,
    run_budget: Dict[str, int],
) -> List[tuple]:
    """
    Runs BIS, GST, MCA, Debarment & Price verifiers concurrently via asyncio.gather.
    Honors PostgreSQL TTL cache (`VerificationCache`) and per-evaluation max run cap.
    Returns list of (rule_id, VerifierResult).
    """
    tasks = []
    meta = []  # (rule_id, cache_key_or_none)

    price_rule = None
    collusion_rule = None

    for rule in rules:
        rtype = rule.rule_type.upper()
        if rtype == "PRICE_BENCHMARK":
            price_rule = rule
            continue
        if rtype == "NO_COLLUSION":
            collusion_rule = rule
            continue

        if rtype == "LICENCE_VALID":
            # Check vendor's own vault BIS documents first: if expired, FLAG for officer review!
            today = date.today()
            bis_docs = (
                db.query(models.VendorDocument)
                .filter(
                    models.VendorDocument.vendor_id == vendor.id,
                    models.VendorDocument.doc_type == "BIS_LICENCE",
                )
                .all()
            )
            expired_bis = [
                d
                for d in bis_docs
                if d.status == "EXPIRED"
                or (
                    (d.expiry_date or d.extracted_expiry_date)
                    and (d.expiry_date or d.extracted_expiry_date) < today
                )
            ]
            if expired_bis:
                exp_doc = expired_bis[0]
                exp_dt = exp_doc.expiry_date or exp_doc.extracted_expiry_date
                meta.append((rule.id, None))
                tasks.append(
                    _as_coro(
                        VerifierResult(
                            agent_name="VAULT_EXPIRY_CHECK",
                            check_key=f"bis_{rule.rule_code}",
                            requirement_text=rule.title,
                            vendor_claim=f"BIS Licence: {bid.claimed_bis_licence or exp_doc.doc_number or 'Vault document'}",
                            status="FLAGGED",
                            finding=(
                                f"Vendor's own BIS document '{exp_doc.title}' "
                                f"({exp_doc.doc_number or 'unnumbered'}) is EXPIRED"
                                + (f" as of {exp_dt.isoformat()}" if exp_dt else "")
                                + " — flagged for officer review."
                            ),
                            source_name="Vendor Document Vault",
                            source_url="",
                            raw_json={
                                "document_id": exp_doc.id,
                                "doc_number": exp_doc.doc_number,
                                "expiry_date": exp_dt.isoformat() if exp_dt else None,
                                "vault_status": exp_doc.status,
                            },
                            is_simulated=False,
                        )
                    )
                )
                continue

            ckey = f"bis:{bid.claimed_bis_licence}:{rule.required_value}:{mode}"
            cached = check_cache(db, ckey)
            if cached:
                meta.append((rule.id, None))
                tasks.append(
                    _as_coro(
                        VerifierResult(
                            agent_name=cached.agent_name,
                            check_key=f"bis_{rule.rule_code}",
                            requirement_text=rule.title,
                            vendor_claim=f"BIS Licence: {bid.claimed_bis_licence or 'N/A'}",
                            status=cached.status,
                            finding=cached.finding or "",
                            source_name="BIS Public Licence Registry (Cached)",
                            source_url=cached.source_url or "",
                            raw_json=json.loads(cached.raw_json or "{}"),
                            is_simulated=cached.is_simulated,
                            cached_hit=True,
                        )
                    )
                )
            elif run_budget["remaining"] > 0:
                run_budget["remaining"] -= 1
                meta.append((rule.id, ckey))
                tasks.append(verify_bis_licence(bid.claimed_bis_licence, rule.required_value or "", rule.title, rule.rule_code, mode))
            else:
                meta.append((rule.id, None))
                tasks.append(_cap_exceeded("BIS_VERIFIER", rule))

        elif rtype == "GST_ACTIVE":
            gstin = bid.claimed_gstin or vendor.gstin or ""
            ckey = f"gst:{gstin}:{mode}"
            cached = check_cache(db, ckey)
            if cached:
                meta.append((rule.id, None))
                tasks.append(
                    _as_coro(
                        VerifierResult(
                            agent_name=cached.agent_name,
                            check_key=f"gst_{rule.rule_code}",
                            requirement_text=rule.title,
                            vendor_claim=f"GSTIN: {gstin}",
                            status=cached.status,
                            finding=cached.finding or "",
                            source_name="GST Portal (Cached)",
                            source_url=cached.source_url or "",
                            raw_json=json.loads(cached.raw_json or "{}"),
                            is_simulated=cached.is_simulated,
                            cached_hit=True,
                        )
                    )
                )
            elif run_budget["remaining"] > 0:
                run_budget["remaining"] -= 1
                meta.append((rule.id, ckey))
                tasks.append(verify_gstin(gstin, rule.title, rule.rule_code, mode))
            else:
                meta.append((rule.id, None))
                tasks.append(_cap_exceeded("GST_VERIFIER", rule))

            # Also run MCA if CIN exists and budget allows
            if vendor.cin and run_budget["remaining"] > 0:
                mca_key = f"mca:{vendor.cin}:{mode}"
                run_budget["remaining"] -= 1
                meta.append((rule.id, mca_key))
                tasks.append(verify_mca_company(vendor.cin, vendor.company_name, f"MCA Active Status ({vendor.cin})", rule.rule_code, mode))

        elif rtype == "NOT_DEBARRED":
            ckey = f"debar:{vendor.company_name.lower()}:{vendor.gstin or ''}:{mode}"
            cached = check_cache(db, ckey)
            if cached:
                meta.append((rule.id, None))
                tasks.append(
                    _as_coro(
                        VerifierResult(
                            agent_name=cached.agent_name,
                            check_key=f"debarment_{rule.rule_code}",
                            requirement_text=rule.title,
                            vendor_claim=f"Non-debarment ({vendor.company_name})",
                            status=cached.status,
                            finding=cached.finding or "",
                            source_name="GeM Debarment List (Cached)",
                            source_url=cached.source_url or "",
                            raw_json=json.loads(cached.raw_json or "{}"),
                            is_simulated=cached.is_simulated,
                            cached_hit=True,
                        )
                    )
                )
            elif run_budget["remaining"] > 0:
                run_budget["remaining"] -= 1
                meta.append((rule.id, ckey))
                tasks.append(verify_debarment(vendor.company_name, vendor.gstin or "", rule.title, rule.rule_code, mode))
            else:
                meta.append((rule.id, None))
                tasks.append(_cap_exceeded("DEBARMENT_VERIFIER", rule))

        elif rtype == "MIN_TURNOVER":
            # Vendor claim is NOT proof — requires officer confirmation unless audited balance sheet verified!
            meta.append((rule.id, None))
            tasks.append(
                _as_coro(
                    VerifierResult(
                        agent_name="MANUAL_AUDIT_CHECK",
                        check_key=f"turnover_{rule.rule_code}",
                        requirement_text=rule.title,
                        vendor_claim=f"Claimed ₹{bid.claimed_turnover_lakhs if bid.claimed_turnover_lakhs is not None else vendor.annual_turnover_lakhs} Lakh",
                        status="MANUAL_REQUIRED",
                        finding="Turnover values entered by vendors are claims, not proof. Officer must verify audited balance sheet and record override with proof.",
                        source_name="Audited Balance Sheet Review",
                        source_url="",
                        raw_json={"required_lakhs": rule.required_value},
                    )
                )
            )

        elif rtype == "MIN_EXPERIENCE":
            meta.append((rule.id, None))
            tasks.append(
                _as_coro(
                    VerifierResult(
                        agent_name="MANUAL_AUDIT_CHECK",
                        check_key=f"experience_{rule.rule_code}",
                        requirement_text=rule.title,
                        vendor_claim=f"Claimed {bid.claimed_years_exp if bid.claimed_years_exp is not None else vendor.years_in_business} years",
                        status="MANUAL_REQUIRED",
                        finding="Experience declarations require officer review of completion certificates / work orders.",
                        source_name="Work Order Review",
                        source_url="",
                        raw_json={"required_years": rule.required_value},
                    )
                )
            )

        else:
            meta.append((rule.id, None))
            tasks.append(
                _as_coro(
                    VerifierResult(
                        agent_name="MANUAL_AUDIT_CHECK",
                        check_key=f"doc_{rule.rule_code}",
                        requirement_text=rule.title,
                        vendor_claim="Submitted document claim",
                        status="MANUAL_REQUIRED",
                        finding="Requires real registry check or named officer verification with uploaded proof.",
                        source_name="Officer Manual Review",
                        source_url="",
                        raw_json={"rule_type": rtype, "required_value": rule.required_value},
                    )
                )
            )

    gathered = await asyncio.gather(*tasks) if tasks else []
    paired: List[tuple] = []
    for (rule_id, ckey), res in zip(meta, gathered):
        if ckey:
            store_cache(db, ckey, res)
        paired.append((rule_id, res))

    price_results = await verify_price_and_collusion(
        bid, vendor, tender, all_bids, vendor_map, price_rule, collusion_rule, mode
    )
    for pr in price_results:
        rid = price_rule.id if pr.check_key.startswith("price_") and price_rule else (collusion_rule.id if collusion_rule else None)
        paired.append((rid, pr))

    return paired


async def _as_coro(res: VerifierResult) -> VerifierResult:
    return res


async def _cap_exceeded(agent_name: str, rule) -> VerifierResult:
    return VerifierResult(
        agent_name=agent_name,
        check_key=f"cap_{rule.rule_code}",
        requirement_text=rule.title,
        vendor_claim="Queued",
        status="MANUAL_REQUIRED",
        finding=f"Per-evaluation TinyFish agent cap ({settings.verification_max_runs_per_eval}) reached — routed to MANUAL_REQUIRED to conserve credits.",
        source_name="Credit Cap Guard",
        source_url="",
        raw_json={"reason": "run_cap_reached"},
    )
