"""
Independent Python reference for the Geek Log quote engine, written to
tests/reference/quote_engine_expected.json.

Written from tests/reference/quote_engine_spec.md only (engine version 1.5.0).
It does not read or import the JavaScript engine
(src/components/geeklog/quotes/quoteEngine.js); the two are meant to agree
because they follow the same written rules, not because one copies the other.

Inputs come from tests/reference/quote_engine_scenarios.json. Every money value
is integer cents. All money and rate math uses decimal.Decimal at 50 digits:
  - "round" is half away from zero to a whole cent.
  - "floor to dollar" is the largest multiple of 100 cents not above the value.
  - APR is solved by bisection on the monthly rate to better than 1e-12, then
    the annual percent is rounded half away from zero to 3 decimals.

Run from the repo root:  python3 tests/reference/quote_engine_reference.py
(Add --check to compare against the existing JSON without rewriting it.)
"""
import argparse
import json
import os
import sys
from decimal import Decimal as D, ROUND_HALF_UP, ROUND_FLOOR, getcontext

getcontext().prec = 50

HERE = os.path.dirname(os.path.abspath(__file__))
SCENARIOS = os.path.join(HERE, "quote_engine_scenarios.json")
EXPECTED = os.path.join(HERE, "quote_engine_expected.json")
ENGINE_VERSION = "1.5.0"

HUNDRED = D(100)
TWELVE = D(12)


def rnd(x):
    """Round half away from zero to a whole cent (x is in cents)."""
    x = D(x)
    sign = -1 if x < 0 else 1
    return sign * int(abs(x).quantize(D(1), rounding=ROUND_HALF_UP))


def floor_dollar(x):
    """Largest whole-dollar amount (multiple of 100 cents) not above x."""
    return int((D(x) / HUNDRED).to_integral_value(rounding=ROUND_FLOOR)) * 100


def payment(p0, r, n):
    if r == 0:
        return rnd(D(p0) / n)
    return rnd(D(p0) * r / (1 - (1 + r) ** (-n)))


def amortize_balances(p0, r, n):
    """Beginning balances b_1..b_n in cents (spec step 5)."""
    pay = payment(p0, r, n)
    balances = []
    b = int(p0)
    for _ in range(n):
        balances.append(b)
        interest = rnd(D(b) * r)
        b = b - (pay - interest)
    return balances


def yearly_avg_mi(p0, r, n, factor_pct, months):
    """FHA/USDA method: one level amount per loan year from average balance."""
    balances = amortize_balances(p0, r, n)
    out = []
    for k in range(n):
        if k >= months:
            out.append(0)
            continue
        y = k // 12
        year_bal = balances[12 * y: 12 * y + 12]
        avg = D(sum(year_bal)) / TWELVE
        out.append(rnd(avg * D(str(factor_pct)) / HUNDRED / TWELVE))
    return out


def solve_apr(amount_financed, payments):
    """Bisection on monthly rate i: sum payment_k / (1+i)^k = amountFinanced."""
    target = D(amount_financed)

    def pv(i):
        v = D(1) / (1 + i)
        disc = D(1)
        total = D(0)
        for p in payments:
            disc *= v
            total += D(p) * disc
        return total

    lo, hi = D(0), D(1)
    # pv is decreasing in i; widen hi if needed (not expected for real loans).
    while pv(hi) > target:
        hi *= 2
    tol = D("1e-16")
    while hi - lo > tol:
        mid = (lo + hi) / 2
        if pv(mid) > target:
            lo = mid
        else:
            hi = mid
    i = (lo + hi) / 2
    annual = i * TWELVE * HUNDRED
    return annual.quantize(D("0.001"), rounding=ROUND_HALF_UP)


