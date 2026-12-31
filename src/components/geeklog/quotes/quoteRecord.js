// Shapes for the Quotes tab: the blank draft, the defaults, and the two
// serializers that build what the API stores.
//
// Privacy rule: the customer's name and street address are NOT part of the
// draft. They live in their own component state in the editor and only ever
// reach the print view. The serializers below copy named fields only, so even
// a stray key on the draft cannot travel. The server (api/geeklog/_quoteSchema.js)
// rejects anything outside the same lists; tests/quoteApi.test.mjs checks the
// two sides agree.
//
// Pure: no React, no network, no storage.

import { QUOTE_ENGINE_VERSION, PROGRAM_RATES, normalizeSection } from "./quoteConfig.js";
import { DEFAULT_STATE, DEFAULT_COUNTY, CLOSING_DAYS_OUT, addDaysIso, allAuto, noAuto, defaultFees } from "./quoteDefaults.js";
import { OVERRIDE_KEYS } from "./quoteEngine.js";
import { downPaymentOf } from "./quoteMath.js";

export const TEMPLATE_INPUT_KEYS = [
  "program", "termYears", "downPaymentPct", "fhaAnnualMipPct", "convMiFactorPct", "vaUse", "vaExempt",
  "financeUpfront", "insurancePrepaidMonths", "insuranceReserveMonths", "taxPrepaidMonths", "taxReserveMonths",
  "fees", "sellerCredit", "lenderCredit", "lenderCreditMode", "lenderCreditPct", "earnestMoney", "customCredits", "buydown", "buydownPaidBy", "sellerCreditBasis",
];

export const QUOTE_INPUT_KEYS = [
  ...TEMPLATE_INPUT_KEYS,
  "ratePct", "salesPrice", "pointsPct", "pointsSellerPaid", "improvements", "land", "refinancePayoff", "debtsPaidOff",
  "otherNewLoans", "interestDays", "insuranceMonthly", "taxMonthly", "hoaMonthly", "aggregateAdjustment",
  "downPaymentMode", "downPaymentAmount", "contractSellerCredit",
];

export const RESULT_KEYS = [
  "baseLoan", "downPayment", "upfrontPct", "upfrontMi", "upfrontMiFinanced", "upfrontMiCash", "totalLoan", "pi",
  "annualMiPct", "monthlyMi", "miMonths", "miByYear", "insuranceMonthly", "taxMonthly", "hoaMonthly",
  "monthlyPayment", "perDiem", "interestDays", "prepaidInterest", "insurancePrepaid", "insuranceReserve",
  "taxPrepaid", "taxReserve", "aggregateAdjustment", "prepaidsSubtotal", "closingCostsSubtotal",
  "sectionSubtotals", "sellerPaidFees", "lines", "cashToClose", "prepaidFinanceCharges", "amountFinanced", "apr",
  "buydownCost", "lenderCredit", "lenderCreditPct", "sellerPaidPoints", "creditsCanPay", "maxSellerCredit", "ipcCredits", "buydownLine", "buydownSellerCredit", "buydownSchedule",
];

let seq = 0;
export const newRowId = (prefix) => `${prefix}-${Date.now().toString(36)}${(seq++).toString(36)}`;

export function defaultInputs() {
  return {
    program: "FHA", termYears: 30, ratePct: 0, salesPrice: 0, downPaymentPct: 3.5, downPaymentMode: "pct", downPaymentAmount: 0, pointsPct: 0, pointsSellerPaid: false,
    improvements: 0, land: 0, refinancePayoff: 0, debtsPaidOff: 0, otherNewLoans: 0,
    fhaAnnualMipPct: 0.55, convMiFactorPct: 0, vaUse: "first", vaExempt: false, financeUpfront: true,
    interestDays: 15, insuranceMonthly: 0, taxMonthly: 0, hoaMonthly: 0,
    insurancePrepaidMonths: 12, insuranceReserveMonths: 3, taxPrepaidMonths: 0, taxReserveMonths: 3,
    aggregateAdjustment: 0, fees: [], sellerCredit: 0, lenderCredit: 0, lenderCreditMode: "amount", lenderCreditPct: 0, sellerCreditBasis: "lump", contractSellerCredit: 0, earnestMoney: 0, customCredits: [],
    buydown: "none", buydownPaidBy: "seller",
  };
}

// A new quote starts as a Tennessee closing 30 days out with the Cash to
// Close fees, every Cash to Close value on auto. `auto`, `feeTyped` and
// `waiveEscrows` are editor state: the serializers below never copy them.
export function blankDraft(todayIso) {
  return {
    location: { city: "", state: DEFAULT_STATE, zip: "", county: DEFAULT_COUNTY },
    quoteDate: todayIso,
    goodThrough: "",
    closingDate: addDaysIso(todayIso, CLOSING_DAYS_OUT),
    inputs: { ...defaultInputs(), fees: defaultFees(newRowId) },
    overrides: {},
    auto: allAuto(),
    feeTyped: {},
    waiveEscrows: false,
  };
}

