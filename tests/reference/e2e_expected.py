"""
Independent expected values for the calculator browser tests
(tests/e2e/calculator.*.spec.ts). Writes tests/e2e/fixtures/expected.json.

Run:  python3 tests/reference/e2e_expected.py
CI regenerates the file and fails if it differs from the committed copy, so the
JSON can never be hand-edited to make a test pass.

Nothing here imports or mirrors the JavaScript. Each rule cites where it comes from:

  P&I          level-payment annuity  P * i / (1 - (1 + i)^-n), i = rate/12, n = months; P/n at 0%.
  FHA          HUD Mortgagee Letter 2023-05, Appendix 1.0 (case numbers endorsed on or after
               2023-03-20), read 2026-11-25: UFMIP 1.75% of the base loan; annual MIP by term,
               base loan and LTV (FHA_MIP below). Minimum 3.5% down (HUD, 580+ credit score).
  VA           va.gov "VA funding fee and loan closing costs", effective 2023-04-07, read
               2026-11-25: first use 2.15 / 1.5 / 1.25%, after first use 3.3 / 1.5 / 1.25%
               (under 5% / 5% or more / 10% or more down); exempt (service-connected
               disability) 0%. No monthly mortgage insurance.
  USDA         1.00% upfront guarantee fee, 0.35% annual fee, 30-year fixed only. FY2026 fees
               confirmed by the owner (licensed MLO) on 2026-11-25; the USDA pages refused
               automated access, so no page was read.
  Conventional PMI tiers are the SITE'S OWN ASSUMPTION (the page says "PMI est. based on 740+
               FICO, <43% DTI"); there is no regulated rate. Used here as a stated input:
               under 5% down 0.52%, 5% to 9.99% 0.37%, 10% to 19.99% 0.27%, 20%+ none.
               Minimum 3% down (Fannie Mae / Freddie Mac 97% LTV programs).
  Monthly MI   annual rate x base loan / 12 (first-year level amount; the site's documented
               convention, a common simplification of the average-balance method).
  Escrow       taxes, insurance and HOA are typed into the page as fixed dollar amounts, so
               the site's default tax rate and insurance factor are never needed here.
  Display      whole dollars, half rounded away from zero (Intl.NumberFormat, en-US).
               A scenario whose cents land within $0.01 of .50 is REFUSED: a test there could
               pass or fail on floating-point noise.

Payment mode (A3): an independent price solver (bisection on the forward payment above,
               escrow scaled to each trial price), tolerance stated next to solve_price.
Loan limits (B6): Tennessee one-unit limits read from scripts/data (FHFA 2026, HUD CY2026).

Known defects: when the app is documented as wrong, a scenario can record BOTH the
correct value and the app's documented behavior under "knownDefect" (the test then
characterizes it). None are open for the calculator: D-5 and D-6 (FHA MIP by term and
loan size) were fixed on 2026-11-25 and now assert the HUD values directly.
"""
import json
import math
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
from pathlib import Path

getcontext().prec = 50
ONE_EIGHTH = D("0.125")

# HUD ML 2023-05 Appendix 1.0: (max_term_years, base_loan_limit) -> [(max_ltv, bps)]
HIGH_BALANCE = D("726200")
FHA_MIP = {
    "long_standard": [(D("90"), 50), (D("95"), 50), (D("100"), 55)],
    "long_high": [(D("90"), 70), (D("95"), 70), (D("100"), 75)],
    "short_standard": [(D("90"), 15), (D("100"), 40)],
    "short_high": [(D("78"), 15), (D("90"), 40), (D("100"), 65)],
}


def fha_annual_mip_pct(term, base_loan, ltv):
    key = ("short" if term <= 15 else "long") + ("_high" if base_loan > HIGH_BALANCE else "_standard")
    for max_ltv, bps in FHA_MIP[key]:
        if ltv <= max_ltv:
            return D(bps) / 100
    raise ValueError("LTV above 100%")


def va_fee_pct(usage, down_pct):
    if usage == "exempt":
        return D(0)
    d = D(down_pct)
    if d >= 10:
        return D("1.25")
    if d >= 5:
        return D("1.5")
    return D("2.15") if usage == "first" else D("3.3")


def conventional_pmi_pct(down_pct):
    d = D(down_pct)
    if d >= 20:
        return D(0)
    if d >= 10:
        return D("0.27")
    if d >= 5:
        return D("0.37")
    return D("0.52")


