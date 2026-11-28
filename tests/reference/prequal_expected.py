"""
Independent expected values for the PreQual browser tests (tests/e2e/prequal.spec.ts).
Writes tests/e2e/fixtures/prequal_expected.json.

Run:  python3 tests/reference/prequal_expected.py
CI regenerates the file and fails if it differs from the committed copy.

Program rules (FHA MIP, VA funding fee, conventional PMI, starting rates from the rates
fixture) come from e2e_expected.py, which cites HUD ML 2023-05 and va.gov. Nothing here
imports or mirrors the JavaScript.

THE QUESTION PreQual answers: given income and debts, what is the highest price whose full
housing payment (P&I + mortgage insurance + taxes + insurance) fits the program's DTI limits?

  max housing payment = min( floor(income x front limit), floor(income x back limit) - debts )
  comfortable payment = the same with each limit x 0.75

Stated inputs (the SITE'S OWN ASSUMPTIONS, recorded so a reader can see them; they are
business rules of type "assumption" in QA_COVERAGE_MATRIX.md and need the owner's golden
cases, roadmap A4, to be checked independently):
  DTI limits (front / back), printed on the page:
    Conventional 49.99 / 49.99 (740+ FICO), FHA 46.99 / 56.99 (680+), VA 50 / 55 (680+),
    USDA 34 / 44.99 (stretch maximums with compensating factors).
  Insurance 0.35% of price a year. Taxes: the area's rate from the page's own table
  (Nashville/Davidson 0.95%, Anderson County 0.70%).
  USDA household income cap $119,850 a year (FY2026, 1-4 persons, most areas; as printed on
  the page; needs a USDA citation, roadmap A3).
  Loan limits: FHFA 2026 and HUD CY2026 one-unit limits (scripts/data/ extracts):
    Nashville MSA conforming $1,029,250, FHA $1,029,250; Anderson County $832,750 / $541,287.

THE ORACLE: with those inputs the payment is exactly linear in the price, so the exact
maximum price is  M / k  (k = payment per dollar of price). The page displays whole dollars
from an iterative solver, so a displayed price within $2 of the exact answer is correct; a
wrong rule (an MI tier, a fee, a DTI limit) moves the answer by hundreds or thousands.
Dependent amounts (loan, down payment, financed fee, MI per month) are given at the exact
price and checked with the same rounding allowance.
"""
import json
import math
import sys
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from e2e_expected import (  # noqa: E402
    FIXTURE_API, HIGH_BALANCE, conventional_pmi_pct, fha_annual_mip_pct, payment,
    starting_rate, va_fee_pct,
)

DTI = {  # front, back (fractions)
    "Conventional": (D("0.4999"), D("0.4999")),
    "FHA": (D("0.4699"), D("0.5699")),
    "VA": (D("0.50"), D("0.55")),
    "USDA": (D("0.34"), D("0.4499")),
}
MIN_DOWN = {"Conventional": D(3), "FHA": D("3.5"), "VA": D(0), "USDA": D(0)}
INSURANCE_PCT = D("0.35")
USDA_INCOME_CAP = D(119850)
AREAS = {
    "Nashville/Davidson": {"label": "Nashville/Davidson (0.95%)", "tax_pct": D("0.95"),
                           "limits": {"Conventional": 1029250, "FHA": 1029250}},
    "Anderson County": {"label": "Anderson County (0.7%)", "tax_pct": D("0.70"),
                        "limits": {"Conventional": 832750, "FHA": 541287}},
}


def rates(term):
    conv = FIXTURE_API["Conventional15"] if term == 15 else FIXTURE_API["Conventional30"]
    fha = starting_rate(FIXTURE_API["FHA"])
    return {"Conventional": starting_rate(conv), "FHA": fha, "VA": starting_rate(FIXTURE_API["VA"]),
            "USDA": fha}  # owner's rule: USDA always follows FHA


def program_terms(program, down_pct, term, base_loan_hint=D(0)):
    """(upfront fee %, annual MI %, MI label) for a program; FHA depends on the base loan."""
    if program == "FHA":
        mi = fha_annual_mip_pct(term, base_loan_hint, 100 - down_pct)
        return D("1.75"), mi, f"MIP ({format(mi.normalize(), 'f')}%)"
    if program == "VA":
        return va_fee_pct("first", down_pct), D(0), "No monthly MI"
    if program == "USDA":
        return D(1), D("0.35"), "Annual Fee (0.35%)"
    mi = conventional_pmi_pct(down_pct)
    return D(0), mi, f"PMI ({format(mi.normalize(), 'f')}%)" if mi > 0 else "No PMI"


def payment_per_dollar(program, down_pct, term, rate, tax_pct, base_loan_hint=D(0)):
    fee, mi, _ = program_terms(program, down_pct, term, base_loan_hint)
    loan_share = 1 - down_pct / 100
    return (payment(loan_share * (1 + fee / 100), rate, term)   # P&I on the financed loan
            + loan_share * mi / 100 / 12 + (tax_pct + INSURANCE_PCT) / 100 / 12)


def whole(x):
    return int(D(x).quantize(D(1), rounding=ROUND_HALF_UP))


