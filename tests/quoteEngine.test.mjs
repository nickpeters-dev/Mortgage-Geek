// Geek Log quote engine tests.
//
// Expected values come from outside the code under test:
//   - Fixture 1: the owner's worksheet figures, typed here from the build brief.
//   - Every other scenario: tests/reference/quote_engine_expected.json, written
//     by tests/reference/quote_engine_reference.py, an independent Decimal
//     implementation of tests/reference/quote_engine_spec.md. Regenerate with
//     `python3 tests/reference/quote_engine_reference.py`; never by copying JS output.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeQuote } from "../src/components/geeklog/quotes/quoteEngine.js";
import { PROGRAM_RATES, vaFundingFeePct, QUOTE_ENGINE_VERSION } from "../src/components/geeklog/quotes/quoteConfig.js";
import { fhaMiRate, vaFeeRate, USDA_MI_RATE } from "../src/utils/mortgageMath.js";

const scen = JSON.parse(readFileSync(new URL("./reference/quote_engine_scenarios.json", import.meta.url)));
const expected = JSON.parse(readFileSync(new URL("./reference/quote_engine_expected.json", import.meta.url)));
const byId = Object.fromEntries(scen.scenarios.map((s) => [s.id, s.inputs]));
const ctx = { quoteDate: "2026-12-27" };

test("engine version matches the reference files", () => {
  assert.equal(QUOTE_ENGINE_VERSION, scen.engineVersion);
  assert.equal(QUOTE_ENGINE_VERSION, expected.engineVersion);
});

test("Fixture 1 (FHA purchase) matches the owner's worksheet exactly", () => {
  const { results: r, miByMonth, checks } = computeQuote(byId.fixture1_fha, {}, ctx);
  const want = {
    upfrontMi: 700831, upfrontMiFinanced: 700800, upfrontMiCash: 31,
    totalLoan: 40748300, pi: 231364, monthlyPayment: 286108,
    perDiem: 6140, prepaidInterest: 190340,
    closingCostsSubtotal: 688282, prepaidsSubtotal: 510348, cashToClose: 2151161,
  };
  for (const [k, v] of Object.entries(want)) assert.equal(r[k], v, k);
  assert.equal(miByMonth[0], 18243, "MIP year 1");
  assert.equal(miByMonth[12], 17989, "MIP year 2");
  assert.equal(r.lines.F, 1899461);
  assert.equal(r.lines.H, 43399461);
  assert.equal(r.lines.K, 40748300);
  assert.equal(r.lines.N, 500000);
  assert.equal(r.apr.toFixed(3), "6.262");
  assert.deepEqual(checks.errors, []);
});

const COMPARE = [
  "baseLoan", "upfrontMi", "upfrontMiFinanced", "upfrontMiCash", "totalLoan", "pi", "monthlyMi", "miMonths",
  "monthlyPayment", "perDiem", "prepaidInterest", "insurancePrepaid", "insuranceReserve", "taxPrepaid",
  "taxReserve", "aggregateAdjustment", "prepaidsSubtotal", "closingCostsSubtotal", "cashToClose",
  "prepaidFinanceCharges", "amountFinanced",
];

for (const s of scen.scenarios) {
  test(`matches the Python reference to the cent: ${s.id}`, () => {
    const want = expected.results[s.id];
    assert.ok(want, `no reference result for ${s.id}`);
    const { results: r, miByMonth } = computeQuote(s.inputs, {}, ctx);
    for (const k of COMPARE) assert.equal(r[k], want[k], `${s.id} ${k}`);
    assert.deepEqual(r.lines, want.lines, `${s.id} lines A-N`);
    assert.deepEqual(miByMonth, want.miByMonth, `${s.id} miByMonth`);
    assert.equal(r.apr.toFixed(3), Number(want.apr).toFixed(3), `${s.id} apr`);
  });
}

test("a forced A-N mismatch blocks Save and Print", () => {
  const base = computeQuote(byId.fixture1_fha, {}, ctx);
  assert.equal(base.checks.canSave, true);
  for (const [key, delta] of [["H", 1], ["K", -100], ["N", 5], ["cashToClose", 1], ["F", 1], ["closingCostsSubtotal", 1]]) {
    const v = key === "cashToClose" ? base.results.cashToClose : key === "closingCostsSubtotal" ? base.results.closingCostsSubtotal : base.results.lines[key];
    const { checks } = computeQuote(byId.fixture1_fha, { [key]: v + delta }, ctx);
    assert.equal(checks.canSave, false, `override ${key} must block`);
  }
});

test("missing rate, price, APR or quote date blocks Save and Print", () => {
  const i = byId.fixture1_fha;
  assert.equal(computeQuote({ ...i, ratePct: 0 }, {}, ctx).checks.canSave, false);
  assert.equal(computeQuote({ ...i, salesPrice: 0 }, {}, ctx).checks.canSave, false);
  assert.equal(computeQuote(i, {}, {}).checks.canSave, false);
  assert.equal(computeQuote(i, { apr: NaN }, ctx).checks.canSave, true, "NaN override is ignored, computed APR stands");
});

test("an override flows downstream and keeps the summary consistent", () => {
  const { results: r, checks } = computeQuote(byId.fixture1_fha, { perDiem: 6000 }, ctx);
  assert.equal(r.prepaidInterest, 6000 * 31);
  assert.equal(r.cashToClose, r.lines.H - r.lines.K - r.lines.N);
  assert.equal(checks.canSave, true);
});

test("seller-paid fees never reduce cash to close a second time", () => {
  const i = byId.fixture1_fha;
  const flipped = { ...i, fees: i.fees.map((f) => ({ ...f, sellerPaid: false })) };
  assert.equal(computeQuote(i, {}, ctx).results.cashToClose, computeQuote(flipped, {}, ctx).results.cashToClose);
});

test("warnings: seller credit under seller-paid fees, over the limit, over costs", () => {
  const i = byId.fixture1_fha;
  const low = computeQuote({ ...i, sellerCredit: 100000 }, {}, ctx).checks;
  assert.ok(low.warnings.some((w) => w.includes("less than the fees marked seller-paid")));
  assert.equal(low.canSave, true, "warnings do not block");
  const high = computeQuote({ ...i, sellerCredit: 3000000 }, {}, ctx).checks;
  assert.ok(high.warnings.some((w) => w.includes("limit")));
  assert.ok(high.warnings.some((w) => w.includes("more than the costs")));
});

test("quote config agrees with the site's program data (mortgageMath.js)", () => {
  for (const term of [15, 30]) for (const down of [3.5, 5, 10, 22]) for (const base of [300000, 800000]) {
    assert.equal(PROGRAM_RATES.FHA.annualMipPct({ termYears: term, baseLoanDollars: base, downPaymentPct: down }), fhaMiRate(down, { term, baseLoan: base }));
  }
  for (const use of ["first", "subsequent"]) for (const down of [0, 5, 10]) {
    assert.equal(vaFundingFeePct({ vaUse: use, vaExempt: false, downPaymentPct: down }), vaFeeRate(use, down));
  }
  assert.equal(vaFundingFeePct({ vaUse: "first", vaExempt: true, downPaymentPct: 0 }), 0);
  assert.equal(PROGRAM_RATES.USDA.annualFeePct, USDA_MI_RATE);
});