const pick = (obj, keys) => {
  const out = {};
  for (const k of keys) if (obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
};
// Fees saved under engine 1.0.0 have named sections; read them as the
// worksheet series.
const cleanFees = (fees) => (fees || []).map((f) => {
  const out = pick(f, ["id", "name", "section", "line", "auto", "amount", "sellerPaid", "financeCharge"]);
  out.section = normalizeSection(out.section);
  return out;
});
const cleanCredits = (cs) => (cs || []).map((c) => pick(c, ["id", "name", "amount", "kind"]));
const cleanInputs = (inputs, keys) => {
  const out = pick(inputs, keys);
  if (out.fees) out.fees = cleanFees(out.fees);
  if (out.customCredits) out.customCredits = cleanCredits(out.customCredits);
  return out;
};

// The saved-quote payload. `results` is the engine output for the draft.
export function buildQuotePayload(draft, results) {
  const overrides = pick(draft.overrides, OVERRIDE_KEYS);
  return {
    engineVersion: QUOTE_ENGINE_VERSION,
    location: pick(draft.location, ["city", "state", "zip", "county", "subdivision"]),
    quoteDate: draft.quoteDate,
    goodThrough: draft.goodThrough || "",
    closingDate: draft.closingDate || "",
    options: [{ inputs: cleanInputs(draft.inputs, QUOTE_INPUT_KEYS), overrides, results: pick(results, RESULT_KEYS) }],
  };
}

// The template payload: state and county only, program setup, fees, escrow
// months and credits. No price, rate, points, dates or results. A template
// keeps the down payment as a percent: a dollar amount typed on a quote is
// stored as the percent of that quote's price.
export function buildTemplatePayload(name, draft) {
  const inputs = cleanInputs(draft.inputs, TEMPLATE_INPUT_KEYS);
  if (draft.inputs?.downPaymentMode === "amount") inputs.downPaymentPct = Math.round(downPaymentOf(draft.inputs).downPct * 1000) / 1000;
  return {
    name: String(name || "").trim(),
    location: pick(draft.location, ["state", "county"]),
    inputs,
  };
}

// Draft from a saved quote (Duplicate as New Quote). Overrides carry over and
// stay marked; dates reset to today. Monthly amounts, interest days and tax
// months stay as saved (auto off); formula fees still follow the price.
// Name and street are never in a record.
// Before engine 1.4.0 the seller credit was the seller's total, seller-paid
// fees included. Since 1.4.0 it is the lump left over (line L adds the
// seller-paid fees to it), marked sellerCreditBasis "lump". An older quote or
// template opened as a draft has its seller-paid fees taken off, so line L
// stays the seller's total.
export function migrateSellerCredit(inputs) {
  if (!inputs || inputs.sellerCreditBasis === "lump") return inputs;
  const paid = (Array.isArray(inputs.fees) ? inputs.fees : []).filter((f) => f.sellerPaid).reduce((t, f) => t + (Math.round(Number(f.amount)) || 0), 0);
  return { ...inputs, sellerCredit: Math.max(0, (Math.round(Number(inputs.sellerCredit)) || 0) - paid), sellerCreditBasis: "lump" };
}

export function draftFromQuote(quote, todayIso) {
  const opt = { ...quote.options[0], inputs: migrateSellerCredit(quote.options[0].inputs) };
  return {
    location: { city: "", state: "", zip: "", county: "", ...quote.location },
    quoteDate: todayIso,
    goodThrough: "",
    closingDate: "",
    inputs: { ...defaultInputs(), ...opt.inputs, fees: cleanFees(opt.inputs.fees), customCredits: cleanCredits(opt.inputs.customCredits) },
    overrides: { ...(opt.overrides || {}) },
    auto: noAuto(),
    feeTyped: {},
    waiveEscrows: false,
  };
}

// Draft from a template (New Quote from template, or Edit template). The
// template's fees replace the Cash to Close defaults. Tax reserve months
// follow the closing date (auto), since they depend on the closing month.
export function draftFromTemplate(template, todayIso) {
  const d = blankDraft(todayIso);
  return {
    ...d,
    location: { ...d.location, ...pick(template.location, ["state", "county"]) },
    inputs: { ...d.inputs, ...cleanInputs(migrateSellerCredit(template.inputs), TEMPLATE_INPUT_KEYS) },
  };
}

// Editor default for the FHA annual MIP factor from the config table.
export function defaultFhaMip(inputs, baseLoanCents) {
  return PROGRAM_RATES.FHA.annualMipPct({ termYears: inputs.termYears, baseLoanDollars: baseLoanCents / 100, downPaymentPct: downPaymentOf(inputs).downPct });
}

// Suggested print file name: quote number and program only. Never a name.
export const printFileName = (number, program) => `Quote-${number}-${program}`;
