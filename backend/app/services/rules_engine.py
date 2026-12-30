from typing import Dict, List


def evaluate_and_rank_bids(tender, bids: List, rules: List) -> None:
    """
    Deterministic compliance & ranking engine (L1 / QCBS).
    NO LLM logic runs here.
    Rules enforced:
      - `PASS` counts strictly when verified by real source or named officer confirmation.
      - Any mandatory `FAIL` -> DISQUALIFIED.
      - Any `FLAGGED` -> FLAGGED.
      - Any `MANUAL_REQUIRED` -> MANUAL_REVIEW (NEVER silently auto-qualified!).
      - Only bids with all mandatory checks PASS (and no flags/manual holds) -> QUALIFIED.
    """
    rule_map: Dict[int, object] = {r.id: r for r in rules}
    qualified_bids = []

    for bid in bids:
        checks = list(bid.checks)
        if not checks:
            bid.status = "SUBMITTED"
            bid.rank_label = "Pending"
            bid.technical_score = 0.0
            bid.financial_score = 0.0
            bid.composite_score = 0.0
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
            elif chk.status == "MANUAL_REQUIRED":
                has_manual = True

        tech_score = round((earned_weight / total_weight) * 100.0, 2) if total_weight > 0 else 0.0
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
            bid.status = "MANUAL_REQUIRED"
            bid.rank_label = "Manual Review"
            bid.financial_score = 0.0
            bid.composite_score = round(tech_score * 0.75, 2)
        else:
            bid.status = "QUALIFIED"
            qualified_bids.append(bid)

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
            for b in qualified_bids:
                b.financial_score = round((lowest_price / b.quoted_price) * 100.0, 2) if b.quoted_price > 0 else 0.0
                b.composite_score = b.financial_score
            qualified_bids.sort(key=lambda x: x.quoted_price)
            for idx, b in enumerate(qualified_bids, start=1):
                b.rank_label = f"L{idx}"
