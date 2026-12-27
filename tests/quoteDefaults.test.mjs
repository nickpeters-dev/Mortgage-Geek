// Geek Log quote defaults: a new quote must start with the same fees and
// estimates the public Cash to Close tool shows.
//
// Expected values are not taken from the code under test. They are the
// figures the Cash to Close page rendered for a Tennessee FHA purchase,
// $425,000, 5% down (base loan $403,750), captured from the built page on
// 2026-12-27:
//   Lender's Title Insurance $1,715   Owner's Title Insurance $2,140
//   Transfer Tax $1,573 (rounded; $425,000 x 0.37% = $1,572.50)
//   Mortgage Recording Tax (TN) $462 (rounded; ($403,750 - $2,000) x 0.115% = $462.0125)
//   12 Months Homeowner's Insurance $1,488 (round($425,000 x 0.35%))
// and the page's fixed fee list (underwriting $990, processing $650,
// appraisal $800, verification $350, credit report $50, flood $15, tax
// service $80, settlement $500, title search $200, recording $125, wire and
// notary $75). Tax reserve months come from the CL Guide schedule the page
// cites (TN, January closing: 4). Interest days: closing day through month end.

import { test } from "node:test";
import assert from "node:assert/strict";
import { blankDraft, draftFromQuote, buildQuotePayload } from "../src/components/geeklog/quotes/quoteRecord.js";
import { applyAutoDefaults, countiesFor, autoFeeAmount } from "../src/components/geeklog/quotes/quoteDefaults.js";
import { computeQuote } from "../src/components/geeklog/quotes/quoteEngine.js";
import { validate, QUOTE_SCHEMA } from "../api/geeklog/_quoteSchema.js";

const TODAY = "2026-12-27";
function tnFha425() {
  const d = blankDraft(TODAY);
  d.inputs = { ...d.inputs, program: "FHA", salesPrice: 42500000, downPaymentPct: 5, ratePct: 6.25 };
  return d;
}
const feeBy = (fees, name) => fees.find((f) => f.name === name);

test("a new quote is a Tennessee closing 30 days out", () => {
  const d = blankDraft(TODAY);
  assert.equal(d.location.state, "TN");
  assert.equal(d.location.county, "All other counties");
  assert.equal(d.closingDate, "2027-01-26");
  assert.ok(countiesFor("TN").includes("Nashville/Davidson"));
  assert.ok(countiesFor("TX").includes("Harris/Houston"));
  assert.equal(countiesFor("ZZ"), null, "an unknown state falls back to a text field");
});

test("default fees: the Cash to Close list, numbered to the worksheet", () => {
  const fees = applyAutoDefaults(tnFha425()).inputs.fees;
  const want = [
    ["801", "Underwriting fee", 99000], ["801", "Processing fee", 65000], ["804", "Appraisal fee", 80000],
    ["805", "Credit report", 5000], ["806", "Tax service", 8000], ["807", "Flood certification", 1500],
    ["812", "Verification fee", 35000], ["1101", "Title search and exam", 20000], ["1101", "Wire and notary", 7500],
    ["1102", "Settlement or closing fee", 50000], ["1103", "Owner's title insurance", 214000],
    ["1104", "Lender's title insurance", 171500], ["1202", "Recording fees", 12500],
    ["1205", "State tax/stamps", 157250 + 46201],
  ];
  assert.deepEqual(fees.map((f) => [f.line, f.name, f.amount]), want);
  for (const f of fees) assert.equal(f.section, f.line.length === 3 ? "800" : `${f.line.slice(0, 2)}00`);
});