def payment(principal, annual_pct, years):
    n = years * 12
    if D(annual_pct) == 0:
        return D(principal) / n
    i = D(annual_pct) / 100 / 12
    return D(principal) * i / (1 - (1 + i) ** (-n))


def starting_rate(api_rate):
    """Documented rule (page disclaimer): round to the nearest 0.125%, then add 0.125%."""
    steps = (D(api_rate) / ONE_EIGHTH).quantize(D(1), rounding=ROUND_HALF_UP)
    return steps * ONE_EIGHTH + ONE_EIGHTH


class Ambiguous(Exception):
    pass


def dollars(x, where):
    x = D(x)
    cents = (x - x.to_integral_value(rounding="ROUND_FLOOR")) * 100
    if abs(cents - 50) < 1:
        raise Ambiguous(f"{where}: {x} is within $0.01 of a rounding boundary")
    whole = int(x.quantize(D(1), rounding=ROUND_HALF_UP))
    return f"${whole:,}"


def cents(x):
    """Exact dollars and cents, for documentation fields that tests do not assert."""
    return f"${D(x).quantize(D('0.01'), rounding=ROUND_HALF_UP):,}"


def pct_label(p):
    """How the page prints a rate inside a label, e.g. 0.5 -> '0.5', 2.15 -> '2.15'."""
    s = format(D(p).normalize(), "f")
    return s


def program_terms(program, price, down_pct, term, rate, va_usage="first"):
    """Loan structure for one program: an ineligible dict, or the numbers the payment
    is built from. Shared by program_result (price in) and solve_price (payment in)."""
    price, down_pct = D(price), D(down_pct)
    base = price - price * down_pct / 100
    ltv = base / price * 100

    if program == "Conventional":
        if down_pct < 3:
            return {"eligible": False, "reason": "Minimum 3% Down Required"}
        mi_pct, upfront, upfront_label = conventional_pmi_pct(down_pct), D(0), None
        mi_label = f"PMI ({pct_label(mi_pct)}%)" if mi_pct > 0 else None
    elif program == "FHA":
        if down_pct < D("3.5"):
            return {"eligible": False, "reason": "Minimum 3.5% Down Required"}
        mi_pct = fha_annual_mip_pct(term, base, ltv)
        upfront, upfront_label = base * D("0.0175"), "UFMIP (1.75%)"
        mi_label = f"MIP ({pct_label(mi_pct)}%)"
    elif program == "VA":
        fee = va_fee_pct(va_usage, down_pct)
        mi_pct, upfront = D(0), base * fee / 100
        upfront_label = f"Funding Fee ({pct_label(fee)}%)" if fee > 0 else None
        mi_label = None
    elif program == "USDA":
        if term != 30:
            return {"eligible": False, "reason": "USDA 30-Year Only"}
        mi_pct, upfront, upfront_label = D("0.35"), base * D("0.01"), "Guarantee Fee (1.00%)"
        mi_label = "Annual Fee (0.35%)"
    else:
        raise ValueError(program)

    loan = base + upfront
    return {"eligible": True, "base": base, "upfront": upfront, "upfront_label": upfront_label,
            "loan": loan, "pi": payment(loan, rate, term), "mi": base * mi_pct / 100 / 12,
            "mi_label": mi_label}


def program_result(program, s):
    term, rate = s["term"], D(s["rates"][program])
    t = program_terms(program, s["price"], s["downPct"], term, rate, s.get("vaUsage", "first"))
    if not t["eligible"]:
        return t
    escrow = D(s["taxes"]) + D(s["insurance"]) + D(s.get("hoa", 0))
    out = {"rate": f"{rate:.3f}"}
    base, upfront, loan, pi, mi = t["base"], t["upfront"], t["loan"], t["pi"], t["mi"]
    mi_label, upfront_label = t["mi_label"], t["upfront_label"]
    total = pi + mi + escrow
    where = f"{s['id']} {program}"
    ambiguous = []

    def secondary(name, value):
        """Breakdown lines: a value on a rounding boundary is recorded as ambiguous
        (tests skip it) instead of guessing which way JavaScript's float lands."""
        try:
            return dollars(value, f"{where} {name}")
        except Ambiguous:
            ambiguous.append(name)
            return None

    out.update({
        "eligible": True,
        "baseLoan": secondary("baseLoan", base),
        "totalLoan": secondary("totalLoan", loan),
        "pi": secondary("pi", pi),
        "mi": secondary("mi", mi) if mi > 0 else None,
        "miLabel": mi_label,
        "upfront": secondary("upfront", upfront) if upfront > 0 else None,
        "upfrontLabel": upfront_label,
        "total": dollars(total, where + " total"),  # the headline number: never ambiguous
        "ambiguous": ambiguous,
    })
    return out


