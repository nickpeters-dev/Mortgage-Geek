// Quotes API privacy and auth tests.
//
// 1. The client serializer and the server allow-list name the same fields.
// 2. A customer name and street address never make it into a payload, and the
//    server rejects them anywhere they might be smuggled in.
// 3. Logged-out requests to every kind are rejected before any Redis call.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeQuote, OVERRIDE_KEYS } from "../src/components/geeklog/quotes/quoteEngine.js";
import { blankDraft, draftFromQuote, draftFromTemplate, buildQuotePayload, buildTemplatePayload, QUOTE_INPUT_KEYS, TEMPLATE_INPUT_KEYS, RESULT_KEYS, printFileName } from "../src/components/geeklog/quotes/quoteRecord.js";
import { validate, QUOTE_SCHEMA, TEMPLATE_SCHEMA, SUBDIVISION_SCHEMA, QUOTE_INPUT_FIELDS, TEMPLATE_INPUT_FIELDS, RESULT_FIELDS, OVERRIDE_FIELDS } from "../api/geeklog/_quoteSchema.js";
import { applySubdivision } from "../src/components/geeklog/quotes/subdivisions.js";

const scen = JSON.parse(readFileSync(new URL("./reference/quote_engine_scenarios.json", import.meta.url)));
const fx1 = scen.scenarios.find((s) => s.id === "fixture1_fha").inputs;
const sorted = (a) => [...a].sort();

function fixtureDraft() {
  const d = blankDraft("2026-12-27");
  d.location = { city: "Franklin", state: "TN", zip: "37064", county: "Williamson" };
  d.inputs = { ...d.inputs, ...fx1, fees: fx1.fees.map((f, i) => ({ id: `f-${i}`, ...f })) };
  return d;
}

test("client field lists match the server allow-list", () => {
  assert.deepEqual(sorted(QUOTE_INPUT_KEYS), sorted(Object.keys(QUOTE_INPUT_FIELDS)));
  assert.deepEqual(sorted(TEMPLATE_INPUT_KEYS), sorted(Object.keys(TEMPLATE_INPUT_FIELDS)));
  assert.deepEqual(sorted(RESULT_KEYS), sorted(Object.keys(RESULT_FIELDS)));
  assert.deepEqual(sorted(OVERRIDE_KEYS), sorted(Object.keys(OVERRIDE_FIELDS)));
  // With a buydown the engine returns every stored key; without one, all but
  // the three buydown-only details.
  const BUYDOWN_ONLY = ["buydownLine", "buydownSellerCredit", "buydownSchedule"];
  const { results: withBd } = computeQuote({ ...fx1, buydown: "2-1" }, {}, { quoteDate: "2026-12-27" });
  assert.deepEqual(sorted(Object.keys(withBd)), sorted(RESULT_KEYS), "engine results are exactly the stored result keys");
  const { results } = computeQuote(fx1, {}, { quoteDate: "2026-12-27" });
  assert.deepEqual(sorted(Object.keys(results)), sorted(RESULT_KEYS.filter((k) => !BUYDOWN_ONLY.includes(k))));
});

test("a quote with a buydown and a dollar down payment validates", () => {
  const draft = fixtureDraft();
  draft.inputs = { ...draft.inputs, buydown: "3-2-1", buydownPaidBy: "buyer", downPaymentMode: "amount", downPaymentAmount: 2000000 };
  const { results } = computeQuote(draft.inputs, {}, { quoteDate: draft.quoteDate });
  assert.equal(validate(buildQuotePayload(draft, results), QUOTE_SCHEMA, "quote"), null);
});

test("a quote with a lender credit typed as a percent validates; a bad mode does not", () => {
  const draft = fixtureDraft();
  draft.inputs = { ...draft.inputs, lenderCreditMode: "pct", lenderCreditPct: 0.375 };
  const { results } = computeQuote(draft.inputs, {}, { quoteDate: draft.quoteDate });
  const payload = buildQuotePayload(draft, results);
  assert.equal(validate(payload, QUOTE_SCHEMA, "quote"), null);
  payload.options[0].inputs.lenderCreditMode = "percent";
  assert.notEqual(validate(payload, QUOTE_SCHEMA, "quote"), null);
});

