// Loan limits used by the Calculator and PreQual (src/data/taxRates.js, attached
// from the generated src/data/loanLimits.js). Run with `npm test`.
//
// Where the expected values come from (none are read from loanLimits.js):
//   - Per metro and per state: the committed extracts of the national FHFA and
//     HUD county files, scripts/data/loan_limits_<year>_*.csv (sources and
//     download dates in scripts/data/README.md).
//   - National baseline and FHA floor: the FHFA and HUD announcements cited in
//     NATIONAL below.
//   - Cross-check: the Tennessee metros must agree with the TN deep dive's
//     county data, which is built from separate TN-only extracts.
// QA_DEFECT_LOG.md D-10 and D-12 were hand-typed limits that drifted from the
// source files; these tests make that drift fail the build.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHARED_STATE_TAX_RATES } from "../src/data/taxRates.js";
import { DEFAULT_LIMITS, LOAN_LIMITS_YEAR } from "../src/data/loanLimits.js";
import { tnLoanLimitsData } from "../src/data/tnLoanLimits2027.js";

const NATIONAL = {
  // FHFA "FHFA Announces Conforming Loan Limit for 2027", 11/24/2026; HUD Press
  // Release No. 26-103, 12/04/2026.
  2027: { conv: 855400, fha: 556010 },
};

function readCsv(name) {
  const text = readFileSync(new URL(`../scripts/data/${name}`, import.meta.url), "utf8");
  assert.ok(!text.includes('"'), `${name}: quoted fields are not expected`);
  const [header, ...lines] = text.trim().split("\n");
  const cols = header.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
}

const metroRows = readCsv(`loan_limits_${LOAN_LIMITS_YEAR}_metros.csv`);
const stateRows = readCsv(`loan_limits_${LOAN_LIMITS_YEAR}_states.csv`);
const limitsOf = (conv, fha) => ({ fha: Number(fha), conv: Number(conv), va: Number(conv) });

describe("loan limits: year and national defaults", () => {
  test("same year as the TN deep dive data", () => {
    assert.equal(LOAN_LIMITS_YEAR, tnLoanLimitsData.metadata.year);
  });

  test("defaults are the published conforming baseline and FHA floor", () => {
    const n = NATIONAL[LOAN_LIMITS_YEAR];
    assert.ok(n, `no national figures recorded for ${LOAN_LIMITS_YEAR}`);
    assert.deepEqual(DEFAULT_LIMITS, { fha: n.fha, conv: n.conv, va: n.conv });
  });
});

describe("loan limits: every state and metro matches the FHFA and HUD extracts", () => {
  test("each state's limits are its lowest county limits", () => {
    const byState = Object.fromEntries(stateRows.map((r) => [r.state, r]));
    for (const [code, s] of Object.entries(SHARED_STATE_TAX_RATES)) {
      const r = byState[code];
      assert.ok(r, `${code}: not in the states extract`);
      assert.deepEqual(s.limits, limitsOf(r.min_conforming_1unit, r.min_fha_1unit), code);
    }
  });

  test("each metro's limits are its county's limits", () => {
    const byMetro = new Map(metroRows.map((r) => [`${r.state}|${r.metro}`, r]));
    const used = new Set();
    for (const [code, s] of Object.entries(SHARED_STATE_TAX_RATES)) {
      for (const m of s.metros || []) {
        const key = `${code}|${m.name}`;
        const r = byMetro.get(key);
        assert.ok(r, `${key}: add it to scripts/data/metro_counties.csv and rerun scripts/build-loan-limits.py`);
        assert.deepEqual(m.limits, limitsOf(r.conforming_1unit, r.fha_1unit), key);
        used.add(key);
      }
    }
    assert.deepEqual([...byMetro.keys()].filter((k) => !used.has(k)), [], "extract rows with no metro on the site");
  });

  test("Tennessee metros agree with the TN deep dive data", () => {
    const tn = new Map(tnLoanLimitsData.counties.map((c) => [String(c.fips).padStart(3, "0"), c]));
    for (const r of metroRows.filter((x) => x.state === "TN")) {
      const c = tn.get(r.county_fips);
      assert.ok(c, `${r.metro}: county ${r.county_fips} not in the TN data`);
      assert.equal(Number(r.conforming_1unit), c.conforming_1unit, `${r.metro} conforming`);
      assert.equal(Number(r.fha_1unit), c.fha_1unit, `${r.metro} FHA`);
    }
  });

  test("D-12: Maury and Robertson get the Nashville MSA limits, not the defaults", () => {
    const tn = SHARED_STATE_TAX_RATES.TN.metros;
    const davidson = tn.find((m) => m.name === "Nashville/Davidson").limits;
    for (const name of ["Maury County", "Robertson County"]) {
      assert.deepEqual(tn.find((m) => m.name === name).limits, davidson, name);
    }
    assert.notDeepEqual(davidson, DEFAULT_LIMITS);
  });
});
