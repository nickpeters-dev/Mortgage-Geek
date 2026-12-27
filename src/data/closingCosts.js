// Cash to Close estimate rules, shared by the public Cash to Close tool
// (src/pages/CashToClosePage.jsx) and the Geek Log quote engine defaults
// (src/components/geeklog/quotes/quoteDefaults.js). Moved here verbatim from
// CashToClosePage.jsx so both read one copy. Change a figure here and both
// change together.
//
// Pure data and functions: no React, no network. Amounts are dollars.

import { fmt } from "../utils/format.js";
import { CASH_STATE_DEFAULT_TAX_RATES, CASH_STATE_METROS } from "./taxRates.js";

// Tax reserves prepaid schedule by state — # of months collected based on closing month
// From CL Guide National Taxes Matrix v32, defaulting to "all remaining" schedule
// For 2/13 splits, use 13 (more conservative)

export const TAX_RESERVE_SCHEDULE = {
  TN: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  GA: { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
  MS: { 1:3, 2:4, 3:5, 4:6, 5:7, 6:8, 7:9, 8:10, 9:11, 10:12, 11:12, 12:2 },
  AR: { 1:12, 2:1, 3:2, 4:3, 5:4, 6:5, 7:6, 8:7, 9:8, 10:9, 11:10, 12:11 },
  KY: { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
  // ⚠ Auto-extracted, pending hand-verification
  AL: { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
  AZ: { 1:6, 2:2, 3:2, 4:5, 5:5, 6:5, 7:6, 8:7, 9:2, 10:3, 11:4, 12:5 },
  CA: { 1:2, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 8:8, 9:9, 10:5, 11:5, 12:6 },
  CO: { 1:4, 2:5, 3:6, 4:2, 5:2, 6:3, 7:4, 8:5, 9:6, 10:2, 11:2, 12:3 },
  DE: { 1:7, 2:8, 3:9, 4:10, 5:11, 6:12, 7:13, 8:2, 9:3, 10:4, 11:5, 12:6 },
  FL: { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:12, 9:13, 10:13, 11:3, 12:4 },
  HI: { 1:2, 2:3, 3:4, 4:5, 5:6, 6:7, 7:2, 8:3, 9:4, 10:5, 11:6, 12:1 },
  IA: { 1:7, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 8:2, 9:3, 10:4, 11:5, 12:6 },
  IL: { 1:7, 2:8, 3:9, 4:10, 5:5, 6:6, 7:7, 8:2, 9:3, 10:4, 11:5, 12:6 },
  IN: { 1:5, 2:6, 3:7, 4:2, 5:3, 6:4, 7:5, 8:6, 9:7, 10:2, 11:3, 12:4 },
  KS: { 1:5, 2:6, 3:7, 4:2, 5:3, 6:4, 7:5, 8:6, 9:7, 10:8, 11:3, 12:4 },
  LA: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  MD: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:3, 7:4, 8:5, 9:6, 10:7, 11:8, 12:3 },
  MN: { 1:6, 2:7, 3:2, 4:3, 5:4, 6:5, 7:6, 8:7, 9:2, 10:3, 11:4, 12:5 },
  MO: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  NC: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  NE: { 1:3, 2:4, 3:5, 4:6, 5:7, 6:2, 7:3, 8:4, 9:5, 10:6, 11:7, 12:8 },
  NJ: { 1:2, 2:3, 3:4, 4:2, 5:3, 6:4, 7:2, 8:3, 9:4, 10:2, 11:3, 12:4 },
  NM: { 1:6, 2:7, 3:2, 4:3, 5:4, 6:5, 7:6, 8:7, 9:8, 10:9, 11:4, 12:5 },
  NV: { 1:2, 2:1, 3:2, 4:3, 5:4, 6:3, 7:3, 8:2, 9:2, 10:2, 11:2, 12:2 },
  OH: { 1:2, 2:3, 3:4, 4:5, 5:6, 6:2, 7:3, 8:4, 9:5, 10:6, 11:7, 12:8 },
  OK: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:13, 12:13 },
  OR: { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:12, 9:13, 10:2, 11:3, 12:4 },
  PA: { 1:11, 2:12, 3:13, 4:2, 5:3, 6:4, 7:5, 8:6, 9:7, 10:8, 11:9, 12:10 },
  SC: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  TX: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:13, 12:13 },
  UT: { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:12, 9:13, 10:2, 11:3, 12:4 },
  VA: { 1:3, 2:4, 3:5, 4:6, 5:2, 6:3, 7:4, 8:5, 9:6, 10:7, 11:8, 12:2 },
  WA: { 1:6, 2:7, 3:2, 4:3, 5:4, 6:5, 7:6, 8:2, 9:2, 10:3, 11:4, 12:5 },
  WI: { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  WV: { 1:7, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 8:2, 9:3, 10:4, 11:5, 12:6 },
};

// Reasonable national fallback schedule for any state without verified data
export const FALLBACK_SCHEDULE = { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 };

// States where the reserve schedule is an approximation (not from the CL Guide matrix).
// These states are not covered by Davidson Homes Mortgage's title company reference,
// so we apply the fallback pattern and disclose it to the user. If an authoritative
// schedule becomes available, add the state to TAX_RESERVE_SCHEDULE and remove from here.
export const UNVERIFIED_RESERVES_STATES = new Set(["MA", "CT", "RI", "NH", "VT", "ME", "DC", "NY", "MI", "ND", "SD", "ID", "MT", "WY", "AK"]);

// Metro-level reserve schedule overrides for sub-jurisdictions that run on different
// tax collection calendars than the state default. When a metro is listed here, its
// schedule is used instead of the state default. Verified from CL Guide Matrix v32.
// Only populated for metros where data is confirmed. Southeast region verified.
export const METRO_RESERVE_OVERRIDES = {
  // TN: "Roane County and Kingsport, Jefferson, and Kingston Cities" use a different schedule (taxes due December)
  // The default "All remaining cities/counties" schedule applies everywhere else.
  // None of our current TN metros fall in the Roane/Kingsport subset, so no override needed yet.

  // GA: 4 distinct schedules across sub-jurisdictions
  GA: {
    // DeKalb and Newton Counties (taxes due Sep & Nov)
    "DeKalb County": { 1:11, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:6, 9:7, 10:8, 11:9, 12:10 },
    // Cobb, Fulton, Gwinnett, and Muscogee Counties (taxes due October)
    "Atlanta/Fulton":   { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
    "Cobb County":      { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
    "Gwinnett County":  { 1:6, 2:7, 3:8, 4:9, 5:10, 6:11, 7:12, 8:13, 9:2, 10:3, 11:4, 12:5 },
    // Cherokee, Forsyth fall into "Barrow, Bryan, Cherokee, Clayton..." (taxes due Nov)
    "Cherokee County":  { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:12, 9:13, 10:2, 11:3, 12:4 },
    "Forsyth County":   { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10, 7:11, 8:12, 9:13, 10:2, 11:3, 12:4 },
    // "All other counties" uses the "Coweta, Dougherty, Houston..." schedule (due Dec)
    "All other counties": { 1:4, 2:5, 3:6, 4:7, 5:8, 6:9, 7:10, 8:11, 9:12, 10:13, 11:2, 12:3 },
  },

  // NC: 3 distinct schedules
  NC: {
    // Guilford County and Greensboro City (due August)
    "Guilford/Greensboro": { 1:8, 2:9, 3:10, 4:11, 5:12, 6:13, 7:2, 8:3, 9:4, 10:5, 11:6, 12:7 },
    // "All remaining counties/cities" default (due December) — what our current NC metros use
    // No override needed for Mecklenburg, Wake, Durham, Buncombe — they use the state default
  },

  // IL: Cook County has a different tax calendar (taxes due March/Sep) vs rest of state (June/Sep)
  IL: {
    "Cook/Chicago": { 1:2, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 8:2, 9:2, 10:3, 11:4, 12:5 },
    // DuPage, Lake, Will, Kane, McHenry use the "all remaining" state default
  },

  // OH: 6+ sub-jurisdictions based on county tax due dates. Biggest metros get overrides.
  OH: {
    // Cuyahoga County/Cleveland (taxes due Dec/June)
    "Cuyahoga/Cleveland": { 1:4, 2:5, 3:6, 4:7, 5:2, 6:3, 7:4, 8:5, 9:6, 10:7, 11:2, 12:3 },
    // Franklin County/Columbus (taxes due Jan/June)
    "Franklin/Columbus": { 1:3, 2:4, 3:5, 4:6, 5:2, 6:3, 7:4, 8:5, 9:6, 10:7, 11:8, 12:2 },
    // Hamilton County/Cincinnati (taxes due March/Aug, in Butler/Mahoning group)
    "Hamilton/Cincinnati": { 1:2, 2:2, 3:3, 4:4, 5:5, 6:6, 7:2, 8:2, 9:3, 10:4, 11:5, 12:6 },
    // Summit/Akron, Montgomery/Dayton, Lucas/Toledo are in the largest group (Feb/July) = state default
  },
};

// Months of property tax collected into escrow at closing, by state, county
// and closing month (1-12). Metro override first, then the state schedule,
// then the national fallback.
export function taxReserveMonthsFor(stateCode, taxMetro, closingMonth) {
  const metroOverride = METRO_RESERVE_OVERRIDES[stateCode]?.[taxMetro];
  return metroOverride?.[closingMonth]
    ?? TAX_RESERVE_SCHEDULE[stateCode]?.[closingMonth]
    ?? FALLBACK_SCHEDULE[closingMonth];
}
export const usesMetroReserveSchedule = (stateCode, taxMetro) => !!METRO_RESERVE_OVERRIDES[stateCode]?.[taxMetro];

// Lender fee defaults, the same for every loan program.
export const DEFAULT_LENDER_FEES = {
  underwriting: 990,
  processing: 650,
  appraisal: 800,
  verification: 350,
  creditReport: 50,
  floodCert: 15,
  taxService: 80,
};

// Flat title and settlement fees.
export const DEFAULT_TITLE_FEES = {
  settlementFee: 500,
  titleSearch: 200,
  recordingFee: 125,
  wireNotary: 75,
};

// Homeowner's insurance estimate: price x 0.35% a year (matches calculator).
export const insuranceAnnualFor = (homePrice) => Math.round(homePrice * 0.0035);

// Property tax rate (decimal) for a state and county.
export function propertyTaxRateFor(stateCode, taxMetro) {
  const hasMetros = !!CASH_STATE_METROS[stateCode];
  return hasMetros
    ? (CASH_STATE_METROS[stateCode]?.metros?.[taxMetro] ?? CASH_STATE_DEFAULT_TAX_RATES[stateCode] ?? 0.008)
    : (CASH_STATE_DEFAULT_TAX_RATES[stateCode] ?? 0.008);
}

// Days of prepaid interest: the closing day through the end of its month.
export function prepaidInterestDaysFor(closeDate) {
  const closeDateObj = new Date(closeDate + "T00:00:00");
  const daysInMonth = new Date(closeDateObj.getFullYear(), closeDateObj.getMonth() + 1, 0).getDate();
  return daysInMonth - closeDateObj.getDate() + 1;
}

// Title & Escrow — rates approximated from First American filed schedules for our 5 states
// Lender's title: tiered rate, declines as loan amount grows (industry standard)
// Roughly: $5/$1k on first $100k, $4/$1k on next $400k, $3/$1k above $500k
export function calcLendersTitle(loan) {
  if (loan <= 0) return 0;
  let total = 0;
  const tier1 = Math.min(loan, 100000);
  total += tier1 * 0.005;
  if (loan > 100000) {
    const tier2 = Math.min(loan - 100000, 400000);
    total += tier2 * 0.004;
  }
  if (loan > 500000) {
    const tier3 = loan - 500000;
    total += tier3 * 0.003;
  }
  return Math.max(250, total);
}
// Owner's title: similar tiered structure, slightly higher (covers full equity not just loan)
export function calcOwnersTitle(price) {
  if (price <= 0) return 0;
  let total = 0;
  const tier1 = Math.min(price, 100000);
  total += tier1 * 0.0058;
  if (price > 100000) {
    const tier2 = Math.min(price - 100000, 400000);
    total += tier2 * 0.0048;
  }
  if (price > 500000) {
    const tier3 = price - 500000;
    total += tier3 * 0.0038;
  }
  return Math.max(300, total);
}

// Buyer's share of transfer taxes, plus the mortgage recording tax where a
// state has one. Returns dollars and the note Cash to Close shows.
export function transferTaxesFor({ stateCode, taxMetro, homePrice, baseLoan }) {
  // Transfer taxes by state — buyer's portion only
  // TN: $0.37/$100 of value, paid by buyer (Tennessee Realty Transfer Tax)
  // GA: $1.00/$1000, paid by SELLER (no buyer impact for purchase)
  // MS: No state transfer tax
  // AR: $3.30/$1000, typically split or paid by buyer
  // KY: $0.50/$500 ($1.00/$1000), paid by SELLER
  let transferTax = 0, transferTaxNote = "";
  if (stateCode === "TN") { transferTax = homePrice * 0.0037; transferTaxNote = "TN Realty Transfer Tax: $0.37 per $100 of value"; }
  else if (stateCode === "GA") { transferTax = homePrice * 0.001; transferTaxNote = "GA Real Estate Transfer Tax: $1.00 per $1,000 of value (customarily paid by seller, but shown here as buyer cost — confirm with your contract)"; }
  else if (stateCode === "MS") { transferTax = 0; transferTaxNote = "Mississippi has no state transfer tax"; }
  else if (stateCode === "AR") { transferTax = homePrice * 0.0033; transferTaxNote = "AR Real Estate Transfer Tax: $3.30 per $1,000 of value"; }
  else if (stateCode === "KY") { transferTax = homePrice * 0.001; transferTaxNote = "KY Real Estate Transfer Tax: $0.50 per $500 of value (customarily paid by seller, but shown here as buyer cost — confirm with your contract)"; }
  else if (stateCode === "AL") { transferTax = baseLoan * 0.0015; transferTaxNote = "AL Mortgage Recording Tax: $0.15 per $100 of loan amount (buyer pays). Deed transfer tax of $0.50 per $500 is customarily paid by seller."; }
  else if (stateCode === "FL") { transferTax = baseLoan * 0.002; transferTaxNote = "FL Intangible Tax on Mortgage: $2.00 per $1,000 of loan (buyer pays). Documentary stamps on deed ($0.70 per $100 of price) are customarily paid by seller — Miami-Dade rate differs."; }
  else if (stateCode === "NC") { transferTax = homePrice * 0.002; transferTaxNote = "NC Excise Tax: $1.00 per $500 of value (customarily paid by seller, but shown here as buyer cost — confirm with your contract). 7 NC counties add a local 1% land transfer tax."; }
  else if (stateCode === "SC") { transferTax = homePrice * 0.0037; transferTaxNote = "SC Deed Recording Fee: $1.85 per $500 of value ($1.30 state + $0.55 county). Customarily paid by seller, but shown here as buyer cost — confirm with your contract."; }
  else if (stateCode === "VA") { transferTax = (homePrice * 0.0025) + (baseLoan * 0.0025); transferTaxNote = "VA State Recordation Tax: $0.25 per $100 of price (buyer/grantee pays) + $0.25 per $100 of loan amount (buyer pays mortgage tax). Grantor tax of $0.50 per $500 is paid by seller."; }
  else if (stateCode === "WV") { transferTax = homePrice * 0.0022; transferTaxNote = "WV Excise Tax: $1.10 per $500 of value (customarily paid by seller per WV Code §11-22-2, but shown here as buyer cost — confirm with your contract)."; }
  else if (stateCode === "MD") { transferTax = homePrice * 0.0075; transferTaxNote = "MD Transfer + Recordation Taxes: ~1.5% total (state 0.5% + county 0.5-1.5% + recordation 0.5-1.4%). Customarily split 50/50 between buyer and seller — ~0.75% shown as buyer's share. Baltimore City highest (~3% total). First-time MD homebuyers: state portion paid by seller."; }
  else if (stateCode === "DE") { transferTax = homePrice * 0.02; transferTaxNote = "DE Realty Transfer Tax: 4% total (2% state + up to 2% county/city), customarily split 50/50 — 2% shown as buyer's share. First-time DE buyers may qualify for a credit reducing rate by 0.5% (up to $2,000 on first $400k)."; }
  else if (stateCode === "NJ") { transferTax = homePrice >= 1000000 ? homePrice * 0.01 : 0; transferTaxNote = homePrice >= 1000000 ? "NJ Mansion Tax: 1% on properties $1M+ (buyer pays). Realty Transfer Fee (~0.4-0.6%) is paid by seller." : "NJ Realty Transfer Fee is paid by seller on the full sale. Buyer only pays the 1% 'Mansion Tax' on properties $1M or more — this purchase is below that threshold."; }
  else if (stateCode === "PA") { transferTax = homePrice * 0.01; transferTaxNote = "PA Realty Transfer Tax: 2% total (1% state + 1% local), customarily split 50/50 — 1% shown as buyer's share. Pittsburgh (5% total) and Philadelphia (4.578% total, effective July 2025) are much higher. Philadelphia adds a $256.75 deed recording fee."; }
  else if (stateCode === "DC") { transferTax = homePrice * 0.0145; transferTaxNote = "DC Recordation Tax (buyer pays): 1.45% on prices $400k+, 1.10% below. Seller separately pays a 1.45% (or 1.10%) transfer tax. First-time DC buyers may qualify for a reduced 0.725% recordation tax (income limits apply, max price $777k as of 10/1/25)."; }
  else if (stateCode === "NY") { transferTax = baseLoan * 0.018; transferTaxNote = "NY Mortgage Recording Tax (buyer pays): ~1.8% on loan amount. NYC rate is ~1.925%. State transfer tax of 0.4% is paid by seller; NYC adds RPTT 1-2.625% also typically seller-paid. Mansion tax (buyer) 1-3.9% on homes $1M+."; }
  else if (stateCode === "MA") { transferTax = 0; transferTaxNote = "MA Excise Tax: $2.28 per $500 of value (~0.456%), paid entirely by seller. Buyer owes no state transfer tax in Massachusetts."; }
  else if (stateCode === "CT") { transferTax = 0; transferTaxNote = "CT Conveyance Tax: 0.75% (under $800k) / 1.25% ($800k–$2.5M) / 2.25% (over $2.5M) + 0.25–0.5% municipal. Paid entirely by seller. Buyer owes no state conveyance tax in Connecticut."; }
  else if (stateCode === "RI") { transferTax = 0; transferTaxNote = "RI Real Estate Conveyance Tax: $2.30 per $500 of value (~0.46%), $4.60/$500 over $800k. Paid entirely by seller. Buyer owes no state conveyance tax in Rhode Island."; }
  else if (stateCode === "NH") { transferTax = homePrice * 0.0075; transferTaxNote = "NH Real Estate Transfer Tax: $0.75 per $100 of value (0.75% on buyer). NH is unique — both buyer and seller each pay the full 0.75% separately, effectively a 1.5% total tax on the transaction."; }
  else if (stateCode === "VT") {
    // Primary residence assumed: 0.5% on first $100k + 1.45% above
    const first100k = Math.min(homePrice, 100000);
    const above100k = Math.max(homePrice - 100000, 0);
    transferTax = (first100k * 0.005) + (above100k * 0.0145);
    transferTaxNote = "VT Property Transfer Tax (buyer pays): 0.5% on first $100k + 1.45% on remainder (primary residence). Non-primary residences: flat 1.45%. VT also charges a 0.2% Clean Water Surcharge on most transfers.";
  }
  else if (stateCode === "ME") {
    // 0.44% split 50/50 = 0.22% buyer. Luxury tier over $1M effective 11/1/25
    const standard = Math.min(homePrice, 1000000) * 0.0022;
    const luxury = Math.max(homePrice - 1000000, 0) * 0.006; // $6/$500 over $1M, split 50/50 = 0.6%
    transferTax = standard + luxury;
    transferTaxNote = "ME Real Estate Transfer Tax: $2.20 per $500 of value (~0.44%), split 50/50 between buyer and seller — 0.22% shown as buyer's share. Effective Nov 1, 2025: $6.00/$500 (~1.2%) applies to the portion above $1M (0.6% buyer's share).";
  }
  else if (stateCode === "CO") { transferTax = homePrice * 0.0001; transferTaxNote = "CO Documentary Fee: $0.01 per $100 of value (0.01%). Colorado has no state transfer tax (blocked by TABOR in 1992). Some resort municipalities (Aspen, Vail, Breckenridge, Crested Butte, Telluride) charge additional local transfer taxes of up to 2% — confirm with your agent if purchasing in those areas."; }
  else if (stateCode === "UT") { transferTax = 0; transferTaxNote = "Utah has no state or local real estate transfer tax."; }
  else if (stateCode === "NM") { transferTax = 0; transferTaxNote = "New Mexico has no state real estate transfer tax."; }
  else if (stateCode === "AZ") { transferTax = 2; transferTaxNote = "AZ Transfer Fee: flat $2 per transaction (essentially zero). Arizona has no percentage-based state transfer tax."; }
  else if (stateCode === "NV") {
    // Clark County (Vegas) higher rate ~0.51%, other counties ~0.39%. Seller pays.
    const isClark = taxMetro === "Clark/Las Vegas";
    transferTax = isClark ? homePrice * 0.0051 : homePrice * 0.0039;
    transferTaxNote = `NV Real Property Transfer Tax: ~${isClark ? "0.51%" : "0.39%"} in ${isClark ? "Clark County (Vegas/Henderson)" : "counties outside Clark"}. Customarily paid by seller, but shown here as buyer cost — confirm with your contract.`;
  }
  else if (stateCode === "ID") { transferTax = 0; transferTaxNote = "Idaho has no state real estate transfer tax."; }
  else if (stateCode === "MT") { transferTax = 0; transferTaxNote = "Montana has no state real estate transfer tax."; }
  else if (stateCode === "WY") { transferTax = 0; transferTaxNote = "Wyoming has no state real estate transfer tax."; }
  else if (stateCode === "IL") {
    // Chicago: buyer pays the 1.05% CTA portion of the city tax. Elsewhere: seller pays everything.
    const isChicago = taxMetro === "Cook/Chicago";
    transferTax = isChicago ? homePrice * 0.0105 : 0;
    transferTaxNote = isChicago
      ? "Chicago Real Property Transfer Tax: buyer pays the $3.75 per $500 CTA portion (1.05% of price). Seller pays the $3.00 per $500 city portion + state $0.50/$500 + Cook County $0.25/$500. Total Chicago transfer tax is ~1.50%."
      : "IL Real Estate Transfer Tax: $0.50 per $500 state (~0.10%) + $0.25 per $500 county. Customarily paid entirely by seller outside of Chicago. Some municipalities add their own tax.";
  }
  else if (stateCode === "IN") { transferTax = 0; transferTaxNote = "Indiana has no state real estate transfer tax."; }
  else if (stateCode === "OH") { transferTax = 0; transferTaxNote = "OH Conveyance Fee: $1.00 per $1,000 state + up to $3.00 per $1,000 county (~0.10-0.40% total). Customarily paid entirely by seller."; }
  else if (stateCode === "MI") { transferTax = 0; transferTaxNote = "MI Real Estate Transfer Tax: $3.75 per $500 state + $0.55 per $500 county (~0.86% total). Customarily paid entirely by seller per MCL 207.523."; }
  else if (stateCode === "WI") { transferTax = 0; transferTaxNote = "WI Real Estate Transfer Fee: $0.30 per $100 of value (~0.30%). Paid entirely by seller per Wisconsin statute — buyer owes no transfer fee."; }
  else if (stateCode === "MN") { transferTax = baseLoan * 0.0023; transferTaxNote = "MN Mortgage Registry Tax (buyer pays): 0.23% of loan amount. Separately, sellers pay a Deed Tax of 0.33% on the sale price. Hennepin and Ramsey counties add a 0.01% Environmental Response Fund Tax."; }
  else if (stateCode === "TX") { transferTax = 0; transferTaxNote = "Texas has no state real estate transfer tax. Buyers owe only standard recording fees (typically $30-50)."; }
  else if (stateCode === "LA") {
    // New Orleans: $325 flat documentary tax
    const isNOLA = taxMetro === "Orleans/New Orleans";
    transferTax = isNOLA ? 325 : 0;
    transferTaxNote = isNOLA
      ? "New Orleans Documentary Transaction Tax: flat $325 fee on all Orleans Parish transfers. Louisiana has no state-level transfer tax."
      : "Louisiana has no state real estate transfer tax. New Orleans charges a $325 flat documentary tax; other parishes do not.";
  }
  else if (stateCode === "OK") { transferTax = 0; transferTaxNote = "OK Documentary Stamp Tax: $0.75 per $500 of value (~0.15%). Customarily paid entirely by seller."; }
  else if (stateCode === "KS") { transferTax = 0; transferTaxNote = "Kansas has no state real estate transfer tax. The KS Mortgage Registration Tax was phased out in 2019 and is no longer charged."; }
  else if (stateCode === "NE") { transferTax = 0; transferTaxNote = "NE Documentary Stamp Tax: $2.25 per $1,000 of value (~0.225%). Customarily paid entirely by seller."; }
  else if (stateCode === "IA") { transferTax = Math.max(0, (homePrice - 500) * 0.0016); transferTaxNote = "IA Real Estate Transfer Tax: $0.80 per $500 of value (~0.16%), with the first $500 exempt. Buyer customarily pays per Iowa convention, though this is negotiable in the purchase contract."; }
  else if (stateCode === "MO") { transferTax = 0; transferTaxNote = "Missouri has no state real estate transfer tax. Buyers owe only standard recording fees."; }
  else if (stateCode === "ND") { transferTax = 0; transferTaxNote = "North Dakota has no state real estate transfer tax."; }
  else if (stateCode === "SD") { transferTax = 0; transferTaxNote = "SD Real Estate Transfer Fee: $0.50 per $500 of value (~0.10%). Customarily paid entirely by seller."; }
  else if (stateCode === "HI") { transferTax = 0; transferTaxNote = "HI Conveyance Tax: tiered 0.10%-1.00% for owner-occupants and 0.15%-1.25% for non-owner-occupants. Customarily paid entirely by seller. Rates increase for higher-value properties — sub-$600k properties are taxed at the lowest 0.10% tier."; }
  else if (stateCode === "AK") { transferTax = 0; transferTaxNote = "Alaska has no state real estate transfer tax. Some municipalities may charge small recording fees but no transfer tax."; }
  else if (stateCode === "OR") { transferTax = 0; transferTaxNote = "Oregon has no statewide real estate transfer tax. Washington County (which includes Beaverton and parts of Portland metro) charges a local transfer tax of 0.1% — confirm with your closing agent if purchasing there."; }
  else if (stateCode === "WA") { transferTax = 0; transferTaxNote = "WA Real Estate Excise Tax (REET): graduated state rate 1.1% (up to $525k) / 1.28% ($525k-$1.525M) / 2.75% ($1.525M-$3.025M) / 3.0% (over $3.025M), plus local REET ~0.5%. Paid by seller per RCW 82.45, though buyer is technically liable if seller doesn't pay. Combined rate typically 1.6% to 3.5%+ on the sale price."; }
  else if (stateCode === "CA") {
    // CA: county base 0.11% (seller pays). City taxes vary wildly.
    // SoCal convention: seller pays everything → buyer $0
    // NorCal convention (Oakland, Berkeley, etc.): city tax split 50/50 → buyer pays half
    // San Francisco: seller pays entire amount (unique full-seller-pays SF convention)
    // LA City with Mansion Tax: ULA 4%/5.5% on high-value sales
    const m = taxMetro;
    if (m === "Oakland") {
      // Oakland Measure U tiered: 1.0% ≤$300k, 1.5% ≤$2M, 1.75% ≤$5M, 2.5% >$5M. Split 50/50.
      const rate = homePrice <= 300000 ? 0.01 : homePrice <= 2000000 ? 0.015 : homePrice <= 5000000 ? 0.0175 : 0.025;
      transferTax = homePrice * rate * 0.5; // buyer's half
      transferTaxNote = `Oakland Real Property Transfer Tax: tiered ${(rate*100).toFixed(2)}% for this price range. Per NorCal convention, city transfer tax is split 50/50 between buyer and seller — buyer's half shown. Seller also pays the 0.11% county base tax. First-time low/moderate-income buyers may get 0.5% discount.`;
    } else if (m === "Berkeley") {
      // Berkeley: 1.5% ≤$1.5M, 2.5% >$1.5M. Split 50/50.
      const rate = homePrice <= 1500000 ? 0.015 : 0.025;
      transferTax = homePrice * rate * 0.5;
      transferTaxNote = `Berkeley Real Property Transfer Tax: ${(rate*100).toFixed(1)}% (${homePrice <= 1500000 ? "sales ≤$1.5M" : "sales >$1.5M"}). Per NorCal convention, city tax is split 50/50 — buyer's half shown. Measure W will raise rates on $1.6M+ transfers effective January 2027.`;
    } else if (m === "LA City Mansion Tax ($5.3M+)") {
      // LA City ULA: 4% on $5.3M-$10.6M, 5.5% on $10.6M+. Base 0.45% applies to all.
      // Seller pays per SoCal convention, but at this price point borrowers often ask about it.
      const ulaRate = homePrice >= 10600000 ? 0.055 : homePrice >= 5300000 ? 0.04 : 0;
      const ulaTax = homePrice * ulaRate;
      transferTax = 0; // SoCal: seller pays
      transferTaxNote = homePrice >= 5300000
        ? `LA City Measure ULA "Mansion Tax" applies: ${(ulaRate*100).toFixed(1)}% on this sale (~${fmt(ulaTax)}) plus 0.45% base city tax plus 0.11% county tax. Per SoCal convention, all transfer taxes are paid by the seller — shown as $0 to buyer. Thresholds adjust annually; effective 7/1/26 thresholds become $5.4M/$10.9M.`
        : `LA City Mansion Tax threshold is $5,300,000. This sale is below the ULA threshold — only the 0.45% base city tax + 0.11% county tax apply (total ~0.56%). Per SoCal convention, all transfer taxes are paid by the seller — shown as $0 to buyer.`;
    } else if (m === "San Francisco City") {
      transferTax = 0;
      transferTaxNote = "San Francisco Real Property Transfer Tax: tiered 0.25%-6.00% (0.5% ≤$250k, 0.68% to $1M, 0.75% to $5M, 2.25% to $10M, 2.75% to $25M, 3.0% >$25M). Paid entirely by seller per SF convention. SF has no county-level transfer tax (the city rate includes it).";
    } else if (["Los Angeles City (≤$5.3M)", "Santa Monica", "Culver City", "Beverly Hills", "Pasadena (LA County)", "Long Beach", "LA County (other cities)", "San Diego County", "Orange County", "Riverside County", "San Bernardino County", "Ventura County", "Sacramento County", "Fresno County"].includes(m)) {
      transferTax = 0;
      transferTaxNote = "CA County Documentary Transfer Tax: $1.10 per $1,000 of value (0.11%). Per Southern California convention, transfer taxes are paid entirely by the seller — shown as $0 to buyer. Some cities (Santa Monica $3/$1k, Culver City tiered 0.45%-4%, Los Angeles 0.45% + ULA) add their own taxes, also seller-paid.";
    } else {
      // Northern CA default (non-SF, non-Oakland/Berkeley): county tax split 50/50
      transferTax = homePrice * 0.00055; // half of 0.11%
      transferTaxNote = "CA County Documentary Transfer Tax: $1.10 per $1,000 of value (0.11%). Per Northern California convention, the county tax is commonly split 50/50 between buyer and seller — buyer's half (0.055%) shown. Any city-specific transfer taxes follow local custom.";
    }
  }
  else { transferTax = 0; transferTaxNote = `⚠️ Transfer tax for ${stateCode} not yet verified — confirm with your closing attorney. This estimate currently excludes any state-level transfer tax.`; }

  // Mortgage recording tax (TN has one!)
  let mortgageTax = 0;
  if (stateCode === "TN") { mortgageTax = Math.max(0, (baseLoan - 2000) * 0.00115); } // $0.115/$100 over $2k
  return { transferTax, transferTaxNote, mortgageTax };
}
