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
  "prepaidFinanceCharges", "amountFinanced", "buydownCost", "lenderCredit", "sellerPaidPoints", "creditsCanPay", "maxSellerCredit", "ipcCredits",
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

test("a seller-paid fee is counted once: in F as a cost, in L as the seller's credit for it (1.4.0)", () => {
  const i = byId.fixture1_fha;
  const flipped = { ...i, fees: i.fees.map((f) => ({ ...f, sellerPaid: false })) };
  const a = computeQuote(i, {}, ctx).results;
  const b = computeQuote(flipped, {}, ctx).results;
  assert.equal(a.lines.F, b.lines.F);
  assert.equal(a.lines.L, b.lines.L + 124500);
  assert.equal(a.cashToClose, b.cashToClose - 124500);
});

// Engine 1.4.0 (owner, 2026-12-29). Figures worked by hand from the spec.
test("line L adds seller-paid fees to the seller credit, as the worksheet", () => {
  // Fixture 1: $3,755 seller credit + $1,245 seller-paid fees = $5,000.
  const r = computeQuote(byId.fixture1_fha, {}, ctx).results;
  assert.equal(byId.fixture1_fha.sellerCredit, 375500);
  assert.equal(r.sellerPaidFees, 124500);
  assert.equal(r.lines.L, 500000);
});

test("credits over what the costs can pay at closing block; the financed upfront fee does not count", () => {
  // Fixture 1: F $18,994.61 + G $0 - financed MIP $7,008.00 = $11,986.61.
  // Less $1,245 of seller-paid fees leaves a $10,741.61 lump at most.
  const i = byId.fixture1_fha;
  const r = computeQuote(i, {}, ctx).results;
  assert.equal(r.creditsCanPay, 1198661);
  assert.equal(r.maxSellerCredit, 1074161);
  const at = computeQuote({ ...i, sellerCredit: 1074161 }, {}, ctx).checks;
  assert.equal(at.canSave, true);
  const over = computeQuote({ ...i, sellerCredit: 1074162 }, {}, ctx).checks;
  assert.equal(over.canSave, false);
  assert.ok(over.errors.some((e) => e.includes("more than the costs they can pay at closing ($11,986.61)")));
  // A lender credit uses up room too.
  assert.equal(computeQuote({ ...i, lenderCredit: 100000 }, {}, ctx).results.maxSellerCredit, 974161);
});

test("max seller credit is held to the IPC limit when the costs would allow more", () => {
  // FHA 3-2-1 buyer-paid: costs allow $29,223.77, the FHA limit on $415,000 is
  // $24,900.00, less $1,245 seller-paid fees: $23,655.00.
  const r = computeQuote(byId.fha_321_buyer, {}, ctx).results;
  assert.equal(r.creditsCanPay, 2922377);
  assert.equal(r.maxSellerCredit, 2365500);
});

test("seller-paid points go in line L and out of the APR", () => {
  // 1% of $315,000 = $3,150.00 (Reg Z 1026.4(c)(5): seller's points are not a finance charge).
  const base = computeQuote(byId.conventional_mi_points, {}, ctx).results;
  const sp = computeQuote({ ...byId.conventional_mi_points, pointsSellerPaid: true }, {}, ctx).results;
  assert.equal(sp.sellerPaidPoints, 315000);
  assert.equal(sp.lines.L, base.lines.L + 315000);
  assert.equal(sp.prepaidFinanceCharges, base.prepaidFinanceCharges - 315000);
  assert.equal(sp.cashToClose, base.cashToClose - 315000);
  assert.ok(sp.apr < base.apr);
});

