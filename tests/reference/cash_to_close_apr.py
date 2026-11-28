"""
Independent expected values for the Cash to Close estimated APR
(tests/e2e/cash-to-close.apr.spec.ts). Writes tests/e2e/fixtures/apr_expected.json.

Run:  python3 tests/reference/cash_to_close_apr.py
CI regenerates the file and fails if it differs from the committed copy.

Program rules (FHA MIP, VA funding fee, USDA fee, conventional PMI) come from
e2e_expected.py, which cites HUD ML 2023-05, va.gov and the owner's USDA confirmation.
Nothing here imports or mirrors the JavaScript.

Method: the actuarial method of Regulation Z (12 CFR 1026.22(a), Appendix J). The APR is
the annual rate (12 x the monthly rate) at which the present value of the borrower's
payments equals the amount financed. It is found by bisection on exact decimals.

Stated inputs (these are the PAGE'S ESTIMATE ASSUMPTIONS, recorded so a reader can see
what the test assumes; they are not under test here):
  - Prepaid finance charges = the page's default lender fees ($2,935: underwriting 990,
    processing 650, appraisal 800, verification 350, credit report 50, flood 15, tax
    service 80; no points) + the financed upfront fee + prepaid interest.
  - Prepaid interest = total loan x note rate / 365 x days from closing to month end,
    closing day included.
  - Amount financed = total loan (base loan + financed upfront fee) - prepaid finance charges.
  - Payments = level P&I on the total loan at the note rate, plus monthly mortgage insurance
    (annual rate x base loan / 12) for: FHA under 10% down the full term, FHA 10%+ down
    132 months (HUD ML 2023-05); USDA the full term; conventional 120 months (the page's
    stated estimate of time to 78% LTV); VA none.
  - The closing date is the page's default (today + 30 days); the test fixes "today" to
    2026-12-17, so closing is 2027-01-16: 16 days of prepaid interest.

Display: the page shows the APR rounded to 0.01 point and printed with 3 decimals
("7.37" -> "7.370%"). A scenario within 0.0005 of a rounding boundary is refused.
"""
import json
import sys
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from e2e_expected import (  # noqa: E402  (rules with their citations live there)
    conventional_pmi_pct, fha_annual_mip_pct, payment, va_fee_pct,
)

LENDER_FEES = D(2935)
PREPAID_DAYS = 16  # 2027-01-16 through 2027-01-31
FIXED_TODAY = "2026-12-17T12:00:00-06:00"


def apr_inputs(program, price, down_pct, term, rate, va_usage="first"):
    price, down_pct, rate = D(price), D(down_pct), D(rate)
    base = price - price * down_pct / 100
    ltv = base / price * 100
    if program == "FHA":
        upfront = base * D("0.0175")
        mi_pct = fha_annual_mip_pct(term, base, ltv)
        mi_months = term * 12 if down_pct < 10 else 132
    elif program == "VA":
        upfront = base * va_fee_pct(va_usage, down_pct) / 100
        mi_pct, mi_months = D(0), 0
    elif program == "USDA":
        upfront = base * D("0.01")
        mi_pct, mi_months = D("0.35"), term * 12
    else:
        upfront = D(0)
        mi_pct = conventional_pmi_pct(down_pct)
        mi_months = 120 if mi_pct > 0 else 0
    total = base + upfront
    prepaid_interest = total * rate / 100 / 365 * PREPAID_DAYS
    finance_charges = LENDER_FEES + upfront + prepaid_interest
    return {
        "base": base, "total": total, "mi_pct": mi_pct, "mi_months": mi_months,
        "monthly_mi": base * mi_pct / 100 / 12,
        "amount_financed": total - finance_charges,
        "pi": payment(total, rate, term), "n": term * 12,
    }


def pv(monthly_rate, x):
    def annuity(amount, months):
        return amount * (1 - (1 + monthly_rate) ** (-months)) / monthly_rate
    return annuity(x["pi"], x["n"]) + (annuity(x["monthly_mi"], min(x["mi_months"], x["n"])) if x["mi_months"] else 0)


def exact_apr(x):
    lo, hi = D("0.00001"), D("0.05")  # monthly rates
    for _ in range(200):
        mid = (lo + hi) / 2
        if pv(mid, x) > x["amount_financed"]:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2 * 12 * 100  # annual percent


def displayed(apr, where):
    hundredths = apr * 100
    frac = hundredths - hundredths.to_integral_value(rounding="ROUND_FLOOR")
    if abs(frac - D("0.5")) < D("0.05"):
        raise ValueError(f"{where}: APR {apr} is within 0.0005 of a rounding boundary")
    return f"{apr.quantize(D('0.01'), rounding=ROUND_HALF_UP):.3f}%"


SCENARIOS = [
    # D-9 regressions: the page used 0.55 / 0.50% for every FHA loan.
    ("FHA-hb-30", "FHA high balance: $900,000, 10% down, 30 years (0.70% MIP, 132 months)",
     "FHA", 900000, "10", 30, "6.625"),
    ("FHA-15-10", "FHA 15 years, 10% down, $400,000 (0.15% MIP, 132 months)",
     "FHA", 400000, "10", 15, "6"),
    ("FHA-15-3.5", "FHA 15 years, 3.5% down, $400,000 (0.40% MIP, full term)",
     "FHA", 400000, "3.5", 15, "6"),
    # Controls: cases the old rule already got right. They must pass before and after.
    ("FHA-30-3.5", "FHA standard: $350,000, 3.5% down, 30 years (0.55% MIP, full term)",
     "FHA", 350000, "3.5", 30, "6.625"),
    ("Conv-5", "Conventional 5% down, $400,000 (0.37% PMI, 120 months)",
     "Conventional", 400000, "5", 30, "6.875"),
    ("USDA-0", "USDA 0% down, $300,000 (0.35% annual fee, full term)",
     "USDA", 300000, "0", 30, "6.625"),
    ("VA-first-0", "VA first use, 0% down, $400,000 (2.15% funding fee, no MI)",
     "VA", 400000, "0", 30, "6.625"),
]


def build():
    out = []
    for id, title, program, price, down, term, rate in SCENARIOS:
        x = apr_inputs(program, price, down, term, rate)
        apr = exact_apr(x)
        out.append({
            "id": id, "title": title, "program": program, "price": price, "downPct": down,
            "term": term, "rate": rate,
            "url": f"/cash-to-close?program={program}&price={price}&down={down}&term={term}&rate={rate}",
            "expected": {"apr": displayed(apr, id)},
            "_documentation": {
                "exactApr": str(apr.quantize(D("0.000001"))),
                "miRatePct": str(x["mi_pct"]), "miMonths": x["mi_months"],
                "baseLoan": str(x["base"].quantize(D("0.01"))),
                "amountFinanced": str(x["amount_financed"].quantize(D("0.01"))),
            },
        })
    return {"_generated_by": "tests/reference/cash_to_close_apr.py (do not edit by hand)",
            "fixedToday": FIXED_TODAY, "scenarios": out}


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "e2e" / "fixtures" / "apr_expected.json"
    path.write_text(json.dumps(build(), indent=2) + "\n")
    print(f"wrote {path}")
