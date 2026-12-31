// Starting values for a new quote, taken from the public Cash to Close tool's
// rules (src/data/closingCosts.js) so a quote and the tool agree: the same
// lender and title fees, title insurance tiers, state taxes, insurance and
// property tax estimates, prepaid interest days and tax reserve months.
//
// A value marked auto recalculates as the price, loan, state, county or
// closing date change, until it is typed over. Fee rows carry `auto` (a key
// below) and lose it when their amount is edited; scalar inputs are tracked
// in draft.auto, which is editor state and never saved.
//
// Pure: no React, no network, no Date.now(). Money is integer cents.

import {
  DEFAULT_LENDER_FEES, DEFAULT_TITLE_FEES, insuranceAnnualFor, propertyTaxRateFor, prepaidInterestDaysFor,
  taxReserveMonthsFor, calcLendersTitle, calcOwnersTitle, transferTaxesFor,
} from "../../../data/closingCosts.js";
import { CASH_STATE_METROS } from "../../../data/taxRates.js";
import { roundCents, floorDollar, downPaymentOf } from "./quoteMath.js";
import { subdivisionTaxCents } from "./quoteConfig.js";

export const DEFAULT_STATE = "TN";
export const DEFAULT_COUNTY = "All other counties";
export const CLOSING_DAYS_OUT = 30;

// Scalar inputs that follow the Cash to Close rules until typed over.
export const AUTO_INPUTS = ["interestDays", "taxReserveMonths", "insuranceMonthly", "taxMonthly"];
export const allAuto = () => Object.fromEntries(AUTO_INPUTS.map((k) => [k, true]));
export const noAuto = () => Object.fromEntries(AUTO_INPUTS.map((k) => [k, false]));

export function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Counties with their own tax rate (and sometimes reserve schedule), or null
// when the state has only a statewide rate.
export const countiesFor = (state) => (CASH_STATE_METROS[state] ? Object.keys(CASH_STATE_METROS[state].metros) : null);
export const countyFor = (location) => {
  const list = countiesFor(location?.state);
  if (!list) return DEFAULT_COUNTY;
  return list.includes(location?.county) ? location.county : (list.includes(DEFAULT_COUNTY) ? DEFAULT_COUNTY : list[0]);
};

const dollarsToCents = (d) => roundCents(d * 100);

// Formula fees. Each returns cents.
export const AUTO_FEES = {
  lendersTitle: ({ baseLoan }) => dollarsToCents(calcLendersTitle(baseLoan / 100)),
  ownersTitle: ({ salesPrice }) => dollarsToCents(calcOwnersTitle(salesPrice / 100)),
  stateTaxes: ({ state, county, salesPrice, baseLoan }) => {
    const t = transferTaxesFor({ stateCode: state, taxMetro: county, homePrice: salesPrice / 100, baseLoan: baseLoan / 100 });
    return dollarsToCents(t.transferTax + t.mortgageTax);
  },
};

// The Cash to Close fee list, numbered to the owner's worksheet. Finance
// charge flags follow Reg Z 1026.4: appraisal, credit report, title
// insurance, title exam, notary, recording and taxes are excluded; lender
// fees and the settlement fee are included.
export function defaultFees(newId) {
  const L = DEFAULT_LENDER_FEES, T = DEFAULT_TITLE_FEES;
  const row = (line, section, name, dollars, financeCharge, auto) => ({
    id: newId("f"), line, section, name, amount: dollars === null ? 0 : dollars * 100, sellerPaid: false, financeCharge,
    ...(auto ? { auto } : {}),
  });
  return [
    row("801", "800", "Underwriting Fee", L.underwriting, true),
    row("801", "800", "Processing Fee", L.processing, true),
    row("804", "800", "Appraisal Fee", L.appraisal, false),
    row("805", "800", "Credit Report", L.creditReport, false),
    row("806", "800", "Tax Service", L.taxService, true),
    row("807", "800", "Flood Certification", L.floodCert, true),
    row("812", "800", "Verification Fee", L.verification, true),
    row("1101", "1100", "Title Search and Exam", T.titleSearch, false),
    row("1101", "1100", "Wire and Notary", T.wireNotary, false),
    row("1102", "1100", "Settlement or Closing Fee", T.settlementFee, true),
    row("1103", "1100", "Owner's Title Insurance", null, false, "ownersTitle"),
    row("1104", "1100", "Lender's Title Insurance", null, false, "lendersTitle"),
    row("1202", "1200", "Recording Fees", T.recordingFee, false),
    row("1205", "1200", "State Tax/Stamps", null, false, "stateTaxes"),
  ];
}