def compute(inp):
    program = inp["program"]
    n = int(inp["termYears"]) * 12
    rate_pct = D(str(inp["ratePct"]))
    r = rate_pct / HUNDRED / TWELVE
    sales = int(inp["salesPrice"])
    # 1 (1.2.0: the down payment may be typed in dollars)
    if inp.get("downPaymentMode") == "amount":
        down = min(max(0, int(inp.get("downPaymentAmount", 0))), sales)
        dp_pct = D(down) / D(sales) * HUNDRED if sales > 0 else D(0)
    else:
        dp_pct = D(str(inp["downPaymentPct"]))
        down = rnd(D(sales) * dp_pct / HUNDRED)
    base_loan = floor_dollar(sales - down)

    # 2
    if program == "FHA":
        upfront = rnd(D(base_loan) * D("1.75") / HUNDRED)
    elif program == "VA":
        if inp["vaExempt"]:
            va_rate = D(0)
        elif dp_pct >= 10:
            va_rate = D("1.25")
        elif dp_pct >= 5:
            va_rate = D("1.5")
        elif inp["vaUse"] == "first":
            va_rate = D("2.15")
        else:
            va_rate = D("3.3")
        upfront = rnd(D(base_loan) * va_rate / HUNDRED)
    elif program == "USDA":
        upfront = rnd(D(base_loan) * D("1.00") / HUNDRED)
    else:
        upfront = 0
    upfront_fin = floor_dollar(upfront) if inp["financeUpfront"] else 0
    upfront_cash = upfront - upfront_fin

    # 3
    total_loan = base_loan + upfront_fin

    # 4
    pi = payment(total_loan, r, n)

    # 6
    if program == "FHA":
        months = 132 if D(base_loan) / D(sales) <= D("0.90") else n
        mi = yearly_avg_mi(base_loan, r, n, inp["fhaAnnualMipPct"], months)
    elif program == "USDA":
        mi = yearly_avg_mi(total_loan, r, n, "0.35", n)
    elif program == "Conventional":
        level = rnd(D(base_loan) * D(str(inp["convMiFactorPct"])) / HUNDRED / TWELVE)
        threshold = D("0.78") * D(sales)
        mi = [level if D(b) > threshold else 0 for b in amortize_balances(total_loan, r, n)]
    else:
        mi = [0] * n
    monthly_mi = mi[0]
    mi_months = sum(1 for m in mi if m > 0)

    # 1.2.0 buydown
    steps = {"2-1": [2, 1], "3-2-1": [3, 2, 1]}.get(inp.get("buydown", "none"), [])
    buyer_paid = inp.get("buydownPaidBy", "seller") == "buyer"
    year_pi = [payment(total_loan, (rate_pct - D(s)) / HUNDRED / TWELVE, n) for s in steps]
    buydown_cost = sum((pi - p) * 12 for p in year_pi)

    # 7
    per_diem = rnd(D(total_loan) * rate_pct / HUNDRED / D(365))
    prepaid_interest = per_diem * int(inp["interestDays"])

    # 8
    ins_m, tax_m, hoa_m = int(inp["insuranceMonthly"]), int(inp["taxMonthly"]), int(inp["hoaMonthly"])
    ins_pre = ins_m * int(inp["insurancePrepaidMonths"])
    ins_res = ins_m * int(inp["insuranceReserveMonths"])
    tax_pre = tax_m * int(inp["taxPrepaidMonths"])
    tax_res = tax_m * int(inp["taxReserveMonths"])
    agg = int(inp["aggregateAdjustment"])
    prepaids = prepaid_interest + ins_pre + ins_res + tax_pre + tax_res + agg

    # 9
    closing = sum(int(f["amount"]) for f in inp["fees"]) + buydown_cost

    # 10-15
    A = sales
    B = int(inp["improvements"])
    C = int(inp["land"])
    Dl = int(inp["refinancePayoff"])
    E = int(inp["debtsPaidOff"])
    F = closing + prepaids + upfront
    G = rnd(D(total_loan) * D(str(inp["pointsPct"])) / HUNDRED)
    H = A + B + C + Dl + E + F + G
    I = total_loan
    J = int(inp["otherNewLoans"])
    K = I + J
    # 1.4.0: L is everything the seller pays
    seller_paid_fees = sum(int(f["amount"]) for f in inp["fees"] if f["sellerPaid"]) + (0 if buyer_paid else buydown_cost)
    seller_points = G if inp.get("pointsSellerPaid") and G > 0 else 0
    L = int(inp["sellerCredit"]) + seller_paid_fees + seller_points
    # 1.3.0: the lender credit may be typed as a percent of the total loan
    if inp.get("lenderCreditMode") == "pct":
        lender_credit = rnd(D(total_loan) * D(str(inp.get("lenderCreditPct", 0))) / HUNDRED)
    else:
        lender_credit = int(inp["lenderCredit"])
    M = lender_credit + int(inp["earnestMoney"]) + sum(int(c["amount"]) for c in inp["customCredits"])
    N = L + M
    cash_to_close = H - K - N

    # 16
    monthly_payment = pi + monthly_mi + ins_m + tax_m + hoa_m

    # 17
    pfc = upfront + prepaid_interest + (G - seller_points) + sum(
        int(f["amount"]) for f in inp["fees"] if f["financeCharge"] and not f["sellerPaid"]
    )
    stream = [pi + m for m in mi]
    if steps and buyer_paid:
        pfc += buydown_cost
        for k in range(len(steps) * 12):
            stream[k] = year_pi[k // 12] + mi[k]
    amount_financed = total_loan - pfc

    # 1.4.0: the most credit the costs and the interested party limit allow
    credits_can_pay = F + G - upfront_fin
    # 1.5.0: other credits are lender credits (default) or earnest money;
    # only lender credits count toward the costs cap and the IPC limit
    custom_lender = sum(int(c["amount"]) for c in inp["customCredits"] if c.get("kind", "lender") != "earnest")
    other_credits = lender_credit + custom_lender
    if program == "Conventional":
        ltv = D(base_loan) / D(sales)
        ipc_pct = 3 if ltv > D("0.90") else 6 if ltv > D("0.75") else 9
    elif program == "VA":
        ipc_pct = 4
    else:
        ipc_pct = 6
    ipc_limit = (sales * ipc_pct) // 100
    if program == "VA":
        ipc_limit += closing - buydown_cost
    max_seller_credit = max(0, min(credits_can_pay - other_credits, ipc_limit - custom_lender) - seller_paid_fees - seller_points)
    ipc_credits = L + custom_lender
    apr = solve_apr(amount_financed, stream)

    return {
        "baseLoan": base_loan,
        "upfrontMi": upfront,
        "upfrontMiFinanced": upfront_fin,
        "upfrontMiCash": upfront_cash,
        "totalLoan": total_loan,
        "pi": pi,
        "miByMonth": mi,
        "monthlyMi": monthly_mi,
        "miMonths": mi_months,
        "monthlyPayment": monthly_payment,
        "perDiem": per_diem,
        "prepaidInterest": prepaid_interest,
        "insurancePrepaid": ins_pre,
        "insuranceReserve": ins_res,
        "taxPrepaid": tax_pre,
        "taxReserve": tax_res,
        "aggregateAdjustment": agg,
        "prepaidsSubtotal": prepaids,
        "closingCostsSubtotal": closing,
        "lines": {"A": A, "B": B, "C": C, "D": Dl, "E": E, "F": F, "G": G,
                  "H": H, "I": I, "J": J, "K": K, "L": L, "M": M, "N": N},
        "cashToClose": cash_to_close,
        "prepaidFinanceCharges": pfc,
        "amountFinanced": amount_financed,
        "apr": float(apr),
        "buydownCost": buydown_cost,
        "lenderCredit": lender_credit,
        "sellerPaidPoints": seller_points,
        "creditsCanPay": credits_can_pay,
        "maxSellerCredit": max_seller_credit,
        "ipcCredits": ipc_credits,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--check", action="store_true", help="compare with the existing JSON, do not write")
    args = ap.parse_args()

    with open(SCENARIOS) as fh:
        scenarios = json.load(fh)
    if scenarios.get("engineVersion") != ENGINE_VERSION:
        sys.exit(f"scenarios engineVersion {scenarios.get('engineVersion')} != {ENGINE_VERSION}")

    out = {
        "engineVersion": ENGINE_VERSION,
        "generatedBy": "tests/reference/quote_engine_reference.py",
        "results": {s["id"]: compute(s["inputs"]) for s in scenarios["scenarios"]},
    }

    if args.check:
        with open(EXPECTED) as fh:
            existing = json.load(fh)
        if existing != out:
            sys.exit("quote_engine_expected.json is out of date; rerun without --check")
        print("quote_engine_expected.json matches")
        return

    with open(EXPECTED, "w") as fh:
        json.dump(out, fh, indent=1)
        fh.write("\n")
    print(f"wrote {os.path.relpath(EXPECTED, os.getcwd())}")


if __name__ == "__main__":
    main()
