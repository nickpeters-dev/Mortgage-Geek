// Geek Log quote engine: one purchase option in, every figure on the printout
// out. Implements tests/reference/quote_engine_spec.md; the Python reference
// beside that spec is written independently and the two are compared to the
// cent in tests/quoteEngine.test.mjs.
//
// Pure: no React, no network, no Date. Money is integer cents. Percents are
// plain numbers (5.5 means 5.5%).
//
// Overrides: any calculated amount can be replaced by a typed value. The
// engine uses the override at the point that value is computed, so it flows
// into everything downstream. Totals (F, H, K, N, cash to close, the monthly
// payment, the subtotals) can be overridden too, and that is exactly what the
// blocking checks exist to catch: a total that no longer equals its parts
// stops Save and Print.

import { PROGRAM_RATES, MIN_DOWN_PCT, USDA_TERM_YEARS, BUYDOWNS, vaFundingFeePct, sellerCreditLimitCents, ipcRule, FEE_SECTION_IDS, FEE_SECTIONS, normalizeSection } from "./quoteConfig.js";
import { roundCents, floorDollar, levelPayment, beginningBalances, yearlyAveragePremium, aprFromStream, downPaymentOf, lenderCreditOf } from "./quoteMath.js";

// Every key an override may target, in editor order.
export const OVERRIDE_KEYS = [
  "baseLoan", "upfrontMi", "upfrontMiFinanced", "totalLoan", "pi", "monthlyMi",
  "perDiem", "prepaidInterest", "insurancePrepaid", "insuranceReserve", "taxPrepaid", "taxReserve",
  "closingCostsSubtotal", "prepaidsSubtotal", "F", "G", "H", "K", "N", "cashToClose",
  "monthlyPayment", "apr", "buydownCost",
];

const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const int = (v) => (Number.isFinite(v) ? Math.round(v) : 0);

