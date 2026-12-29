// Cent-level helpers for the quote engine. They sit beside the engine rather
// than in src/utils/math.js because the public calculators' helpers answer a
// different question: generateAmortData returns rounded yearly totals, and
// calculateAPR rounds to two decimals and takes one level MI amount. A quote
// needs a cent schedule and an APR on a payment stream whose MI changes each
// year. math.js is untouched.
//
// Money is integer cents throughout. Pure: no React, no network.

// Round half away from zero to a whole cent. The tiny nudge absorbs binary
// float noise (x.4999999999 that is really x.5) so results match the Decimal
// reference in tests/reference/quote_engine_reference.py.
export function roundCents(v) {
  const s = v < 0 ? -1 : 1;
  return s * Math.floor(Math.abs(v) + 0.5 + 1e-7);
}

// Largest whole-dollar amount in cents that does not exceed v.
export function floorDollar(cents) {
  return Math.floor((cents + 1e-7) / 100) * 100;
}

// Down payment from the inputs (engine 1.2.0): a percent of the price, or a
// dollar amount when downPaymentMode is "amount". Returns { down, downPct }:
// down in cents (never more than the price), and the percent it is of the
// price (to 6 decimals when entered in dollars), which drives the program
// minimums, the VA funding fee tier and the FHA MIP table.
export function downPaymentOf(inputs) {
  const A = Number.isFinite(inputs?.salesPrice) ? Math.round(inputs.salesPrice) : 0;
  if (inputs?.downPaymentMode === "amount") {
    const down = Math.min(Math.max(0, Math.round(Number(inputs.downPaymentAmount) || 0)), Math.max(0, A));
    return { down, downPct: A > 0 ? Math.round((down / A) * 1e8) / 1e6 : 0 };
  }
  const downPct = Number(inputs?.downPaymentPct) || 0;
  return { down: roundCents((A * downPct) / 100), downPct };
}

// Level payment in cents, rounded to the cent.
// Lender credit (engine 1.3.0), typed in dollars or as a percent of the total
// loan amount (line I), as Encompass line 802b. Returns { credit, creditPct }.
export function lenderCreditOf(inputs, totalLoan) {
  const I = Number.isFinite(totalLoan) ? Math.round(totalLoan) : 0;
  if (inputs?.lenderCreditMode === "pct") {
    const creditPct = Math.max(0, Number(inputs.lenderCreditPct) || 0);
    return { credit: roundCents((I * creditPct) / 100), creditPct };
  }
  const credit = Math.max(0, Math.round(Number(inputs?.lenderCredit) || 0));
  return { credit, creditPct: I > 0 ? Math.round((credit / I) * 1e8) / 1e6 : 0 };
}

export function levelPayment(principal, ratePct, n) {
  const r = ratePct / 100 / 12;
  if (r === 0) return roundCents(principal / n);
  return roundCents((principal * r) / (1 - Math.pow(1 + r, -n)));
}

// Beginning balance of each scheduled month (length n), in cents. Interest is
// rounded to the cent each month; the payment is the rounded level payment.
export function beginningBalances(principal, ratePct, n) {
  const r = ratePct / 100 / 12;
  const pay = levelPayment(principal, ratePct, n);
  const out = new Array(n);
  let b = principal;
  for (let k = 0; k < n; k++) {
    out[k] = b;
    const interest = roundCents(b * r);
    b = b - (pay - interest);
  }
  return out;
}

// Annual premium spread monthly, recalculated each loan year from the average
// of that year's 12 scheduled beginning balances. Returns one amount per year.
export function yearlyAveragePremium(balances, annualPct) {
  const years = Math.ceil(balances.length / 12);
  const out = [];
  for (let y = 0; y < years; y++) {
    const slice = balances.slice(y * 12, y * 12 + 12);
    const sum = slice.reduce((a, b) => a + b, 0);
    out.push(roundCents((sum / 12) * annualPct / 100 / 12));
  }
  return out;
}

// APR on an arbitrary monthly payment stream (Reg Z Appendix J, unit period of
// one month, no odd first period): the annual percent, rounded to 3 decimals,
// at which the present value of `payments` equals `amountFinanced`.
export function aprFromStream(amountFinanced, payments) {
  if (!(amountFinanced > 0) || !payments.length) return null;
  const pv = (i) => {
    let s = 0;
    let d = 1;
    for (let k = 0; k < payments.length; k++) {
      d /= 1 + i;
      s += payments[k] * d;
    }
    return s;
  };
  let lo = 0;
  let hi = 0.01;
  let guard = 0;
  while (pv(hi) > amountFinanced && guard++ < 60) hi *= 2;
  if (pv(lo + 1e-15) < amountFinanced) return 0;
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > amountFinanced) lo = mid;
    else hi = mid;
  }
  const annual = ((lo + hi) / 2) * 1200;
  return Math.floor(annual * 1000 + 0.5 + 1e-9) / 1000;
}
