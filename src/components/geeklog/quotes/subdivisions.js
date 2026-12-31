// New construction subdivisions for the quote editor. Picking one fills the
// location (city, state, county, ZIP, and the subdivision name, which is saved
// and prints under Property), the monthly HOA dues, and up to three HOA
// charges in section 1300: dues collected at closing, the working capital
// contribution and the transfer fee. They are buyer-paid and not finance
// charges (the HOA charges them, not the lender); either flag can be changed
// on the row (owner, 2026-12-31).
//
// The rows a subdivision added are tracked by id in draft.subdivisionFeeIds,
// editor state that is never saved, so picking another subdivision (or None)
// replaces them instead of stacking a second set.
//
// Pure: no React, no network. Money is integer cents.

import { FEE_SECTIONS } from "./quoteConfig.js";
import { countiesFor, DEFAULT_COUNTY } from "./quoteDefaults.js";

const S1300 = FEE_SECTIONS.find((s) => s.id === "1300");

// The HOA rows for a subdivision, on the owner's worksheet lines (1310 dues,
// 1312 working capital, 1313 transfer) when those are free, else on the next
// open 1300 line.
const PREFERRED = { dues: 1310, workingCapital: 1312, transfer: 1313 };

export function subdivisionFees(sub, usedLines, newId) {
  const months = Math.max(0, Math.round(Number(sub.duesMonthsAtClosing) || 0));
  const rows = [
    { key: "dues", name: `HOA Dues (${months} ${months === 1 ? "Month" : "Months"})`, amount: Math.round(Number(sub.hoaMonthly) || 0) * months },
    { key: "workingCapital", name: "HOA Working Capital Contribution", amount: Math.round(Number(sub.workingCapital) || 0) },
    { key: "transfer", name: "HOA Transfer Fee", amount: Math.round(Number(sub.transferFee) || 0) },
  ].filter((r) => r.amount > 0);
  const used = new Set(usedLines.map(Number).filter((n) => n >= S1300.first && n <= S1300.last));
  const nextFree = () => {
    let n = Math.max(S1300.first - 1, ...used) + 1;
    while (used.has(n) && n < S1300.last) n += 1;
    return Math.min(S1300.last, n);
  };
  return rows.map((r) => {
    const line = used.has(PREFERRED[r.key]) ? nextFree() : PREFERRED[r.key];
    used.add(line);
    return { id: newId("f"), line: String(line), section: "1300", name: r.name, amount: r.amount, sellerPaid: false, financeCharge: false };
  });
}

// The county a subdivision names, matched to the state's county list, or the
// default when the state has no list or the name is not on it.
function countyIn(state, county) {
  const list = countiesFor(state);
  if (!list) return county || "";
  return list.includes(county) ? county : (list.includes(DEFAULT_COUNTY) ? DEFAULT_COUNTY : list[0]);
}

// The draft with `sub` applied, or with the last subdivision taken off when
// `sub` is null. Taking it off removes its HOA rows and dues and clears the
// name; the city, state, county and ZIP stay as they are.
export function applySubdivision(draft, sub, newId) {
  const prevIds = new Set(draft.subdivisionFeeIds || []);
  const kept = (draft.inputs.fees || []).filter((f) => !prevIds.has(f.id));
  if (!sub) {
    const { subdivision: _drop, ...location } = draft.location || {};
    return { ...draft, location, subdivisionFeeIds: [], inputs: { ...draft.inputs, fees: kept, hoaMonthly: prevIds.size || draft.location?.subdivision ? 0 : draft.inputs.hoaMonthly } };
  }
  const rows = subdivisionFees(sub, kept.filter((f) => f.section === "1300").map((f) => f.line), newId);
  const state = sub.state || draft.location?.state || "";
  return {
    ...draft,
    location: { ...draft.location, subdivision: sub.name, city: sub.city || "", state, county: countyIn(state, sub.county), zip: sub.zip || "" },
    subdivisionFeeIds: rows.map((r) => r.id),
    inputs: { ...draft.inputs, hoaMonthly: Math.round(Number(sub.hoaMonthly) || 0), fees: [...kept, ...rows] },
  };
}
