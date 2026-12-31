# Quote Engine spec (engine version 1.4.0)

The rules the Geek Log quote engine implements. The JS engine
(src/components/geeklog/quotes/quoteEngine.js) and the independent Python
reference (tests/reference/quote_engine_reference.py) are both written from
this file. Neither is derived from the other.

## Units

- Every money value is an integer number of cents.
- Percents are plain decimal numbers: 5.5 means 5.5 percent.
- "round" means round half away from zero to a whole cent.
- "floor to dollar" means the largest whole-dollar amount (multiple of 100
  cents) that does not exceed the value.

## Inputs (one option)

| Field | Type | Meaning |
|---|---|---|
| program | "Conventional", "FHA", "VA", "USDA" | |
| termYears | int | n = termYears x 12 payments |
| ratePct | number | note rate |
| salesPrice | cents | line A |
| downPaymentPct | number | |
| pointsPct | number | discount points, percent of total loan |
| improvements | cents | line B |
| land | cents | line C |
| refinancePayoff | cents | line D (hidden in v1, still summed) |
| debtsPaidOff | cents | line E |
| otherNewLoans | cents | line J |
| fhaAnnualMipPct | number | FHA only |
| convMiFactorPct | number | Conventional only, annual MI factor |
| vaUse | "first" or "subsequent" | VA only |
| vaExempt | bool | VA only |
| financeUpfront | bool | finance the upfront MI, funding fee or guarantee fee |
| interestDays | int | days of prepaid interest |
| insuranceMonthly, taxMonthly, hoaMonthly | cents | |
| insurancePrepaidMonths, insuranceReserveMonths, taxPrepaidMonths, taxReserveMonths | int | |
| aggregateAdjustment | cents, may be negative | |
| fees | list of { name, section, line, amount (cents), sellerPaid (bool), financeCharge (bool) } | section and line are labels (worksheet series 800, 1100, 1200, 1300 and a line number); every fee counts in the closing costs subtotal whatever its section |
| sellerCredit, lenderCredit, earnestMoney | cents | |
| customCredits | list of { name, amount (cents) } | |

## Calculation, in order

1. down = round(salesPrice x downPaymentPct / 100).
   baseLoan = floor to dollar(salesPrice - down).
2. Upfront fee on the base loan:
   - FHA: upfrontMi = round(baseLoan x 1.75 / 100).
   - VA: rate = 0 if vaExempt; else if downPaymentPct >= 10: 1.25; else if
     downPaymentPct >= 5: 1.5; else first use 2.15, subsequent use 3.3.
     upfrontMi = round(baseLoan x rate / 100).
   - USDA: upfrontMi = round(baseLoan x 1.00 / 100).
   - Conventional: 0.
   upfrontMiFinanced = floor to dollar(upfrontMi) when financeUpfront, else 0.
   upfrontMiCash = upfrontMi - upfrontMiFinanced.
3. totalLoan = baseLoan + upfrontMiFinanced. Line I = totalLoan.
4. Monthly rate r = ratePct / 100 / 12. pi = round(P x r / (1 - (1 + r)^-n))
   with P = totalLoan (if r = 0, round(P / n)).
5. Scheduled amortization of a principal P0 at the note rate (used below):
   payment = round(P0 x r / (1 - (1 + r)^-n)). Month k = 1..n has a beginning
   balance b_k; b_1 = P0; interest_k = round(b_k x r);
   b_(k+1) = b_k - (payment - interest_k). Balances are cents.
6. Monthly mortgage insurance, as a list of n monthly amounts (miByMonth):
   - FHA: amortize the BASE loan (step 5, P0 = baseLoan). For loan year y
     (months 12y-11 .. 12y), avg_y = (sum of the 12 beginning balances) / 12;
     mi_y = round(avg_y x fhaAnnualMipPct / 100 / 12). Every month of year y
     gets mi_y. Duration: if baseLoan / salesPrice <= 0.90 then the first 132
     months, otherwise all n months. Months after the duration get 0.
   - USDA: same method with P0 = totalLoan and factor 0.35, all n months.
   - Conventional: level = round(baseLoan x convMiFactorPct / 100 / 12).
     Amortize totalLoan (step 5). Month k is charged `level` while its
     beginning balance b_k > 0.78 x salesPrice, else 0.
   - VA: 0 every month.
   monthlyMi = miByMonth[0]. miMonths = count of months with MI > 0.
7. perDiem = round(totalLoan x ratePct / 100 / 365).
   prepaidInterest = perDiem x interestDays.