export function computeQuote(inputs, overrides = {}, context = {}) {
  const ov = (key, value) => (overrides && Object.prototype.hasOwnProperty.call(overrides, key) && Number.isFinite(overrides[key]) ? overrides[key] : value);
  const program = inputs.program;
  const n = Math.max(1, int(inputs.termYears) * 12);
  const ratePct = Number(inputs.ratePct) || 0;
  const r = ratePct / 100 / 12;
  const A = int(inputs.salesPrice);
  const B = int(inputs.improvements);
  const C = int(inputs.land);
  const D = int(inputs.refinancePayoff);
  const E = int(inputs.debtsPaidOff);
  const J = int(inputs.otherNewLoans);

  // 1-3. Loan structure. The down payment is a percent of the price or a
  // dollar amount (downPaymentOf).
  const { down, downPct } = downPaymentOf(inputs);
  const baseLoan = ov("baseLoan", floorDollar(A - down));
  let upfrontPct = 0;
  if (program === "FHA") upfrontPct = PROGRAM_RATES.FHA.upfrontPct;
  else if (program === "VA") upfrontPct = vaFundingFeePct({ vaUse: inputs.vaUse, vaExempt: !!inputs.vaExempt, downPaymentPct: downPct });
  else if (program === "USDA") upfrontPct = PROGRAM_RATES.USDA.upfrontPct;
  const upfrontMi = ov("upfrontMi", roundCents((baseLoan * upfrontPct) / 100));
  const upfrontMiFinanced = ov("upfrontMiFinanced", inputs.financeUpfront === false ? 0 : floorDollar(upfrontMi));
  const upfrontMiCash = upfrontMi - upfrontMiFinanced;
  const totalLoan = ov("totalLoan", baseLoan + upfrontMiFinanced);
  const I = totalLoan;

  // 4. Principal and interest on the total loan.
  const pi = ov("pi", levelPayment(totalLoan, ratePct, n));

  // 6. Monthly mortgage insurance, month by month.
  let miByMonth = new Array(n).fill(0);
  let annualMiPct = 0;
  if (program === "FHA") {
    annualMiPct = Number(inputs.fhaAnnualMipPct) || 0;
    const perYear = yearlyAveragePremium(beginningBalances(baseLoan, ratePct, n), annualMiPct);
    const months = A > 0 && baseLoan / A <= PROGRAM_RATES.FHA.elevenYearMaxLtv ? Math.min(n, PROGRAM_RATES.FHA.elevenYearMonths) : n;
    miByMonth = miByMonth.map((_, k) => (k < months ? perYear[Math.floor(k / 12)] : 0));
  } else if (program === "USDA") {
    annualMiPct = PROGRAM_RATES.USDA.annualFeePct;
    const perYear = yearlyAveragePremium(beginningBalances(totalLoan, ratePct, n), annualMiPct);
    miByMonth = miByMonth.map((_, k) => perYear[Math.floor(k / 12)]);
  } else if (program === "Conventional") {
    annualMiPct = Number(inputs.convMiFactorPct) || 0;
    const level = roundCents((baseLoan * annualMiPct) / 100 / 12);
    const stopAt = PROGRAM_RATES.Conventional.miStopLtv * A;
    const bal = beginningBalances(totalLoan, ratePct, n);
    miByMonth = bal.map((b) => (b > stopAt ? level : 0));
  }
  // A monthly MI override is a level amount for the months MI is charged.
  if (Number.isFinite(overrides?.monthlyMi)) miByMonth = miByMonth.map((m, k) => (m > 0 || (k === 0) ? overrides.monthlyMi : 0));
  const monthlyMi = miByMonth[0] || 0;
  const miMonths = miByMonth.filter((m) => m > 0).length;
  const miByYear = [];
  for (let y = 0; y * 12 < n; y++) miByYear.push(miByMonth[y * 12]);

  // 6b. Temporary buydown (2-1 or 3-2-1). Each bought-down year pays P&I at
  // the lower rate, figured on the full loan and term; the cost is 12 months
  // of the gap to the note-rate payment, per year.
  const bd = BUYDOWNS[inputs.buydown] || null;
  const buydownPaidBy = inputs.buydownPaidBy === "buyer" ? "buyer" : "seller";
  const buydownYears = bd ? bd.steps.map((step) => {
    const yearRate = Math.max(0, Math.round((ratePct - step) * 1e6) / 1e6);
    const yearPi = levelPayment(totalLoan, yearRate, n);
    return { ratePct: yearRate, pi: yearPi, cost: (pi - yearPi) * 12 };
  }) : [];
  const buydownCost = bd ? ov("buydownCost", sum(buydownYears.map((y) => y.cost))) : 0;
  const buydownSellerCredit = bd && buydownPaidBy === "seller" ? buydownCost : 0;

  // 7-8. Prepaids and escrow.
  const interestDays = int(inputs.interestDays);
  const perDiem = ov("perDiem", roundCents((totalLoan * ratePct) / 100 / 365));
  const prepaidInterest = ov("prepaidInterest", perDiem * interestDays);
  const insuranceMonthly = int(inputs.insuranceMonthly);
  const taxMonthly = int(inputs.taxMonthly);
  const hoaMonthly = int(inputs.hoaMonthly);
  const insurancePrepaid = ov("insurancePrepaid", insuranceMonthly * int(inputs.insurancePrepaidMonths));
  const insuranceReserve = ov("insuranceReserve", insuranceMonthly * int(inputs.insuranceReserveMonths));
  const taxPrepaid = ov("taxPrepaid", taxMonthly * int(inputs.taxPrepaidMonths));
  const taxReserve = ov("taxReserve", taxMonthly * int(inputs.taxReserveMonths));
  const aggregateAdjustment = int(inputs.aggregateAdjustment);
  const prepaidsParts = prepaidInterest + insurancePrepaid + insuranceReserve + taxPrepaid + taxReserve + aggregateAdjustment;
  const prepaidsSubtotal = ov("prepaidsSubtotal", prepaidsParts);

  // 9. Closing costs, by section.
  const fees = Array.isArray(inputs.fees) ? inputs.fees : [];
  const sectionSubtotals = {};
  for (const id of FEE_SECTION_IDS) sectionSubtotals[id] = 0;
  for (const f of fees) {
    const id = normalizeSection(f.section);
    sectionSubtotals[id] += int(f.amount);
  }
  // The buydown is a 1300 charge, on the next line after the 1300 fees.
  const s1300 = FEE_SECTIONS.find((s) => s.id === "1300");
  const lines1300 = fees.filter((f) => normalizeSection(f.section) === "1300").map((f) => Number(f.line) || 0);
  const buydownLine = bd ? String(Math.min(s1300.last, Math.max(s1300.first - 1, ...lines1300) + 1)) : "";
  sectionSubtotals["1300"] += buydownCost;
  const sectionsSum = sum(Object.values(sectionSubtotals));
  const closingCostsSubtotal = ov("closingCostsSubtotal", sectionsSum);
  const sellerPaidFees = sum(fees.filter((f) => f.sellerPaid).map((f) => int(f.amount))) + buydownSellerCredit;

  // 10-15. Transaction summary.
  const Fparts = closingCostsSubtotal + prepaidsSubtotal + upfrontMi;
  const F = ov("F", Fparts);
  const G = ov("G", roundCents((totalLoan * (Number(inputs.pointsPct) || 0)) / 100));
  const Hparts = A + B + C + D + E + F + G;
  const H = ov("H", Hparts);
  const K = ov("K", I + J);
  // Line L (1.4.0, as the owner's worksheet): everything the seller pays.
  // Seller-paid fees, a seller-paid buydown and seller-paid points, plus the
  // seller credit, which is the lump left over for other costs. All of it
  // counts toward the IPC limit.
  const sellerPaidPoints = inputs.pointsSellerPaid && G > 0 ? G : 0;
  const sellerPaidItems = sellerPaidFees + sellerPaidPoints;
  const L = int(inputs.sellerCredit) + sellerPaidItems;
  const customCredits = Array.isArray(inputs.customCredits) ? inputs.customCredits : [];
  // 1.5.0: each other credit is a Lender Credit (the default) or Earnest
  // Money. A lender credit counts toward the IPC limit and against the costs
  // credits can pay; earnest money is the borrower's own money and counts
  // toward neither, like the Earnest Money field.
  const customLender = sum(customCredits.filter((c) => c.kind !== "earnest").map((c) => int(c.amount)));
  // The lender credit (line 802b) is a credit in M, as on the worksheet. It
  // does not change the APR.
  const { credit: lenderCredit, creditPct: lenderCreditPct } = lenderCreditOf(inputs, totalLoan);
  const M = lenderCredit + int(inputs.earnestMoney) + sum(customCredits.map((c) => int(c.amount)));
  const N = ov("N", L + M);
  const cashToClose = ov("cashToClose", H - K - N);

  // 16. Monthly payment (at the note rate), and with a buydown the total
  // payment for each bought-down year and the first full-rate year.
  const paymentParts = pi + monthlyMi + insuranceMonthly + taxMonthly + hoaMonthly;
  const monthlyPayment = ov("monthlyPayment", paymentParts);
  const escrowsHoa = insuranceMonthly + taxMonthly + hoaMonthly;
  const buydownSchedule = bd
    ? [...buydownYears.map((y, k) => ({ year: k + 1, ratePct: y.ratePct, pi: y.pi, monthlyPayment: y.pi + (miByYear[k] || 0) + escrowsHoa })),
      { year: buydownYears.length + 1, ratePct, pi, monthlyPayment: pi + (miByYear[buydownYears.length] || 0) + escrowsHoa }]
    : [];

  // 17. APR. Buydowns follow Reg Z commentary 1026.17(c)(1): a seller-paid
  // buydown (separate agreement, not in the note) is left out entirely
  // (comment 3.ii), so the APR stays on the note-rate payments. A buyer-paid
  // buydown is a prepaid finance charge and the payment stream steps up with
  // it, which gives the composite APR (comment 4).
  const financeChargeFees = sum(fees.filter((f) => f.financeCharge && !f.sellerPaid).map((f) => int(f.amount)));
  const buyerBuydown = bd && buydownPaidBy === "buyer";
  // Seller-paid points are not a finance charge (Reg Z 1026.4(c)(5)).
  const prepaidFinanceCharges = upfrontMi + prepaidInterest + (G - sellerPaidPoints) + financeChargeFees + (buyerBuydown ? buydownCost : 0);
  const amountFinanced = totalLoan - prepaidFinanceCharges;
  const stream = miByMonth.map((m, k) => (buyerBuydown && k < buydownYears.length * 12 ? buydownYears[Math.floor(k / 12)].pi : pi) + m);
  const computedApr = ratePct > 0 && totalLoan > 0 ? aprFromStream(amountFinanced, stream) : null;
  const apr = ov("apr", computedApr);

  const lines = { A, B, C, D, E, F, G, H, I, J, K, L, M, N };

  // Checks.
  const errors = [];
  const warnings = [];
  const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const mismatch = (label, shown, parts) => { if (shown !== parts) errors.push(`${label} is ${money(shown)} but its parts add up to ${money(parts)}.`); };
  if (!(ratePct > 0)) errors.push("Rate is missing.");
  if (!(A > 0)) errors.push("Sales price is missing.");
  if (!context.quoteDate) errors.push("Quote date is missing.");
  if (!Number.isFinite(apr) || apr <= 0) errors.push("APR is missing.");
  if (upfrontMiFinanced > upfrontMi) errors.push("Financed upfront amount is more than the upfront fee.");
  if (downPct < (MIN_DOWN_PCT[program] ?? 0)) errors.push(`${program} needs at least ${MIN_DOWN_PCT[program]}% down.`);
  if (program === "USDA" && int(inputs.termYears) !== USDA_TERM_YEARS) errors.push("USDA loans are 30-year only.");
  if (bd && ratePct - bd.steps[0] <= 0) errors.push(`A ${bd.label} needs a rate above ${bd.steps[0]}%.`);
  mismatch("Total loan amount (I)", totalLoan, baseLoan + upfrontMiFinanced);
  mismatch("Closing costs subtotal", closingCostsSubtotal, sectionsSum);
  mismatch("Prepaids and escrow subtotal", prepaidsSubtotal, prepaidsParts);
  mismatch("Line F", F, closingCostsSubtotal + prepaidsSubtotal + upfrontMi);
  mismatch("Line H", H, A + B + C + D + E + F + G);
  mismatch("Line K", K, I + J);
  mismatch("Line N", N, L + M);
  mismatch("Cash to close", cashToClose, H - K - N);
  mismatch("Total monthly payment", monthlyPayment, paymentParts);

  // Interested party contribution limit. Over it blocks Save and Print,
  // except VA, whose limit here is an estimate (see quoteConfig.js).
  const ipc = ipcRule({ program, salesPrice: A, baseLoan });
  // VA: a buydown is a seller concession inside the 4%, not a normal closing cost.
  const sellerCreditLimit = sellerCreditLimitCents({ program, salesPrice: A, baseLoan, closingCostsSubtotal: closingCostsSubtotal - buydownCost });
  const ipcCredits = L + customLender;
  if (ipcCredits > sellerCreditLimit) {
    const msg = `${customLender > 0 ? "Seller credit and lender credits" : "Seller credit"} (${money(ipcCredits)}) ${customLender > 0 ? "are" : "is"} more than the ${program} IPC limit of ${money(sellerCreditLimit)}.`;
    if (ipc.blocks) errors.push(msg);
    else warnings.push(`${msg} The VA limit is an estimate: check what counts as normal closing costs.`);
  }
  // Credits can pay closing costs, prepaids and points, but not the part of the
  // upfront fee financed into the loan: that is not paid at closing. More
  // credit than that blocks Save and Print. maxSellerCredit is the largest
  // seller credit (the lump) the costs and the IPC limit allow.
  const otherCredits = lenderCredit + customLender;
  const creditsCanPay = F + G - upfrontMiFinanced;
  const costCredits = L + otherCredits;
  if (costCredits > creditsCanPay) errors.push(`Seller, lender and other credits (${money(costCredits)}) are more than the costs they can pay at closing (${money(creditsCanPay)}). Use Max Seller Credit.`);
  const maxSellerCredit = Math.max(0, Math.min(creditsCanPay - otherCredits, sellerCreditLimit - customLender) - sellerPaidItems);

  const results = {
    baseLoan, downPayment: A - baseLoan, upfrontPct, upfrontMi, upfrontMiFinanced, upfrontMiCash, totalLoan,
    pi, annualMiPct, monthlyMi, miMonths, miByYear, insuranceMonthly, taxMonthly, hoaMonthly, monthlyPayment,
    perDiem, interestDays, prepaidInterest, insurancePrepaid, insuranceReserve, taxPrepaid, taxReserve,
    aggregateAdjustment, prepaidsSubtotal, closingCostsSubtotal, sectionSubtotals, sellerPaidFees,
    lines, cashToClose, prepaidFinanceCharges, amountFinanced, apr,
    buydownCost, lenderCredit, lenderCreditPct, sellerPaidPoints, creditsCanPay, maxSellerCredit, ipcCredits,
    ...(bd ? { buydownLine, buydownSellerCredit, buydownSchedule } : {}),
  };
  const limits = { ipc: { ...ipc, limit: sellerCreditLimit, used: ipcCredits, lenderCredits: customLender, over: ipcCredits > sellerCreditLimit } };
  return { results, miByMonth, computed: { apr: computedApr }, limits, checks: { errors, warnings, canSave: errors.length === 0 } };
}