// IPC limits, from the Seller Concessions deep dive (SellerConcessionsGrid.jsx):
// FHA and USDA 6% of the price; Conventional 3% over 90% LTV, 6% over 75% to
// 90%, 9% at 75% or less; VA 4% plus normal closing costs. Over the limit
// blocks Save and Print (owner, 2026-12-27), except VA, which warns.
test("IPC: over the limit blocks FHA, USDA and Conventional; at the limit is fine", () => {
  const i = byId.fixture1_fha; // price $415,000: 6% = $24,900
  // Line L is the seller credit plus Fixture 1's $1,245 of seller-paid fees.
  const at = computeQuote({ ...i, sellerCredit: 2490000 - 124500 }, {}, ctx);
  assert.equal(at.limits.ipc.limit, 2490000);
  assert.equal(at.limits.ipc.pct, 6);
  assert.ok(!at.checks.errors.some((e) => e.includes("IPC")));
  const over = computeQuote({ ...i, sellerCredit: 2490001 - 124500 }, {}, ctx);
  assert.ok(over.checks.errors.some((e) => e.includes("IPC limit of $24,900.00")));
  assert.equal(over.checks.canSave, false);
  assert.equal(over.limits.ipc.over, true);

  const usda = computeQuote({ ...byId.usda, sellerCredit: Math.floor(byId.usda.salesPrice * 0.06) + 1 }, {}, ctx).checks;
  assert.equal(usda.canSave, false);

  // Conventional on a $400,000 price: limits $12,000 / $24,000 / $36,000.
  const conv = (downPaymentPct, sellerCredit) => computeQuote({ ...byId.conventional_mi_points, salesPrice: 40000000, downPaymentPct, sellerCredit }, {}, ctx);
  assert.equal(conv(5, 0).limits.ipc.limit, 1200000);
  assert.equal(conv(15, 0).limits.ipc.limit, 2400000);
  assert.equal(conv(30, 0).limits.ipc.limit, 3600000);
  assert.equal(conv(5, 1200001).checks.canSave, false);
  // The scenario has $300 of seller-paid fees, also in line L, and a $250
  // custom credit saved without a type, which reads as a lender credit and
  // counts toward the limit (1.5.0).
  assert.equal(conv(30, 3600000 - 30000 - 25000).checks.errors.some((e) => e.includes("IPC")), false);
  assert.equal(conv(30, 3600000 - 30000 - 25000 + 1).checks.errors.some((e) => e.includes("IPC")), true);
});

// 1.5.0 (owner, 2026-12-31): an Other Credit is a Lender Credit or Earnest
// Money. Worked by hand on Fixture 1 (price $415,000, FHA IPC limit 6% =
// $24,900, $1,245 of seller-paid fees) with a $20,000 buyer-paid fee added so
// the IPC limit, not the costs, is what binds. A $2,000 lender credit leaves
// $24,900 - $2,000 - $1,245 = $21,655 of seller credit; as earnest money it
// leaves $24,900 - $1,245 = $23,655. Both stay in line M either way.
test("other credits: a lender credit counts toward the IPC limit and Max Seller Credit, earnest money does not", () => {
  const f1 = byId.fixture1_fha;
  const big = { id: "f-big", section: "1300", line: "1399", name: "Big fee", amount: 2000000, sellerPaid: false, financeCharge: false };
  const i = { ...f1, fees: [...f1.fees, big], sellerCredit: 0, lenderCredit: 0, earnestMoney: 0 };
  const run = (kind, sellerCredit = 0) => computeQuote({ ...i, sellerCredit, customCredits: [{ name: "Credit", amount: 200000, kind }] }, {}, ctx);
  const lender = run("lender"), earnest = run("earnest");
  assert.ok(lender.results.creditsCanPay - 200000 - 124500 > 2365500, "the costs must not bind");
  assert.equal(lender.results.lines.M, earnest.results.lines.M);
  assert.equal(lender.results.ipcCredits, 124500 + 200000);
  assert.equal(earnest.results.ipcCredits, 124500);
  assert.equal(lender.results.maxSellerCredit, 2165500);
  assert.equal(earnest.results.maxSellerCredit, 2365500);
  assert.equal(run("lender", 2165500).limits.ipc.over, false);
  assert.equal(run("lender", 2165501).limits.ipc.over, true);
  assert.ok(run("lender", 2165501).checks.errors.some((e) => e.includes("Seller credit and lender credits ($24,900.01)")));
  assert.equal(run("earnest", 2165501).limits.ipc.over, false);
  assert.equal(run("earnest", 2365501).limits.ipc.over, true);
  // A credit saved before 1.5.0 (no kind) reads as a lender credit.
  assert.equal(computeQuote({ ...i, customCredits: [{ name: "Old", amount: 200000 }] }, {}, ctx).results.ipcCredits, 324500);
});