test("a saved-quote payload validates and carries no customer name or street", () => {
  const draft = fixtureDraft();
  // Stray keys someone might add by mistake: none of them may travel.
  draft.customerName = "ZZTEST";
  draft.location.street = "999 Test Street";
  draft.inputs.customerName = "ZZTEST";
  draft.inputs.fees[0].note = "ZZTEST";
  const { results } = computeQuote(draft.inputs, draft.overrides, { quoteDate: draft.quoteDate });
  const payload = buildQuotePayload(draft, results);
  const json = JSON.stringify(payload);
  assert.ok(!json.includes("ZZTEST"));
  assert.ok(!json.includes("999 Test Street"));
  assert.equal(validate(payload, QUOTE_SCHEMA, "quote"), null);
});

test("a template payload validates and drops price, rate, points, dates and results", () => {
  const draft = fixtureDraft();
  draft.inputs.pointsPct = 0.5;
  const t = buildTemplatePayload("FHA 3.5 Williamson", draft);
  assert.equal(validate(t, TEMPLATE_SCHEMA, "template"), null);
  for (const k of ["salesPrice", "ratePct", "pointsPct", "interestDays", "insuranceMonthly", "taxMonthly"]) assert.ok(!(k in t.inputs), k);
  assert.deepEqual(Object.keys(t.location).sort(), ["county", "state"]);
  assert.ok(!("results" in t) && !("quoteDate" in t));
});

test("the server rejects customer fields wherever they appear", () => {
  const draft = fixtureDraft();
  const { results } = computeQuote(draft.inputs, {}, { quoteDate: draft.quoteDate });
  const good = buildQuotePayload(draft, results);
  const cases = [
    (p) => { p.customerName = "ZZTEST"; },
    (p) => { p.location.street = "999 Test Street"; },
    (p) => { p.location.address = "999 Test Street"; },
    (p) => { p.options[0].inputs.borrower = "ZZTEST"; },
    (p) => { p.options[0].inputs.fees[0].note = "ZZTEST"; },
    (p) => { p.options[0].results.name = "ZZTEST"; },
    (p) => { p.notes = "anything"; },
  ];
  for (const mutate of cases) {
    const p = structuredClone(good);
    mutate(p);
    const err = validate(p, QUOTE_SCHEMA, "quote");
    assert.match(err || "", /is not an allowed field/);
    assert.ok(!err.includes("ZZTEST") && !err.includes("999"), "error never echoes the value");
  }
  const t = buildTemplatePayload("x", draft);
  t.location.city = "Franklin";
  assert.match(validate(t, TEMPLATE_SCHEMA, "template") || "", /not an allowed field/, "templates keep state and county only");
});

test("print file name is quote number and program only", () => {
  assert.equal(printFileName("Q-0001", "FHA"), "Quote-Q-0001-FHA");
});

// Minimal req/res doubles for the Vercel handler.
function call(handler, { method = "GET", query = {}, body = null, headers = {} } = {}) {
  return new Promise((resolve) => {
    const res = {
      headers: {}, statusCode: 200,
      setHeader(k, v) { this.headers[k] = v; },
      status(c) { this.statusCode = c; return this; },
      send(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); },
    };
    Promise.resolve(handler({ method, query, body, headers }, res));
  });
}

test("logged-out requests to every quotes route are rejected", async () => {
  process.env.GEEKLOG_SESSION_SECRET = "test-secret-not-real";
  process.env.GEEKLOG_EXPORT_TOKEN = "export-token-not-real";
  const { default: handler } = await import("../api/geeklog/quotes.js");
  const reqs = [
    { method: "GET", query: { type: "quotes" } },
    { method: "GET", query: { type: "templates" } },
    { method: "GET" },
    { method: "GET", query: { type: "subdivisions" } },
    ...["quote.create", "quote.delete", "template.create", "template.update", "template.rename", "template.delete", "subdivision.create", "subdivision.update", "subdivision.delete"].map((kind) => ({ method: "POST", body: { kind } })),
  ];
  for (const r of reqs) {
    const out = await call(handler, r);
    assert.equal(out.status, 401, `${r.method} ${r.body?.kind || r.query?.type || ""}`);
    const forged = await call(handler, { ...r, headers: { cookie: "gl_session=eyJ4IjoxfQ.forged" } });
    assert.equal(forged.status, 401, "forged cookie");
  }
  // The export token may read, never write.
  const w = await call(handler, { method: "POST", body: { kind: "quote.delete", number: "Q-0001" }, headers: { authorization: "Bearer export-token-not-real" } });
  assert.equal(w.status, 403);
  const ws = await call(handler, { method: "POST", body: { kind: "subdivision.delete", id: "S-0000000000000000" }, headers: { authorization: "Bearer export-token-not-real" } });
  assert.equal(ws.status, 403);
});

