// Program rates and limits for the Geek Log quote engine. One file, one place
// to change a rate. Every value carries its source and the date it was last
// checked against that source. The public calculators read the same FHA table
// from src/utils/mortgageMath.js; tests/quoteEngine.test.mjs asserts the two
// agree, so they cannot drift apart silently.
//
// Pure data and small lookups: no React, no network.

import { fhaMiRate, conventionalMiRate } from "../../../utils/mortgageMath.js";

export const QUOTE_ENGINE_VERSION = "1.4.0";

export const QUOTE_PROGRAMS = ["Conventional", "FHA", "VA", "USDA"];

// Eligibility, the same rules the public Cash to Close tool applies.
export const MIN_DOWN_PCT = { Conventional: 3, FHA: 3.5, VA: 0, USDA: 0 };
export const USDA_TERM_YEARS = 30;

// Temporary buydowns (engine 1.2.0): rate reduction, in points, for each
// bought-down year. The cost is 12 months of the gap between the note-rate
// payment and each lower payment, both figured on the full loan and term.
export const BUYDOWNS = {
  "2-1": { label: "2-1 Buydown", steps: [2, 1] },
  "3-2-1": { label: "3-2-1 Buydown", steps: [3, 2, 1] },
};
export const BUYDOWN_PAYERS = ["seller", "buyer"];

export const PROGRAM_RATES = {
  FHA: {
    upfrontPct: 1.75,
    // Annual MIP default for the editor, by term, base loan and down payment.
    // The editor fills this in; the quote stores the factor actually used.
    annualMipPct: ({ termYears, baseLoanDollars, downPaymentPct }) =>
      fhaMiRate(downPaymentPct, { term: termYears, baseLoan: baseLoanDollars }),
    // MIP runs 11 years (132 months) when the starting LTV is 90% or less.
    elevenYearMaxLtv: 0.9,
    elevenYearMonths: 132,
    source: "HUD Mortgagee Letter 2023-05 (annual MIP); HUD Handbook 4000.1 (UFMIP 1.75%)",
    lastVerified: "2026-11-25",
  },
  VA: {
    // Purchase funding fee, percent of the base loan.
    fundingFeePct: { first: { under5: 2.15, from5: 1.5, from10: 1.25 }, subsequent: { under5: 3.3, from5: 1.5, from10: 1.25 } },
    source: "VA funding fee chart, va.gov/housing-assistance/home-loans/funding-fee-and-closing-costs (rates in effect through 2031-11-14)",
    lastVerified: "2026-12-27",
  },
  USDA: {
    upfrontPct: 1.0,
    annualFeePct: 0.35,
    source: "USDA Rural Development FY2027 Conditional Commitment Notice (2026-09-16)",
    lastVerified: "2026-12-27",
  },
  Conventional: {
    // Starting MI factor for the editor: the public calculator's tiers by down
    // payment (0.52 under 5%, 0.37 at 5%, 0.27 at 10%, none at 20%). It can be
    // typed over with the MI company's quote; the quote stores the factor used.
    // MI stops when the scheduled balance reaches 78% of the price.
    miFactorPct: ({ downPaymentPct }) => conventionalMiRate(downPaymentPct),
    miStopLtv: 0.78,
    source: "Homeowners Protection Act of 1998 (automatic termination at 78%)",
    lastVerified: "2026-12-27",
  },
};

export function vaFundingFeePct({ vaUse, vaExempt, downPaymentPct }) {
  if (vaExempt) return 0;
  const t = PROGRAM_RATES.VA.fundingFeePct[vaUse === "subsequent" ? "subsequent" : "first"];
  if (downPaymentPct >= 10) return t.from10;
  if (downPaymentPct >= 5) return t.from5;
  return t.under5;
}

// Interested party contribution (IPC) limits: seller concessions, primary
// residence, purchase. Same figures as the site's Seller Concessions deep dive
// (src/components/SellerConcessionsGrid.jsx), the only place the site states
// them. Over the limit blocks Save and Print for FHA, USDA and Conventional.
// VA only warns: its 4% applies to concessions beyond normal closing costs, so
// the limit here (closing costs plus 4% of the price, price standing in for
// the VA reasonable value) is an estimate, not the rule itself.
export const SELLER_CREDIT_LIMITS = {
  source: "Fannie Mae B3-4.1-02, HUD 4000.1, VA Lenders Handbook ch. 8, USDA HB-1-3555 (as summarized on the Seller Concessions deep dive)",
  lastVerified: "2026-12-27",
};