test("IPC: VA over its estimated limit warns but does not block", () => {
  const v = byId.va_financed_fee;
  const r = computeQuote({ ...v, sellerCredit: 0 }, {}, ctx);
  const limit = r.results.closingCostsSubtotal + Math.floor(v.salesPrice * 0.04);
  assert.equal(r.limits.ipc.limit, limit);
  const over = computeQuote({ ...v, sellerCredit: limit + 1 }, {}, ctx).checks;
  assert.ok(over.warnings.some((w) => w.includes("IPC limit")));
  assert.ok(!over.errors.some((e) => e.includes("IPC")));
});

// Cash to Close eligibility rules (CashToClosePage.jsx): minimum down
// Conventional 3%, FHA 3.5%, VA and USDA 0%; USDA is 30-year only.
test("eligibility: minimum down payment and USDA term block saving", () => {
  assert.ok(computeQuote({ ...byId.fixture1_fha, downPaymentPct: 3 }, {}, ctx).checks.errors.some((e) => e.includes("at least 3.5% down")));
  assert.ok(computeQuote({ ...byId.conventional_mi_points, downPaymentPct: 2 }, {}, ctx).checks.errors.some((e) => e.includes("at least 3% down")));
  assert.ok(computeQuote({ ...byId.usda, termYears: 15 }, {}, ctx).checks.errors.some((e) => e.includes("30-year only")));
  assert.equal(computeQuote(byId.fixture1_fha, {}, ctx).checks.canSave, true);
});