test("a quote or template saved before 1.4.0 opens with the seller-paid fees taken off its seller credit", () => {
  // Under 1.3.0 Fixture 1 was saved with a $5,000 seller credit (the seller's
  // total) and $1,245 of seller-paid fees. Opened now, the lump is $3,755 and
  // line L is still $5,000.
  const oldInputs = { ...fx1, sellerCredit: 500000 };
  delete oldInputs.sellerCreditBasis;
  const dup = draftFromQuote({ location: {}, options: [{ inputs: oldInputs, overrides: {} }] }, "2026-12-29");
  assert.equal(dup.inputs.sellerCredit, 375500);
  assert.equal(dup.inputs.sellerCreditBasis, "lump");
  assert.equal(computeQuote(dup.inputs, {}, { quoteDate: "2026-12-29" }).results.lines.L, 500000);
  const tpl = draftFromTemplate({ name: "Old", location: {}, inputs: oldInputs }, "2026-12-29");
  assert.equal(tpl.inputs.sellerCredit, 375500);
  // Saved under 1.4.0: left alone.
  const fresh = draftFromQuote({ location: {}, options: [{ inputs: { ...fx1, sellerCreditBasis: "lump" }, overrides: {} }] }, "2026-12-29");
  assert.equal(fresh.inputs.sellerCredit, 375500);
});

// Owner's test case (2026-12-31): Test Subdivision 1 is $150 a month, 3 months
// of dues at closing, a $1,000 working capital fee and a $500 transfer fee.
const SUB1 = { name: "Test Subdivision 1", city: "Murfreesboro", state: "TN", county: "Rutherford County", zip: "37128", hoaMonthly: 15000, duesMonthsAtClosing: 3, workingCapital: 100000, transferFee: 50000 };
const ids = () => { let i = 0; return (p) => `${p}sub${++i}`; };

test("subdivision schema: the test subdivisions pass, unknown fields are refused, a quote keeps the name", async () => {
  const { SEED_SUBDIVISIONS } = await import("../api/geeklog/quotes.js");
  assert.equal(SEED_SUBDIVISIONS.length, 3);
  assert.deepEqual(SEED_SUBDIVISIONS[0], SUB1);
  for (const x of SEED_SUBDIVISIONS) assert.equal(validate(x, SUBDIVISION_SCHEMA, "subdivision"), null, x.name);
  assert.match(validate({ ...SUB1, notes: "x" }, SUBDIVISION_SCHEMA, "subdivision") || "", /not an allowed field/);
  assert.match(validate({ ...SUB1, duesMonthsAtClosing: 13 }, SUBDIVISION_SCHEMA, "subdivision") || "", /range/);
  const draft = applySubdivision(blankDraft("2026-12-31"), SUB1, ids());
  draft.inputs = { ...draft.inputs, salesPrice: 40000000, ratePct: 6 };
  const payload = buildQuotePayload(draft, computeQuote(draft.inputs, {}, { quoteDate: "2026-12-31" }).results);
  assert.equal(payload.location.subdivision, "Test Subdivision 1");
  assert.equal(validate(payload, QUOTE_SCHEMA, "quote"), null);
  assert.equal("subdivisionFeeIds" in payload, false, "editor state is never saved");
});

test("picking a subdivision fills the location, HOA dues and three buyer-paid 1300 rows; another replaces them; None removes them", () => {
  const base = blankDraft("2026-12-31");
  const d1 = applySubdivision(base, SUB1, ids());
  assert.deepEqual(d1.location, { city: "Murfreesboro", state: "TN", zip: "37128", county: "Rutherford County", subdivision: "Test Subdivision 1" });
  assert.equal(d1.inputs.hoaMonthly, 15000);
  const hoa = d1.inputs.fees.filter((f) => d1.subdivisionFeeIds.includes(f.id));
  assert.deepEqual(hoa.map((f) => [f.line, f.name, f.amount, f.section, f.sellerPaid, f.financeCharge]), [
    ["1310", "HOA Dues (3 Months)", 45000, "1300", false, false],
    ["1312", "HOA Working Capital Contribution", 100000, "1300", false, false],
    ["1313", "HOA Transfer Fee", 50000, "1300", false, false],
  ]);
  // Line F grows by $1,950 and the payment by $150.
  const before = computeQuote({ ...base.inputs, salesPrice: 40000000, ratePct: 6 }, {}, { quoteDate: "2026-12-31" }).results;
  const after = computeQuote({ ...d1.inputs, salesPrice: 40000000, ratePct: 6 }, {}, { quoteDate: "2026-12-31" }).results;
  assert.equal(after.lines.F - before.lines.F, 195000);
  assert.equal(after.monthlyPayment - before.monthlyPayment, 15000);

  const d2 = applySubdivision(d1, { ...SUB1, name: "Other", hoaMonthly: 8500, duesMonthsAtClosing: 1, transferFee: 0 }, ids());
  const rows2 = d2.inputs.fees.filter((f) => f.name.startsWith("HOA"));
  assert.deepEqual(rows2.map((f) => [f.line, f.name, f.amount]), [["1310", "HOA Dues (1 Month)", 8500], ["1312", "HOA Working Capital Contribution", 100000]]);
  assert.equal(d2.inputs.fees.length, base.inputs.fees.length + 2, "no second set");

  const d3 = applySubdivision(d2, null, ids());
  assert.equal(d3.inputs.fees.length, base.inputs.fees.length);
  assert.equal(d3.inputs.hoaMonthly, 0);
  assert.equal(d3.location.subdivision, undefined);
  assert.equal(d3.location.city, "Murfreesboro", "location stays");
});