8. insurancePrepaid = insuranceMonthly x insurancePrepaidMonths.
   insuranceReserve = insuranceMonthly x insuranceReserveMonths.
   taxPrepaid = taxMonthly x taxPrepaidMonths.
   taxReserve = taxMonthly x taxReserveMonths.
   prepaidsSubtotal = prepaidInterest + insurancePrepaid + insuranceReserve
   + taxPrepaid + taxReserve + aggregateAdjustment.
9. closingCostsSubtotal = sum of all fee amounts, seller-paid included.
10. F = closingCostsSubtotal + prepaidsSubtotal + upfrontMi (the full
    upfront amount, financed part included).
11. G = round(totalLoan x pointsPct / 100). Points appear only in G.
12. H = A + B + C + D + E + F + G.
13. K = I + J.
14. L = sellerCredit. M = lenderCredit + earnestMoney + sum(customCredits).
    N = L + M.
15. cashToClose = H - K - N.
16. monthlyPayment = pi + monthlyMi + insuranceMonthly + taxMonthly + hoaMonthly.
17. APR.
    prepaidFinanceCharges = upfrontMi + prepaidInterest + G + sum of fee
    amounts where financeCharge is true and sellerPaid is false.
    amountFinanced = totalLoan - prepaidFinanceCharges.
    Payment stream: month k = 1..n pays pi + miByMonth[k-1].
    Find the monthly rate i where sum over k of payment_k / (1 + i)^k equals
    amountFinanced. apr = round(i x 12 x 100, 3 decimals), half away from zero.

## Outputs

baseLoan, upfrontMi, upfrontMiFinanced, upfrontMiCash, totalLoan, pi,
miByMonth (list of n), monthlyMi, miMonths, monthlyPayment, perDiem,
prepaidInterest, insurancePrepaid, insuranceReserve, taxPrepaid, taxReserve,
aggregateAdjustment, prepaidsSubtotal, closingCostsSubtotal, lines A through N
(cents), cashToClose, prepaidFinanceCharges, amountFinanced, apr.

## Changes in 1.1.0 (2026-12-27, owner decisions)

No calculation above changed; every figure for every scenario is the same as
in 1.0.0. What changed:

- Fee sections are the owner's worksheet series (800, 1100, 1200, 1300) and
  each fee may carry a line number. Fees saved with 1.0.0 section names are
  read as: lender and services 800, title 1100, government 1200, other 1300.
- Interested party contribution (seller credit, line L) over the program
  limit is a blocking error for FHA, USDA and Conventional, and a warning for
  VA. Limits: FHA and USDA 6% of price; Conventional 3% when baseLoan / price
  is over 0.90, 6% when over 0.75, otherwise 9%; VA closingCostsSubtotal plus
  4% of price. Each percent of price is floored to the cent.
- Blocking errors for eligibility, as the Cash to Close tool: down payment
  below 3% (Conventional) or 3.5% (FHA), and USDA on any term but 30 years.
- Defaults for a new quote (fees, insurance, taxes, interest days, tax
  reserve months) come from the Cash to Close rules in src/data/closingCosts.js.
  They are inputs, not engine rules, so the reference does not model them;
  tests/quoteDefaults.test.mjs checks them against the Cash to Close page.

## Changes in 1.2.0 (2026-12-28, owner decisions)

Every 1.1.0 scenario gives the same figures. New inputs, all optional:

| Field | Type | Meaning |
|---|---|---|
| downPaymentMode | "pct" (default) or "amount" | which down payment field was typed |
| downPaymentAmount | cents | used when downPaymentMode is "amount" |
| buydown | "none" (default), "2-1", "3-2-1" | temporary buydown |
| buydownPaidBy | "seller" (default) or "buyer" | |

Down payment:
- When downPaymentMode is "amount": down = downPaymentAmount, limited to 0
  through salesPrice. downPaymentPct is replaced everywhere it is used (VA
  funding fee tier, the program minimum check) by down / salesPrice x 100.
  baseLoan = floor to dollar(salesPrice - down) as before.

Buydown (steps: 2-1 is [2, 1]; 3-2-1 is [3, 2, 1], in percentage points):
- For year y = 1..len(steps): rate_y = ratePct - steps[y-1];
  pi_y = the step 4 payment on totalLoan at rate_y over the full n months.
  cost_y = (pi - pi_y) x 12. buydownCost = sum of cost_y.
- buydownCost is a 1300 charge: it is added to closingCostsSubtotal (so to F).
- Seller-paid: line L = sellerCredit + buydownCost (the seller credit pays it,
  so it counts toward the interested party limit). For VA, the closing cost
  part of the limit is closingCostsSubtotal - buydownCost (a buydown is a
  concession inside the 4%).