test("fees saved under engine 1.0.0 (named sections) total the same", () => {
  const legacy = { ...byId.fixture1_fha, fees: byId.fixture1_fha.fees.map(({ line, ...f }) => ({ ...f, section: { "800": "lender", "1100": "title", "1200": "government", "1300": "other" }[f.section] })) };
  const a = computeQuote(byId.fixture1_fha, {}, ctx).results;
  const b = computeQuote(legacy, {}, ctx).results;
  assert.deepEqual(b.sectionSubtotals, a.sectionSubtotals);
  assert.equal(b.cashToClose, a.cashToClose);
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

// Engine 1.2.0. Payment figures come from tests/reference/quote_engine_reference.py
// (independent Decimal code): on Fixture 1's $407,483 total loan, 30 years,
// P&I is $1,610.05 at 2.5%, $1,829.78 at 3.5%, $2,064.66 at 4.5%, $2,313.64 at
// 5.5%; FHA MIP by year is $182.43, $179.89, $177.21, $174.38. Fixture 1's
// insurance $80.00, taxes $250.01 and HOA $35.00 make $365.01 a month.
test("buydown: 3-2-1 cost, yearly payments and line number", () => {
  const { results: r } = computeQuote({ ...byId.fixture1_fha, buydown: "3-2-1", buydownPaidBy: "seller" }, {}, ctx);
  // (2313.64-1610.05 + 2313.64-1829.78 + 2313.64-2064.66) x 12 = $17,237.16
  assert.equal(r.buydownCost, 1723716);
  assert.deepEqual(r.buydownSchedule.map((y) => [y.year, y.ratePct, y.pi, y.monthlyPayment]), [
    [1, 2.5, 161005, 161005 + 18243 + 36501],
    [2, 3.5, 182978, 182978 + 17989 + 36501],
    [3, 4.5, 206466, 206466 + 17721 + 36501],
    [4, 5.5, 231364, 231364 + 17438 + 36501],
  ]);
  // Fixture 1's last 1300 fee is line 1313, so the buydown prints on 1314.
  assert.equal(r.buydownLine, "1314");
  assert.equal(r.sectionSubtotals["1300"], 3500 + 3500 + 50000 + 25000 + 1723716);
  // Seller-paid: the same amount is added to line L, so cash to close is unchanged.
  assert.equal(r.lines.L, 500000 + 1723716);
  assert.equal(r.cashToClose, 2151161);
  assert.equal(r.apr.toFixed(3), "6.262", "seller-paid buydown leaves the APR on the note rate (Reg Z 17(c)(1)-3.ii)");
});

test("buydown: seller-paid counts toward the IPC limit, buyer-paid does not", () => {
  // FHA limit on $415,000 is $24,900. $8,000 seller credit plus a $17,237.16 buydown is over it.
  const seller = computeQuote({ ...byId.fixture1_fha, sellerCredit: 800000, buydown: "3-2-1", buydownPaidBy: "seller" }, {}, ctx);
  assert.equal(seller.limits.ipc.over, true);
  assert.ok(seller.checks.errors.some((e) => e.includes("IPC limit of $24,900.00")));
  const buyer = computeQuote({ ...byId.fixture1_fha, sellerCredit: 800000, buydown: "3-2-1", buydownPaidBy: "buyer" }, {}, ctx);
  assert.equal(buyer.limits.ipc.over, false);
  assert.equal(buyer.results.lines.L, 800000 + 124500);
  // Buyer-paid adds the cost to cash to close.
  assert.equal(buyer.results.cashToClose, computeQuote({ ...byId.fixture1_fha, sellerCredit: 800000 }, {}, ctx).results.cashToClose + 1723716);
});

test("buydown: VA's normal closing costs leave the buydown out of the limit", () => {
  const plain = computeQuote(byId.va_financed_fee, {}, ctx);
  const bd = computeQuote({ ...byId.va_financed_fee, buydown: "2-1" }, {}, ctx);
  assert.equal(bd.limits.ipc.limit, plain.limits.ipc.limit);
});

test("buydown: a rate at or below the first step blocks", () => {
  const { checks } = computeQuote({ ...byId.fixture1_fha, ratePct: 3, buydown: "3-2-1" }, {}, ctx);
  assert.ok(checks.errors.some((e) => e.includes("needs a rate above 3%")));
});

test("down payment in dollars: minimum check uses the percent of price", () => {
  // FHA minimum 3.5% of $415,000 is $14,525.00.
  const at = computeQuote({ ...byId.fixture1_fha, downPaymentMode: "amount", downPaymentAmount: 1452500 }, {}, ctx);
  assert.ok(!at.checks.errors.some((e) => e.includes("down")));
  assert.equal(at.results.baseLoan, 40047500);
  const under = computeQuote({ ...byId.fixture1_fha, downPaymentMode: "amount", downPaymentAmount: 1452400 }, {}, ctx);
  assert.ok(under.checks.errors.some((e) => e.includes("at least 3.5% down")));
  // More than the price is held to the price.
  const all = computeQuote({ ...byId.conventional_mi_points, downPaymentMode: "amount", downPaymentAmount: 99900000 }, {}, ctx);
  assert.equal(all.results.downPayment, 35000000);
});

// Engine 1.3.0. Expected figures are worked by hand from the spec (and match
// tests/reference/quote_engine_reference.py, scenario fha_lender_credit_pct).
test("lender credit as a percent follows the total loan amount", () => {
  // 0.375% of $407,483.00 is $1,528.06125, rounded to $1,528.06.
  const { results: r } = computeQuote({ ...byId.fixture1_fha, lenderCreditMode: "pct", lenderCreditPct: 0.375 }, {}, ctx);
  assert.equal(r.lenderCredit, 152806);
  assert.equal(r.lenderCreditPct, 0.375);
  assert.equal(r.lines.M, 152806);
  assert.equal(r.cashToClose, 2151161 - 152806);
  assert.equal(r.apr.toFixed(3), "6.262");
  // A higher price moves the dollars, not the percent.
  const up = computeQuote({ ...byId.fixture1_fha, salesPrice: 50000000, lenderCreditMode: "pct", lenderCreditPct: 0.375 }, {}, ctx).results;
  assert.equal(up.lenderCredit, Math.round(up.totalLoan * 0.375 / 100));
});

test("lender credit in dollars reports its percent of the total loan", () => {
  // $1,000.00 of $407,483.00 is 0.2454091...%, kept to 6 decimals.
  const { results: r } = computeQuote({ ...byId.fixture1_fha, lenderCreditMode: "amount", lenderCredit: 100000 }, {}, ctx);
  assert.equal(r.lenderCredit, 100000);
  assert.equal(r.lenderCreditPct, 0.245409);
  // Quotes saved before 1.3.0 have no mode: the dollars are used.
  const old = computeQuote({ ...byId.fixture1_fha, lenderCredit: 50000 }, {}, ctx).results;
  assert.equal(old.lenderCredit, 50000);
});