test("subdivision rows move to the next open 1300 line when the worksheet line is taken", () => {
  const base = blankDraft("2026-12-31");
  base.inputs.fees = [...base.inputs.fees, { id: "own", line: "1310", section: "1300", name: "Pest", amount: 3500, sellerPaid: false, financeCharge: false }];
  const d = applySubdivision(base, SUB1, ids());
  assert.deepEqual(d.inputs.fees.filter((f) => f.name.startsWith("HOA")).map((f) => f.line), ["1311", "1312", "1313"]);
});

// Subdivision property tax (owner, 2026-12-31): price x assessment ratio x the
// city + county rate. Expected values worked by hand:
// $300,000 x 25% = $75,000 assessed; x 2.8031% = $2,102.325 -> $2,102.33 a
// year; / 12 = $175.194 -> $175.19 a month. At $400,000: $2,803.10 a year,
// $233.5916 -> $233.59 a month.
test("subdivision tax: ratio table, the $300,000 check, and the editor's monthly taxes follow the price", async () => {
  const { assessmentRatioFor, subdivisionTaxCents, PROGRAM_RATES } = await import("../src/components/geeklog/quotes/quoteConfig.js");
  const { applyAutoDefaults } = await import("../src/components/geeklog/quotes/quoteDefaults.js");
  assert.deepEqual(["TN", "GA", "MS", "AL", "KY", "CA"].map(assessmentRatioFor), [25, 40, 10, 10, 100, 100]);
  assert.deepEqual(subdivisionTaxCents(30000000, 25, 2.8031), { annual: 210233, monthly: 17519 });
  const sub = { ...SUB1, assessmentRatioPct: 25, taxRatePct: 2.8031 };
  assert.equal(validate(sub, SUBDIVISION_SCHEMA, "subdivision"), null);
  const d = applySubdivision(blankDraft("2026-12-31"), sub, ids());
  assert.deepEqual(d.subdivisionTax, { assessmentRatioPct: 25, taxRatePct: 2.8031 });
  assert.equal(d.auto.taxMonthly, true);
  d.inputs.salesPrice = 30000000;
  assert.equal(applyAutoDefaults(d).inputs.taxMonthly, 17519);
  d.inputs.salesPrice = 40000000;
  assert.equal(applyAutoDefaults(d).inputs.taxMonthly, 23359);
  // None puts the county rate back.
  const off = applySubdivision(d, null, ids());
  assert.equal(off.subdivisionTax, null);
  assert.notEqual(applyAutoDefaults(off).inputs.taxMonthly, 23359);
  // A subdivision without a rate keeps the county rate.
  assert.equal(applySubdivision(blankDraft("2026-12-31"), SUB1, ids()).subdivisionTax, null);
  // Conventional MI starts from the calculator's tiers.
  assert.deepEqual([3, 5, 10, 19.99, 20].map((p) => PROGRAM_RATES.Conventional.miFactorPct({ downPaymentPct: p })), [0.52, 0.37, 0.27, 0.27, 0]);
});

test("the purchase agreement seller credit is saved with a quote and never in the printout's fields", () => {
  assert.ok(QUOTE_INPUT_KEYS.includes("contractSellerCredit"));
  assert.ok(!TEMPLATE_INPUT_KEYS.includes("contractSellerCredit"));
  assert.ok("contractSellerCredit" in QUOTE_INPUT_FIELDS);
});