# Rates the calculator starts with when /api/rates answers with tests/e2e/fixtures/rates.json
FIXTURE_API = {"Conventional30": "6.41", "Conventional15": "5.62", "FHA": "6.10", "VA": "5.95"}
FIXTURE_RATES_30 = {
    "Conventional": starting_rate(FIXTURE_API["Conventional30"]),
    "FHA": starting_rate(FIXTURE_API["FHA"]),
    "VA": starting_rate(FIXTURE_API["VA"]),
    "USDA": starting_rate(FIXTURE_API["FHA"]),  # owner's rule: USDA always follows FHA
}

ESCROW = {"taxes": 300, "insurance": 100}


def scenario(id, title, price, downPct, term=30, rates=None, vaUsage="first", **extra):
    return {"id": id, "title": title, "price": price, "downPct": downPct, "term": term,
            "rates": {k: str(v) for k, v in (rates or FIXTURE_RATES_30).items()},
            "vaUsage": vaUsage, **ESCROW, **extra}


SCENARIOS = [
    scenario("A1", "defaults: $350,000, 3.5% down, 30 years, fixture rates", 350000, "3.5"),
    scenario("A2", "link with settings: $400,000, 10% down, 15 years, FHA at 6%", 400000, "10", term=15,
             rates={"Conventional": starting_rate(FIXTURE_API["Conventional15"]), "FHA": "6",
                    "VA": FIXTURE_RATES_30["VA"], "USDA": FIXTURE_RATES_30["USDA"]},
             url="/calculator?price=400000&down=10&term=15&program=FHA&rate=6&tax=300&insurance=100"),
    scenario("A4", "0% interest: P&I is the loan divided by 360", 360000, "20",
             rates={"Conventional": "0", "FHA": "0", "VA": "0", "USDA": "0"}),
    scenario("D6", "high-balance FHA: $900,000, 10% down (base loan $810,000)", 900000, "10"),
    # FHA MIP boundaries (HUD ML 2023-05): base loan threshold and the 15-year LTV bands.
    scenario("FHA-base-726200", "base loan exactly $726,200 (20% down on $907,750)", 907750, "20"),
    scenario("FHA-base-726201", "base loan $726,201.60 (20% down on $907,752)", 907752, "20"),
    scenario("FHA-15y-9.99", "15 years, 9.99% down on $400,000 (LTV over 90%)", 400000, "9.99", term=15),
    scenario("FHA-15y-10", "15 years, 10% down on $400,000 (LTV exactly 90%)", 400000, "10", term=15),
    scenario("FHA-15y-hb-21.99", "15 years, high balance, 21.99% down on $998,000", 998000, "21.99", term=15),
    scenario("FHA-15y-hb-22", "15 years, high balance, 22% down on $998,000 (LTV exactly 78%)", 998000, "22", term=15),
]
# Boundary value analysis on the down payment, one scenario per edge, both sides.
for d in ["2.99", "3", "3.49", "3.5", "4.99", "5", "9.99", "10", "19.99", "20"]:
    SCENARIOS.append(scenario(f"BVA-{d}", f"down payment {d}% on $400,000", 400000, d))
for usage in ["first", "subsequent", "exempt"]:
    SCENARIOS.append(scenario(f"VA-{usage}", f"VA {usage} use, 0% down, $400,000", 400000, "0", vaUsage=usage))



# ---------------------------------------------------------------------------
# Payment mode (A3): "Start with a payment" solves for the purchase price.
#
# Independent solver: bisection in exact decimals on the forward payment above,
# with taxes and insurance scaled to each trial price. The page holds the down
# payment as a percent and recomputes escrow from the price (whole dollars,
# half up), so the reference does the same with the SITE'S OWN escrow
# assumptions, used here as stated inputs (like the PMI tiers):
#   property tax  Nashville/Davidson 0.95% a year (the page's default location)
#   insurance     0.35% of the price a year
#
# Tolerance: the page stops its search once the payment is within $1.00 of the
# target, then rounds the price to the nearest $1,000. So the page's price can
# be ANY price whose payment is within target +/- $1. The reference finds both
# ends of that band and accepts a scenario only if the whole band (plus $1 of
# slack for floating point) rounds to the same $1,000; otherwise the program is
# recorded as ambiguous (null) and the test skips it.
# ---------------------------------------------------------------------------
NASHVILLE_TAX_PCT = D("0.95")
INSURANCE_RATE = D("0.0035")
SOLVER_TOLERANCE = D(1)
SOLVER_BOUNDS = (D(25000), D(10000000))