test("auto estimates: interest days, tax reserve months, insurance and taxes", () => {
  const i = applyAutoDefaults(tnFha425()).inputs;
  assert.equal(i.interestDays, 6, "Jan 26 through Jan 31");
  assert.equal(i.taxReserveMonths, 4, "TN, January closing");
  assert.equal(i.insuranceMonthly, 12400, "$1,488 / 12");
  assert.equal(i.taxMonthly, 26567, "round($425,000 x 0.75%) = $3,188 / 12");
  const nash = tnFha425();
  nash.location.county = "Nashville/Davidson";
  assert.equal(applyAutoDefaults(nash).inputs.taxMonthly, 33650, "round($425,000 x 0.95%) = $4,038 / 12 = $336.50");
});

test("formula fees follow the price until typed over, then keep the typed amount", () => {
  const d = tnFha425();
  d.inputs.salesPrice = 30000000; // $300,000, 5% down: base $285,000
  let fees = applyAutoDefaults(d).inputs.fees;
  // Lender's title: $100k x 0.5% + $185k x 0.4% = $1,240. Owner's: $580 + $200k x 0.48% = $1,540.
  assert.equal(feeBy(fees, "Lender's title insurance").amount, 124000);
  assert.equal(feeBy(fees, "Owner's title insurance").amount, 154000);
  const owners = feeBy(d.inputs.fees, "Owner's title insurance");
  d.inputs.fees = d.inputs.fees.map((f) => (f.id === owners.id ? { ...f, amount: 99900 } : f));
  d.feeTyped = { [owners.id]: true };
  fees = applyAutoDefaults(d).inputs.fees;
  assert.equal(feeBy(fees, "Owner's title insurance").amount, 99900);
  assert.equal(feeBy(fees, "Owner's title insurance").auto, undefined, "saved without its formula");
  assert.equal(autoFeeAmount("ownersTitle", d), 154000, "reset value");
});

test("typed-over estimates stay; escrow waiver only for Conventional with 20% down", () => {
  const d = tnFha425();
  d.auto = { ...d.auto, taxReserveMonths: false };
  d.inputs.taxReserveMonths = 9;
  assert.equal(applyAutoDefaults(d).inputs.taxReserveMonths, 9);
  d.waiveEscrows = true;
  assert.equal(applyAutoDefaults(d).inputs.taxReserveMonths, 9, "FHA cannot waive escrows");
  d.inputs = { ...d.inputs, program: "Conventional", downPaymentPct: 20 };
  const w = applyAutoDefaults(d).inputs;
  assert.equal(w.taxReserveMonths, 0);
  assert.equal(w.insuranceReserveMonths, 0);
});

test("a default quote saves: payload validates and editor state does not travel", () => {
  const eff = applyAutoDefaults(tnFha425());
  const { results, checks } = computeQuote(eff.inputs, eff.overrides, { quoteDate: eff.quoteDate });
  assert.deepEqual(checks.errors, []);
  const payload = buildQuotePayload(eff, results);
  assert.equal(validate(payload, QUOTE_SCHEMA, "quote"), null);
  const json = JSON.stringify(payload);
  for (const k of ["feeTyped", "waiveEscrows", "\"auto\":{"]) assert.ok(!json.includes(k), k);
  assert.ok(json.includes('"line":"1205"'));
  assert.ok(json.includes('"auto":"stateTaxes"'));
  assert.notEqual(validate({ ...payload, options: [{ ...payload.options[0], inputs: { ...payload.options[0].inputs, fees: [{ name: "X", section: "800", line: "80A", amount: 1 }] } }] }, QUOTE_SCHEMA, "quote"), null, "line must be digits");
});

test("Duplicate as New Quote keeps saved estimates (auto off)", () => {
  const eff = applyAutoDefaults(tnFha425());
  const { results } = computeQuote(eff.inputs, {}, { quoteDate: TODAY });
  const rec = { ...buildQuotePayload(eff, results), number: "Q-0001" };
  const dup = draftFromQuote(rec, "2027-02-10");
  assert.equal(Object.values(dup.auto).some(Boolean), false);
  assert.equal(applyAutoDefaults(dup).inputs.taxReserveMonths, 4);
});