// Base loan exactly as the engine sets it, honoring a base loan override.
function baseLoanOf(inputs, overrides) {
  if (Number.isFinite(overrides?.baseLoan)) return overrides.baseLoan;
  const A = Math.round(Number(inputs.salesPrice) || 0);
  return floorDollar(A - downPaymentOf(inputs).down);
}

export const canWaiveEscrows = (inputs) => inputs.program === "Conventional" && downPaymentOf(inputs).downPct >= 20;

// The draft with every auto value filled in. The editor computes the summary
// and saves from this, so what is shown is what is stored.
export function applyAutoDefaults(draft) {
  const auto = draft.auto || {};
  const inputs = { ...draft.inputs };
  const state = draft.location?.state || DEFAULT_STATE;
  const county = countyFor(draft.location);
  const salesPrice = Math.round(Number(inputs.salesPrice) || 0);
  const baseLoan = baseLoanOf(inputs, draft.overrides);
  const closing = /^\d{4}-\d{2}-\d{2}$/.test(draft.closingDate || "") ? draft.closingDate : null;

  if (auto.interestDays && closing) inputs.interestDays = prepaidInterestDaysFor(closing);
  if (auto.taxReserveMonths && closing) inputs.taxReserveMonths = taxReserveMonthsFor(state, county, Number(closing.slice(5, 7)));
  if (auto.insuranceMonthly) inputs.insuranceMonthly = roundCents((insuranceAnnualFor(salesPrice / 100) * 100) / 12);
  // A subdivision with its own tax rate replaces the county rate (owner,
  // 2026-12-31): price x assessment ratio x city + county rate, by the month.
  const st = draft.subdivisionTax;
  if (auto.taxMonthly && st && st.taxRatePct > 0) inputs.taxMonthly = subdivisionTaxCents(salesPrice, st.assessmentRatioPct, st.taxRatePct).monthly;
  else if (auto.taxMonthly) inputs.taxMonthly = roundCents((Math.round((salesPrice / 100) * propertyTaxRateFor(state, county)) * 100) / 12);
  if (draft.waiveEscrows && canWaiveEscrows(inputs)) {
    inputs.insuranceReserveMonths = 0;
    inputs.taxReserveMonths = 0;
  }
  const ctx = { state, county, salesPrice, baseLoan };
  // A formula fee that was typed over keeps the typed amount and is saved
  // without its formula key.
  const typed = draft.feeTyped || {};
  inputs.fees = (inputs.fees || []).map((f) => {
    if (!f.auto) return f;
    if (typed[f.id] || !AUTO_FEES[f.auto]) {
      const { auto: _drop, ...rest } = f;
      return rest;
    }
    return { ...f, amount: AUTO_FEES[f.auto](ctx) };
  });
  return { ...draft, inputs };
}

// Calculated value for one auto fee, for the editor's reset hint.
export function autoFeeAmount(key, draft) {
  const inputs = draft.inputs;
  return AUTO_FEES[key]({
    state: draft.location?.state || DEFAULT_STATE, county: countyFor(draft.location),
    salesPrice: Math.round(Number(inputs.salesPrice) || 0), baseLoan: baseLoanOf(inputs, draft.overrides),
  });
}
