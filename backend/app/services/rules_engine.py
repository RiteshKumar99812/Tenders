from typing import Dict, List


def evaluate_and_rank_bids(tender, bids: List, rules: List) -> None:
    """
    Stage 3 (COMPLY) & Stage 4 (RECOMMEND) deterministic rules engine.
    NO LLM is used here — pass/fail decisions, technical scores, L1/QCBS ranking
    are strictly deterministic and reproducible.
    Mutates bid records in place (caller commits).
    """
    rule_map: Dict[int, object] = {r.id: r for r in rules}
    qualified_bids = []

    for bid in bids:
        checks = list(bid.checks)
        if not checks:
            bid.status = "SUBMITTED"
            bid.rank_label = "Pending"
            continue

        mandatory_failed = False
        has_flag = False
        has_manual = False

        earned_weight = 0.0
        total_weight = 0.0

        for chk in checks:
            rule = rule_map.get(chk.rule_id) if chk.rule_id else None
            weight = float(rule.weight) if rule else 10.0
            is_mandatory = bool(rule.is_mandatory) if rule else False
            total_weight += weight

            if chk.status == "PASS":
                earned_weight += weight
            elif chk.status == "FAIL":
                if is_mandatory:
                    mandatory_failed = True
            elif chk.status == "FLAGGED":
                has_flag = True
                earned_weight += weight * 0.25  # Partial hold pending review
            elif chk.status == "MANUAL_REQUIRED":
                has_manual = True
                earned_weight += weight * 0.5  # Fail-open pending officer proof

        tech_score = round((earned_weight / total_weight) * 100.0, 2) if total_weight > 0 else 100.0
        bid.technical_score = tech_score

        if mandatory_failed:
            bid.status = "DISQUALIFIED"
            bid.rank_label = "Disqualified"
            bid.financial_score = 0.0
            bid.composite_score = round(tech_score * 0.5, 2)
        elif has_flag:
            bid.status = "FLAGGED"
            bid.rank_label = "Flagged"
            bid.financial_score = 0.0
            bid.composite_score = round(tech_score * 0.65, 2)
        elif has_manual:
            bid.status = "VERIFIED"
            bid.rank_label = "Manual Review"
            bid.financial_score = 0.0
            bid.composite_score = round(tech_score * 0.8, 2)
        else:
            bid.status = "QUALIFIED"
            qualified_bids.append(bid)

    # Rank qualified bids deterministically under L1 or QCBS
    if qualified_bids:
        lowest_price = min(b.quoted_price for b in qualified_bids if b.quoted_price > 0)
        if tender.evaluation_method.upper() == "QCBS":
            tw = float(tender.tech_weight or 70.0) / 100.0
            fw = float(tender.fin_weight or 30.0) / 100.0
            for b in qualified_bids:
                b.financial_score = round((lowest_price / b.quoted_price) * 100.0, 2) if b.quoted_price > 0 else 0.0
                b.composite_score = round((b.technical_score * tw) + (b.financial_score * fw), 2)
            qualified_bids.sort(key=lambda x: (-x.composite_score, x.quoted_price))
            for idx, b in enumerate(qualified_bids, start=1):
                b.rank_label = f"QCBS #{idx}"
        else:
            # L1 (Lowest Qualified Bidder)
            for b in qualified_bids:
                b.financial_score = round((lowest_price / b.quoted_price) * 100.0, 2) if b.quoted_price > 0 else 0.0
                b.composite_score = b.financial_score
            qualified_bids.sort(key=lambda x: x.quoted_price)
            for idx, b in enumerate(qualified_bids, start=1):
                b.rank_label = f"L{idx}"