def result(program, s):
    income, debts, down, term = D(s["income"]), D(s["debts"]), D(s["downPct"]), s["term"]
    area = AREAS[s["area"]]
    if down < MIN_DOWN[program]:
        return {"eligible": False, "reason": f"Min {format(MIN_DOWN[program].normalize(), 'f')}% Down Required"}
    if program == "USDA" and income * 12 > USDA_INCOME_CAP:
        return {"eligible": False, "reason": "Income Exceeds USDA Limit"}
    if program == "USDA" and term != 30:
        return {"eligible": False, "reason": "USDA 30-Year Only"}

    front, back = DTI[program]
    front_max = math.floor(income * front)
    back_housing = math.floor(income * back) - debts
    max_payment = max(D(0), min(D(front_max), back_housing))
    binding = "front-end" if front_max <= back_housing else "back-end"
    comf_payment = max(D(0), min(D(math.floor(income * front * D("0.75"))),
                                 math.floor(income * back * D("0.75")) - debts))
    rate = rates(term)[program]
    k = payment_per_dollar(program, down, term, rate, area["tax_pct"])
    price = max_payment / k
    loan_share = 1 - down / 100
    if program == "FHA" and price * loan_share > HIGH_BALANCE:
        raise ValueError(f"{s['id']}: FHA above the high-balance threshold; covered by prequal.fha-mip.spec.ts")

    capped = False
    limit = area["limits"].get(program)
    if limit is not None and price * loan_share > limit:
        # The loan limit binds: the price is the one whose base loan is the limit, and the
        # payment shown is that price's actual payment (not the DTI maximum).
        capped = True
        price = D(math.floor(D(limit) / loan_share))
        base = D(limit)
        fee, mi, _ = program_terms(program, down, term, base)
        max_payment = D(whole(payment(base * (1 + fee / 100), rate, term) + base * mi / 100 / 12
                              + price * (area["tax_pct"] + INSURANCE_PCT) / 100 / 12))
    if not capped:
        base = price * loan_share
    fee, mi, mi_label = program_terms(program, down, term, base)
    out = {
        "eligible": True, "rate": f"{rate:.3f}%", "binding": "loan-limit" if capped else binding,
        "maxHousing": int(max_payment), "housingPlusDebts": int(max_payment + debts),
        "frontDtiPct": str((max_payment / income * 100).quantize(D("0.01"))),
        "backDtiPct": str(((max_payment + debts) / income * 100).quantize(D("0.01"))),
        "maxPrice": str(price.quantize(D("0.01"))),
        "loanAmount": str(base.quantize(D("0.01"))),
        "downPayment": str((price * down / 100).quantize(D("0.01"))),
        "financedFee": str((base * fee / 100).quantize(D("0.01"))) if fee > 0 else None,
        "miLabel": mi_label,
        "miMonthly": str((base * mi / 100 / 12).quantize(D("0.01"))) if mi > 0 else None,
        "loanLimit": limit,
    }
    if not capped:
        out["comfortablePayment"] = int(comf_payment)
        out["comfortablePrice"] = str((comf_payment / k).quantize(D("0.01")))
    return out


def scenario(id, title, income, debts, downPct, term=30, area="Nashville/Davidson", skip=()):
    return {"id": id, "title": title, "income": income, "debts": debts, "downPct": downPct,
            "term": term, "area": area, "areaLabel": AREAS[area]["label"],
            "notAsserted": {p: why for p, why in skip}}


O5 = "VA loan limit under review (O-5: no county limit with full entitlement since 2020)"
SCENARIOS = [
    scenario("P1", "typical buyer: $8,000 income, $1,500 debts, 5% down (back-end binds)", 8000, 1500, "5"),
    scenario("P2", "no debts: $6,500 income, 10% down (front-end binds for some programs)", 6500, 0, "10"),
    scenario("P3", "15 years, $9,000 income, $600 debts, 20% down (USDA ineligible)", 9000, 600, "20", term=15),
    scenario("P4", "Anderson County taxes and limits: $7,000 income, $300 debts, 3.5% down",
             7000, 300, "3.5", area="Anderson County"),
    scenario("P5", "loan limit binds: $30,000 income, no debts, 20% down, Nashville", 30000, 0, "20",
             skip=[("VA", O5), ("FHA", "base loan above $726,200 at the limit: prequal.fha-mip.spec.ts")]),
    # Boundary value analysis: minimum down payment and the USDA income cap.
    scenario("BVA-2.99", "2.99% down: Conventional and FHA ineligible", 6000, 400, "2.99"),
    scenario("BVA-3", "3% down: Conventional eligible, FHA not", 6000, 400, "3"),
    scenario("BVA-3.49", "3.49% down: FHA still ineligible", 6000, 400, "3.49"),
    scenario("BVA-3.5", "3.5% down: FHA eligible", 6000, 400, "3.5"),
    scenario("USDA-9987", "income $9,987/mo ($119,844/yr): USDA eligible", 9987, 0, "0"),
    scenario("USDA-9988", "income $9,988/mo ($119,856/yr): over the USDA cap", 9988, 0, "0"),
]
# Conventional PMI tiers change the answer at 5, 10 and 20% down.
for d in ["4.99", "5", "9.99", "10", "19.99", "20"]:
    SCENARIOS.append(scenario(f"PMI-{d}", f"Conventional PMI tier edge: {d}% down", 7500, 500, d))


def build():
    out = []
    for s in SCENARIOS:
        expected = {p: result(p, s) for p in ["Conventional", "FHA", "VA", "USDA"]
                    if p not in s["notAsserted"]}
        out.append({**s, "expected": expected})
    return {"_generated_by": "tests/reference/prequal_expected.py (do not edit by hand)",
            "scenarios": out}


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "e2e" / "fixtures" / "prequal_expected.json"
    path.write_text(json.dumps(build(), indent=2) + "\n")
    print(f"wrote {path}")