def half_up(x):
    return x.quantize(D(1), rounding=ROUND_HALF_UP)


def price_scaled_escrow(price, where=None):
    """Monthly tax and insurance for a price, whole dollars. With `where`, a value
    exactly on .50 is refused (JavaScript's float could land either side)."""
    taxes = D(price) * NASHVILLE_TAX_PCT / 100 / 12
    insurance = D(price) * INSURANCE_RATE / 12
    if where:
        for name, v in (("taxes", taxes), ("insurance", insurance)):
            if abs((v - v.to_integral_value(rounding="ROUND_FLOOR")) - D("0.5")) < D("0.0001"):
                raise Ambiguous(f"{where}: {name} {v} is on a rounding boundary")
    return half_up(taxes), half_up(insurance)


def total_at(program, price, pm, where=None):
    t = program_terms(program, price, pm["downPct"], pm["term"], D(pm["rates"][program]), pm["vaUsage"])
    if not t["eligible"]:
        return None
    taxes, insurance = price_scaled_escrow(price, where)
    return t["pi"] + t["mi"] + taxes + insurance


def round_to_thousand(x):
    return int((D(x) / 1000).quantize(D(1), rounding=ROUND_HALF_UP)) * 1000


def solve_price(program, pm):
    target = D(pm["target"])
    lo, hi = SOLVER_BOUNDS

    def edge(goal, want_first_at_or_above):
        # Payment never falls as the price rises, so bisection finds the edge.
        a, b = lo, hi
        while b - a > D("0.001"):
            mid = (a + b) / 2
            pay = total_at(program, mid, pm)
            if (pay >= goal) if want_first_at_or_above else (pay > goal):
                b = mid
            else:
                a = mid
        return a, b

    assert total_at(program, lo, pm) < target - SOLVER_TOLERANCE, f"{program}: target below the floor"
    assert total_at(program, hi, pm) > target + SOLVER_TOLERANCE, f"{program}: target above the cap"
    band_low = edge(target - SOLVER_TOLERANCE, True)[1]   # first price paying >= target - $1
    band_high = edge(target + SOLVER_TOLERANCE, False)[0]  # last price paying <= target + $1
    candidates = {round_to_thousand(band_low - 1), round_to_thousand(band_high + 1)}
    if len(candidates) != 1:
        return {"price": None, "band": [cents(band_low), cents(band_high)], "ambiguous": True}
    price = candidates.pop()
    try:
        total = dollars(total_at(program, price, pm, where=f"payment mode {program} at {price}"),
                        f"payment mode {program} total")
    except Ambiguous:
        return {"price": None, "band": [cents(band_low), cents(band_high)], "ambiguous": True}
    return {"price": price, "priceText": f"${price:,}", "total": total,
            "band": [cents(band_low), cents(band_high)], "ambiguous": False}


PAYMENT_MODE = {
    "downPct": "3.5", "term": 30, "vaUsage": "first",
    "rates": {k: str(v) for k, v in FIXTURE_RATES_30.items()},
    # The program the test selects before switching modes: the page solves the
    # shared price for the selected program.
    "primary": "FHA",
}


# 2,500 is the page's default target (the plan's scenario). At 2,500 the VA and
# USDA prices sit on a $500 rounding edge, so they are not asserted there; 3,050
# is a typed target where all four programs are unambiguous, and also proves the
# typed value is used.
PAYMENT_TARGETS = [2500, 3050]


def build_payment_mode(target):
    pm = {**PAYMENT_MODE, "target": target}
    programs = {p: solve_price(p, pm) for p in ["Conventional", "FHA", "VA", "USDA"]}
    primary = programs[pm["primary"]]
    assert not primary["ambiguous"], "choose a primary program whose solved price is unambiguous"
    price = primary["price"]
    taxes, insurance = price_scaled_escrow(price, where="price mode after switching back")
    back = {"homePrice": f"{price:,}", "taxes": str(taxes), "insurance": str(insurance), "totals": {}}
    for p in programs:
        back["totals"][p] = dollars(total_at(p, price, pm, where=f"price mode {p}"), f"price mode {p}")
    return {**pm, "solverTolerance": "payment within $1.00 of the target, then price rounded to the nearest $1,000",
            "escrowAssumptions": {"taxPct": str(NASHVILLE_TAX_PCT), "insuranceRate": str(INSURANCE_RATE)},
            "programs": programs, "afterSwitchBack": back}


