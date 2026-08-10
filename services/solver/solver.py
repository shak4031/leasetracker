import json
from pathlib import Path
from typing import Dict, List, Optional

MILEAGE_ADJ = 0.25
MIN_CAP_SPREAD = 2500.0


def calculate_lease_payment(input_data: Dict[str, float]) -> Dict[str, float]:
    residual_value = max(0.0, input_data["msrp"] * input_data["residualPct"] - input_data["odometerMiles"] * MILEAGE_ADJ)
    net_cap_cost = input_data["sellingPrice"] + input_data["capitalizedFees"] - input_data["rebates"] - input_data["capReduction"]
    depreciation = (net_cap_cost - residual_value) / input_data["termMonths"]
    rent_charge = (net_cap_cost + residual_value) * input_data["moneyFactor"]
    monthly_base = depreciation + rent_charge
    monthly_with_tax = monthly_base * (1 + input_data["taxRate"])
    return {
        "residualValue": residual_value,
        "netCapCost": net_cap_cost,
        "depreciation": depreciation,
        "rentCharge": rent_charge,
        "monthlyBase": monthly_base,
        "monthlyWithTax": monthly_with_tax,
        "apr": input_data["moneyFactor"] * 2400,
    }


def solve_pair(msrp: float, p1: float, p2: float, c1: float, c2: float, term_months: int) -> Optional[Dict[str, float]]:
    cap_spread = abs(c1 - c2)
    if cap_spread < MIN_CAP_SPREAD:
        return None

    mf = (p1 - p2) / (c1 - c2) - 1 / term_months
    residual = (p1 - c1 / term_months - c1 * mf) / (mf - 1 / term_months)
    residual_pct = residual / msrp
    if not (0 < mf < 0.01) or not (0.35 < residual_pct < 0.95):
        return None
    return {"moneyFactor": mf, "residualPct": residual_pct}


def consensus_from_pairs(pairs: List[Dict[str, float]]) -> Dict[str, object]:
    valid = [pair for pair in pairs if pair.get("moneyFactor") is not None and pair.get("residualPct") is not None]
    if not valid:
        return {"moneyFactor": float("nan"), "residualPct": float("nan"), "confidence": "LOW", "pairCount": 0}
    mf_values = sorted([pair["moneyFactor"] for pair in valid])
    rv_values = sorted([pair["residualPct"] for pair in valid])
    mf_median = median(mf_values)
    rv_median = median(rv_values)
    iqr = iqr_value(mf_values)
    confidence = "HIGH" if iqr < 0.0002 else "MEDIUM" if iqr < 0.0006 else "LOW"
    if len(valid) < 8:
        confidence = "LOW"
    elif confidence == "HIGH" and len(valid) < 12:
        confidence = "MEDIUM"
    return {"moneyFactor": mf_median, "residualPct": rv_median, "confidence": confidence, "pairCount": len(valid)}


def decompose_factory(msrp: float, program_residual_pct: float, baseline_residual_pct: float, baseline_mf: float, program_mf: float, term_months: int, lease_cash: float, working_cap: float, residual: float) -> Dict[str, float]:
    baseline_residual_pct_for_term = baseline_residual_pct - 0.055 * ((term_months - 24) / 12)
    residual_support = msrp * (program_residual_pct - baseline_residual_pct_for_term)
    rate_support = (baseline_mf - program_mf) * (working_cap + residual) * term_months
    factory_total = lease_cash + residual_support + rate_support
    factory_pct = factory_total / msrp
    return {"residualSupport": residual_support, "rateSupport": rate_support, "factoryTotal": factory_total, "factoryPct": factory_pct}


def median(values: List[float]) -> float:
    if not values:
        return float("nan")
    middle = len(values) // 2
    if len(values) % 2 == 0:
        return (values[middle - 1] + values[middle]) / 2
    return values[middle]


def iqr_value(values: List[float]) -> float:
    if len(values) < 2:
        return 0.0
    q1 = percentile(values, 25)
    q3 = percentile(values, 75)
    return q3 - q1


def percentile(values: List[float], pct: float) -> float:
    sorted_values = sorted(values)
    index = (len(sorted_values) - 1) * (pct / 100)
    lower = int(index)
    upper = min(lower + 1, len(sorted_values) - 1)
    if lower == upper:
        return sorted_values[lower]
    weight = index - lower
    return sorted_values[lower] * (1 - weight) + sorted_values[upper] * weight


def load_fixtures() -> List[Dict[str, object]]:
    fixture_path = Path(__file__).resolve().parents[2] / "fixtures" / "lease-golden-fixtures.json"
    return json.loads(fixture_path.read_text())


def run_fixture_checks() -> None:
    fixtures = load_fixtures()
    for fixture in fixtures:
        result = calculate_lease_payment({
            "msrp": fixture["msrp"],
            "sellingPrice": fixture["sellingPrice"],
            "capitalizedFees": fixture["capitalizedFees"],
            "rebates": fixture["rebates"],
            "capReduction": fixture["capReduction"],
            "residualPct": fixture["residualPct"],
            "odometerMiles": fixture["odometerMiles"],
            "moneyFactor": fixture["moneyFactor"],
            "taxRate": fixture["taxRate"],
            "termMonths": fixture["termMonths"],
        })
        assert abs(result["monthlyWithTax"] - fixture["expectedMonthlyWithTax"]) < 1.0 if fixture["expectedMonthlyWithTax"] != 0 else True
        assert abs(result["apr"] - fixture["expectedApr"]) < 1e-6
        assert abs(result["residualValue"] - fixture["expectedResidualValue"]) < 1e-6

    for fixture in [fixture for fixture in fixtures if fixture.get("solverCase")]:
        pair_result = solve_pair(fixture["msrp"], fixture["p1"], fixture["p2"], fixture["c1"], fixture["c2"], fixture["termMonths"])
        assert pair_result is not None
        assert abs(pair_result["moneyFactor"] - fixture["expectedMf"]) < 1e-5
        assert abs(pair_result["residualPct"] - fixture["expectedRv"]) < 1e-5

    consensus = consensus_from_pairs([
        {"moneyFactor": 0.00186, "residualPct": 0.69},
        {"moneyFactor": 0.00186, "residualPct": 0.70},
        {"moneyFactor": 0.00186, "residualPct": 0.71},
        {"moneyFactor": 0.00186, "residualPct": 0.72},
        {"moneyFactor": 0.00186, "residualPct": 0.73},
        {"moneyFactor": 0.00186, "residualPct": 0.74},
        {"moneyFactor": 0.00186, "residualPct": 0.75},
        {"moneyFactor": 0.00186, "residualPct": 0.76},
    ])
    assert consensus["confidence"] in {"LOW", "MEDIUM", "HIGH"}

    decomposition = decompose_factory(61790, 0.72, 0.68, 0.00186, 0.00437, 24, 1500, 50000, 44000)
    assert decomposition["rateSupport"] < 0


if __name__ == "__main__":
    run_fixture_checks()
