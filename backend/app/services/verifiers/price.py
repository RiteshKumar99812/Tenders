from typing import Any, Dict, List, Optional
from .base import VerifierResult


def _norm(s: Optional[str]) -> str:
    return (s or "").strip().lower()


def _parse_dirs(raw: Optional[str]) -> set:
    if not raw:
        return set()
    return {d.strip().lower() for d in raw.replace(";", ",").split(",") if len(d.strip()) > 2}


async def verify_price_and_collusion(
    bid,
    vendor,
    tender,
    all_bids: List,
    vendor_map: Dict[int, Any],
    price_rule=None,
    collusion_rule=None,
    mode: str = "live",
) -> List[VerifierResult]:
    """Deterministic internal cross-bid comparison & benchmark check (no fake external screenshot)."""
    results: List[VerifierResult] = []
    if price_rule:
        bm = tender.price_benchmark
        if bm and bm > 0:
            dev = ((bid.quoted_price - bm) / bm) * 100.0
            if dev < -18.0:
                st = "FLAGGED"
                finding = (
                    f"Quoted ₹{bid.quoted_price:,.2f} is {abs(dev):.1f}% below officer-set benchmark "
                    f"₹{bm:,.2f} {tender.price_unit or ''}. Flagged for abnormally low bid review."
                )
            elif dev > 25.0:
                st = "FLAGGED"
                finding = f"Quoted ₹{bid.quoted_price:,.2f} is {dev:.1f}% above benchmark ₹{bm:,.2f}."
            else:
                st = "PASS"
                finding = f"Quoted ₹{bid.quoted_price:,.2f} is within -18%/+25% of benchmark ₹{bm:,.2f} ({dev:+.1f}%)."
            results.append(
                VerifierResult(
                    agent_name="PRICE_VERIFIER",
                    check_key=f"price_{price_rule.rule_code}",
                    requirement_text=price_rule.title,
                    vendor_claim=f"₹{bid.quoted_price:,.2f} {tender.price_unit or ''}",
                    status=st,
                    finding=finding,
                    source_name="Internal Benchmark Comparison",
                    source_url=tender.official_apply_url,
                    raw_json={"quoted": bid.quoted_price, "benchmark": bm, "deviation_pct": round(dev, 2)},
                    is_simulated=(mode == "demo"),
                )
            )
        else:
            results.append(
                VerifierResult(
                    agent_name="PRICE_VERIFIER",
                    check_key=f"price_{price_rule.rule_code}",
                    requirement_text=price_rule.title,
                    vendor_claim=f"₹{bid.quoted_price:,.2f}",
                    status="MANUAL_REQUIRED",
                    finding="No price benchmark configured by officer; manual price reasonableness review required.",
                    source_name="Internal Benchmark Comparison",
                    source_url=tender.official_apply_url,
                    raw_json={"quoted": bid.quoted_price, "benchmark": None},
                )
            )

    if collusion_rule:
        overlaps = []
        v_addr = _norm(vendor.registered_address)
        v_phone = _norm(vendor.contact_phone)
        v_dirs = _parse_dirs(vendor.directors)
        for other in all_bids:
            if other.vendor_id == vendor.id:
                continue
            ov = vendor_map.get(other.vendor_id)
            if not ov:
                continue
            reasons = []
            if v_addr and len(v_addr) > 10 and v_addr == _norm(ov.registered_address):
                reasons.append("shared address")
            if v_phone and len(v_phone) >= 8 and v_phone == _norm(ov.contact_phone):
                reasons.append("shared phone")
            common = v_dirs.intersection(_parse_dirs(ov.directors))
            if common:
                reasons.append(f"shared director ({', '.join(sorted(common)).title()})")
            if reasons:
                overlaps.append(f"{ov.company_name} [{', '.join(reasons)}]")

        if overlaps:
            st, finding = "FLAGGED", "Cross-bid entity overlap detected with: " + "; ".join(overlaps)
        else:
            st, finding = "PASS", "No shared registered address, contact phone, or directors across competing bidders in this tender."
        results.append(
            VerifierResult(
                agent_name="PRICE_VERIFIER",
                check_key=f"collusion_{collusion_rule.rule_code}",
                requirement_text=collusion_rule.title,
                vendor_claim="Independent bidder declaration",
                status=st,
                finding=finding,
                source_name="Cross-Bid Entity Resolution",
                source_url=tender.official_apply_url,
                raw_json={"overlaps": overlaps},
            )
        )
    return results