- Buyer-paid: line L = sellerCredit.
- APR, per Reg Z commentary 1026.17(c)(1):
  - Seller-paid (comment 3.ii, a separate agreement not in the note): no
    change. The buydown is not a finance charge and the payment stream is the
    note-rate stream.
  - Buyer-paid (comment 4): buydownCost is added to prepaidFinanceCharges, and
    for months k in year y <= len(steps) the payment is pi_y + miByMonth[k-1]
    instead of pi + miByMonth[k-1]. Mortgage insurance is unchanged.
- Output buydownCost (0 when there is no buydown).

## Changes in 1.3.0 (2026-12-29, owner decisions)

Every 1.2.0 scenario gives the same figures. New inputs, both optional:

| Field | Type | Meaning |
|---|---|---|
| lenderCreditMode | "amount" (default) or "pct" | which lender credit field was typed |
| lenderCreditPct | number, 0 to 10 | percent of totalLoan, used when lenderCreditMode is "pct" |

Lender credit (the worksheet's line 802b, "Origination Credit"):
- When lenderCreditMode is "pct": lenderCredit = round to cent(totalLoan x
  lenderCreditPct / 100), rounding half away from zero. The percent stays
  fixed and the dollars follow the loan amount.
- Otherwise lenderCredit is the typed cents, and lenderCreditPct is reported
  as lenderCredit / totalLoan x 100 (0 when totalLoan is 0).
- M = lenderCredit + earnestMoney + sum(customCredits), as before. The lender
  credit is not a finance charge adjustment here: the APR is unchanged
  (open question 802b in the Encompass research, still unverified).
- Output lenderCredit (cents).

Discount points (line G, 802e) and every other line are unchanged.

## Changes in 1.4.0 (2026-12-29, owner decisions)

Line L, seller-paid points and the most credit the costs allow. New input:

| Field | Type | Meaning |
|---|---|---|
| pointsSellerPaid | boolean (default false) | the seller pays the discount points (line 802e) |

Line L (as the owner's worksheet, where seller-paid fees and the seller
credit add up to the seller's total):
- sellerPaidFees = sum of fees marked sellerPaid, plus buydownCost when the
  buydown is seller-paid (as in 1.2.0).
- sellerPaidPoints = G when pointsSellerPaid and G > 0, else 0.
- L = sellerCredit + sellerPaidFees + sellerPaidPoints. sellerCredit is now
  the lump left over for other costs, not the seller's total.
- The interested party limit applies to L, as before.

APR: prepaidFinanceCharges uses G - sellerPaidPoints in place of G. Points the
seller pays are not a finance charge (Reg Z 1026.4(c)(5)).

Most credit the costs allow:
- creditsCanPay = F + G - upfrontMiFinanced. The financed part of the upfront
  fee is paid by the loan, not at closing.
- otherCredits = lenderCredit + sum(customCredits). Earnest money is not
  counted: it is the borrower's own money.
- Blocking error when L + otherCredits > creditsCanPay.
- maxSellerCredit = max(0, min(creditsCanPay - otherCredits, ipcLimit)
  - sellerPaidFees - sellerPaidPoints), where ipcLimit is the interested
  party limit above (VA: closingCostsSubtotal - buydownCost + 4% of price).
- Output sellerPaidPoints, creditsCanPay, maxSellerCredit.

Migration of the reference scenarios: each scenario's sellerCredit was the
seller's total under 1.3.0. It is now entered as sellerCredit minus its
seller-paid fees, so L and every other figure are unchanged, except
fha_10pct_down_15yr: it has $300 of seller-paid fees and no seller credit,
so under 1.4.0 its L is $300 (1.3.0 warned that the credit did not cover
the seller-paid fees).

## Changes in 1.5.0 (2026-12-31, owner decision)

Each custom credit gets a kind:

| Field | Type | Meaning |
|---|---|---|
| customCredits[].kind | "lender" or "earnest" (default "lender") | a lender credit, or earnest money |

- customLender = sum of customCredits whose kind is not "earnest".
- otherCredits = lenderCredit + customLender. Earnest-money credits are the
  borrower's own money and are not counted, like earnestMoney.
- ipcCredits = L + customLender. The interested party limit applies to
  ipcCredits (it applied to L alone before). The line 802b lender credit is
  not counted toward the limit.
- maxSellerCredit = max(0, min(creditsCanPay - otherCredits,
  ipcLimit - customLender) - sellerPaidFees - sellerPaidPoints).
- M and N are unchanged: every custom credit is still in M.
- Output ipcCredits.

A custom credit saved before 1.5.0 has no kind and reads as a lender credit.
No existing reference scenario changes: the one with a custom credit
(conventional_mi_points, a $250 builder credit) is bound by the costs, not
the IPC limit. New scenario conventional_credit_kinds has a $3,000 lender
credit and a $2,000 earnest-money credit.
