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

import { PROGRAM_RATES, MIN_DOWN_PCT, USDA_TERM_YEARS, vaFundingFeePct, sellerCreditLimitCents, ipcRule, FEE_SECTION_IDS, normalizeSection } from "./quoteConfig.js";
import { roundCents, floorDollar, levelPayment, beginningBalances, yearlyAveragePremium, aprFromStream } from "./quoteMath.js";

// Every key an override may target, in editor order.
export const OVERRIDE_KEYS = [
  "baseLoan", "upfrontMi", "upfrontMiFinanced", "totalLoan", "pi", "monthlyMi",
  "perDiem", "prepaidInterest", "insurancePrepaid", "insuranceReserve", "taxPrepaid", "taxReserve",
  "closingCostsSubtotal", "prepaidsSubtotal", "F", "G", "H", "K", "N", "cashToClose",
  "monthlyPayment", "apr",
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
  const downPct = Number(inputs.downPaymentPct) || 0;

  // 1-3. Loan structure.
  const down = roundCents((A * downPct) / 100);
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
  const sectionsSum = sum(Object.values(sectionSubtotals));
  const closingCostsSubtotal = ov("closingCostsSubtotal", sectionsSum);
  const sellerPaidFees = sum(fees.filter((f) => f.sellerPaid).map((f) => int(f.amount)));

  // 10-15. Transaction summary.
  const Fparts = closingCostsSubtotal + prepaidsSubtotal + upfrontMi;
  const F = ov("F", Fparts);
  const G = ov("G", roundCents((totalLoan * (Number(inputs.pointsPct) || 0)) / 100));
  const Hparts = A + B + C + D + E + F + G;
  const H = ov("H", Hparts);
  const K = ov("K", I + J);
  const L = int(inputs.sellerCredit);
  const customCredits = Array.isArray(inputs.customCredits) ? inputs.customCredits : [];
  const M = int(inputs.lenderCredit) + int(inputs.earnestMoney) + sum(customCredits.map((c) => int(c.amount)));
  const N = ov("N", L + M);
  const cashToClose = ov("cashToClose", H - K - N);

  // 16. Monthly payment.
  const paymentParts = pi + monthlyMi + insuranceMonthly + taxMonthly + hoaMonthly;
  const monthlyPayment = ov("monthlyPayment", paymentParts);

  // 17. APR.
  const financeChargeFees = sum(fees.filter((f) => f.financeCharge && !f.sellerPaid).map((f) => int(f.amount)));
  const prepaidFinanceCharges = upfrontMi + prepaidInterest + G + financeChargeFees;
  const amountFinanced = totalLoan - prepaidFinanceCharges;
  const computedApr = ratePct > 0 && totalLoan > 0 ? aprFromStream(amountFinanced, miByMonth.map((m) => pi + m)) : null;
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
  const sellerCreditLimit = sellerCreditLimitCents({ program, salesPrice: A, baseLoan, closingCostsSubtotal });
  if (L > sellerCreditLimit) {
    const msg = `Seller credit (${money(L)}) is more than the ${program} IPC limit of ${money(sellerCreditLimit)}.`;
    if (ipc.blocks) errors.push(msg);
    else warnings.push(`${msg} The VA limit is an estimate: check what counts as normal closing costs.`);
  }
  if (L < sellerPaidFees) warnings.push(`Seller credit (${money(L)}) is less than the fees marked seller-paid (${money(sellerPaidFees)}).`);
  const costCredits = L + int(inputs.lenderCredit) + sum(customCredits.map((c) => int(c.amount)));
  if (costCredits > F + G) warnings.push(`Seller, lender and other credits (${money(costCredits)}) are more than the costs they can pay (${money(F + G)}).`);

  const results = {
    baseLoan, downPayment: A - baseLoan, upfrontPct, upfrontMi, upfrontMiFinanced, upfrontMiCash, totalLoan,
    pi, annualMiPct, monthlyMi, miMonths, miByYear, insuranceMonthly, taxMonthly, hoaMonthly, monthlyPayment,
    perDiem, interestDays, prepaidInterest, insurancePrepaid, insuranceReserve, taxPrepaid, taxReserve,
    aggregateAdjustment, prepaidsSubtotal, closingCostsSubtotal, sectionSubtotals, sellerPaidFees,
    lines, cashToClose, prepaidFinanceCharges, amountFinanced, apr,
  };
  const limits = { ipc: { ...ipc, limit: sellerCreditLimit, over: L > sellerCreditLimit } };
  return { results, miByMonth, computed: { apr: computedApr }, limits, checks: { errors, warnings, canSave: errors.length === 0 } };
}