# ---------------------------------------------------------------------------
# Loan limits (B6). Tennessee only, read straight from the government extracts
# in scripts/data (see scripts/data/README.md for the source URLs and dates):
#   conforming  FHFA 2026 Conforming Loan Limits, one unit (fhfa_cll_2026_tn.csv)
#   FHA         HUD CY2026 FHA Forward Limits, one unit (hud_fha_forward_2026_tn.csv)
# Other states' limits in src/data/taxRates.js are known to be stale (D-10) and are
# not used. VA has had no county limit for full entitlement since 2020 (O-5), so no
# VA value is asserted.
# ---------------------------------------------------------------------------
DATA = Path(__file__).resolve().parents[2] / "scripts" / "data"
# The page's location names for these counties -> FIPS county code.
TN_COUNTIES = {"Nashville/Davidson": "037", "Knoxville/Knox": "093", "Maury County": "119",
               "Robertson County": "147"}


def tn_limits():
    import csv
    conforming, fha = {}, {}
    with open(DATA / "fhfa_cll_2027_tn.csv", newline="") as f:
        for row in csv.DictReader(f):
            conforming[row["FIPS County Code"]] = int(row["One-Unit Limit"])
    with open(DATA / "hud_fha_forward_2027_tn.csv", newline="") as f:
        for row in csv.DictReader(f):
            fha[row["county_fips"]] = int(row["limit_1unit"])
    return {name: {"Conventional": conforming[c], "FHA": fha[c]} for name, c in TN_COUNTIES.items()}


def limit_case(id, title, metro, price, down_amt, limits):
    base = price - down_amt
    out = {}
    for program in ["Conventional", "FHA"]:
        limit = limits[metro][program]
        over = base > limit
        out[program] = {"over": over, "limit": f"${limit:,}", "loan": f"${base:,}"}
        if over:
            out[program]["neededDown"] = f"${price - limit:,}"
    return {"id": id, "title": title, "metro": metro, "price": price, "downAmt": down_amt, "expected": out}


def build_loan_limits():
    limits = tn_limits()
    d = limits["Nashville/Davidson"]
    assert d == {"Conventional": 1086750, "FHA": 1086750}, d  # FHFA 2027 and HUD CY2027, Nashville MSA
    # T-3: the price is derived from the limit so the down payment stays at or
    # above 5%. A fixed price left too little down once the limit rose, and the
    # cards then showed the minimum-down message instead of the limit check.
    price = math.ceil(d["Conventional"] / D("0.95") / 10000) * 10000
    assert (price - d["Conventional"]) / D(price) >= D("0.05"), price
    cases = [
        limit_case("davidson-at-limit", "base loan exactly the Davidson limit", "Nashville/Davidson",
                   price, price - d["Conventional"], limits),
        limit_case("davidson-over-by-1", "base loan $1 over the Davidson limit", "Nashville/Davidson",
                   price, price - d["Conventional"] - 1, limits),
        limit_case("knox-fha-over", "Knox: over the FHA limit, under the conforming limit", "Knoxville/Knox",
                   700000, 70000, limits),
        # Maury and Robertson are in the Nashville MSA (CBSA 34980) in both files.
        limit_case("maury-nashville-msa", "Maury County, base loan between the default and Nashville MSA limits",
                   "Maury County", 1000000, 100000, limits),
        limit_case("robertson-nashville-msa", "Robertson County, same loan", "Robertson County",
                   1000000, 100000, limits),
    ]
    return {"limits": limits, "cases": cases}

def build():
    out = []
    for s in SCENARIOS:
        programs = {p: program_result(p, s) for p in ["Conventional", "FHA", "VA", "USDA"]}
        out.append({**s, "expected": programs})
    return {"_generated_by": "tests/reference/e2e_expected.py (do not edit by hand)", "scenarios": out,
            "paymentMode": {str(t): build_payment_mode(t) for t in PAYMENT_TARGETS}, "loanLimits": build_loan_limits()}


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "e2e" / "fixtures" / "expected.json"
    path.write_text(json.dumps(build(), indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {path.relative_to(Path.cwd()) if path.is_relative_to(Path.cwd()) else path}")