// The rule that applies, for the editor's IPC box.
export function ipcRule({ program, salesPrice, baseLoan }) {
  if (program === "FHA" || program === "USDA") return { pct: 6, basis: "of the price", blocks: true };
  if (program === "VA") return { pct: 4, basis: "of the price, plus normal closing costs", blocks: false };
  const ltv = salesPrice > 0 ? baseLoan / salesPrice : 1;
  if (ltv > 0.9) return { pct: 3, basis: "of the price (LTV over 90%)", blocks: true };
  if (ltv > 0.75) return { pct: 6, basis: "of the price (LTV over 75% to 90%)", blocks: true };
  return { pct: 9, basis: "of the price (LTV 75% or less)", blocks: true };
}

export function sellerCreditLimitCents({ program, salesPrice, baseLoan, closingCostsSubtotal }) {
  const { pct } = ipcRule({ program, salesPrice, baseLoan });
  const limit = Math.floor((salesPrice * pct) / 100);
  return program === "VA" ? closingCostsSubtotal + limit : limit;
}

// Fee sections and line numbers follow the owner's loan worksheet (the 800
// to 1300 series), so a quoted fee can be found by number with a customer.
// Prepaids (900) and escrow reserves (1000) are calculated, not fee rows; the
// printout numbers them with PREPAID_LINES.
export const FEE_SECTIONS = [
  { id: "800", label: "800. Items Payable in Connection with the Loan", first: 801, last: 835 },
  { id: "1100", label: "1100. Title Charges", first: 1101, last: 1199 },
  { id: "1200", label: "1200. Government Recording and Transfer Charges", first: 1201, last: 1299 },
  { id: "1300", label: "1300. Additional Settlement Charges", first: 1301, last: 1399 },
];
export const FEE_SECTION_IDS = FEE_SECTIONS.map((s) => s.id);

// Quotes saved under engine 1.0.0 used named sections. Read them as the
// worksheet series they belong to.
export const LEGACY_SECTIONS = { lender: "800", services: "800", title: "1100", government: "1200", other: "1300" };
export const normalizeSection = (id) => (FEE_SECTION_IDS.includes(id) ? id : LEGACY_SECTIONS[id] || "1300");

export const PREPAID_LINES = {
  points: "802", perDiem: "901", upfrontFHA: "902", upfrontUSDA: "902", upfrontVA: "905",
  insurancePrepaid: "903", taxPrepaid: "904", insuranceReserve: "1002", taxReserve: "1004", aggregateAdjustment: "1011",
};
export const upfrontLine = (program) => PREPAID_LINES[`upfront${program}`] || null;

// Upfront fee label by program, for the editor and the printout.
export function upfrontLabel(program) {
  if (program === "FHA") return "FHA Upfront Mortgage Insurance";
  if (program === "VA") return "VA Funding Fee";
  if (program === "USDA") return "USDA Upfront Guarantee Fee";
  return null;
}
export function monthlyMiLabel(program) {
  if (program === "FHA") return "FHA Mortgage Insurance";
  if (program === "USDA") return "USDA Annual Fee";
  if (program === "Conventional") return "Mortgage Insurance";
  return null;
}

// Residential (owner-occupied) assessment ratios, percent of market value, for
// the states the Cash to Close tool covers in detail (owner, 2026-12-31). A
// subdivision's taxes = price x assessment ratio x the city + county rate.
// Other states start at 100% (rate applied to market value); the field on the
// subdivision form is editable either way.
export const ASSESSMENT_RATIO_PCT = {
  TN: 25, // Tenn. Code Ann. 67-5-801 (residential property, 25%)
  GA: 40, // O.C.G.A. 48-5-7 (40% of fair market value)
  MS: 10, // Miss. Code Ann. 27-35-4 (Class I, owner-occupied residential, 10%)
  AL: 10, // Ala. Code 40-8-1 (Class III, residential, 10%)
  KY: 100, // Ky. Const. 172; KRS 132.690 (assessed at fair cash value)
};
export const ASSESSMENT_RATIO_SOURCE_CHECKED = "2026-12-31";
export const assessmentRatioFor = (state) => ASSESSMENT_RATIO_PCT[state] ?? 100;

// Monthly property tax in cents for a subdivision's rate: price x ratio x rate,
// to the cent a year, then one twelfth to the cent.
export function subdivisionTaxCents(priceCents, assessmentRatioPct, taxRatePct) {
  const annual = Math.round((Number(priceCents) || 0) * (Number(assessmentRatioPct) || 0) * (Number(taxRatePct) || 0) / 10000);
  return { annual, monthly: Math.round(annual / 12) };
}
