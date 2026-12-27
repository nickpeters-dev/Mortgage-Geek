// Program rates and limits for the Geek Log quote engine. One file, one place
// to change a rate. Every value carries its source and the date it was last
// checked against that source. The public calculators read the same FHA table
// from src/utils/mortgageMath.js; tests/quoteEngine.test.mjs asserts the two
// agree, so they cannot drift apart silently.
//
// Pure data and small lookups: no React, no network.

import { fhaMiRate } from "../../../utils/mortgageMath.js";

export const QUOTE_ENGINE_VERSION = "1.0.0";

export const QUOTE_PROGRAMS = ["Conventional", "FHA", "VA", "USDA"];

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
    // The MI factor is typed per quote (it depends on credit score and the MI
    // company). MI stops when the scheduled balance reaches 78% of the price.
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

// Seller concession limits, primary residence, purchase. Used only for a
// non-blocking warning. Same figures as the site's Seller Concessions deep
// dive (src/components/SellerConcessionsGrid.jsx). VA's 4% applies to
// concessions beyond normal closing costs, so the VA limit here is the fee
// total plus 4% of the price (price stands in for the VA reasonable value).
export const SELLER_CREDIT_LIMITS = {
  source: "Fannie Mae B3-4.1-02, HUD 4000.1, VA Lenders Handbook ch. 8, USDA HB-1-3555 (as summarized on the Seller Concessions deep dive)",
  lastVerified: "2026-12-27",
};

export function sellerCreditLimitCents({ program, salesPrice, baseLoan, closingCostsSubtotal }) {
  const pct = (p) => Math.floor((salesPrice * p) / 100);
  if (program === "FHA" || program === "USDA") return pct(6);
  if (program === "VA") return closingCostsSubtotal + pct(4);
  const ltv = salesPrice > 0 ? baseLoan / salesPrice : 1;
  if (ltv > 0.9) return pct(3);
  if (ltv > 0.75) return pct(6);
  return pct(9);
}

// Fee sections. Our own grouping, deliberately not the Loan Estimate's.
export const FEE_SECTIONS = [
  { id: "lender", label: "Lender fees" },
  { id: "services", label: "Appraisal, inspections and reports" },
  { id: "title", label: "Title and settlement" },
  { id: "government", label: "Recording and transfer taxes" },
  { id: "other", label: "Other costs" },
];
export const FEE_SECTION_IDS = FEE_SECTIONS.map((s) => s.id);

// Upfront fee label by program, for the editor and the printout.
export function upfrontLabel(program) {
  if (program === "FHA") return "FHA upfront mortgage insurance";
  if (program === "VA") return "VA funding fee";
  if (program === "USDA") return "USDA upfront guarantee fee";
  return null;
}
export function monthlyMiLabel(program) {
  if (program === "FHA") return "FHA mortgage insurance";
  if (program === "USDA") return "USDA annual fee";
  if (program === "Conventional") return "Mortgage insurance";
  return null;
}
