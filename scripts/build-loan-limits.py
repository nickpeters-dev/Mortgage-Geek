#!/usr/bin/env python3
"""Assemble the loan limits used by the Calculator and PreQual from FHFA and HUD files.

Standard library only. The TN deep dive has its own script
(build-tn-loan-limits.py); this one covers the metros in src/data/taxRates.js and
the statewide fallback for every state. The published national bounds are read
from that script so they live in one place.

1. extract: from the full national downloads, cut the one-unit limits this site
   needs into two small committed CSVs under scripts/data/:

     python3 scripts/build-loan-limits.py extract YEAR FHFA_FILE.csv|.xlsx HUD_cyYEAR-forward-limits.txt

   loan_limits_YEAR_metros.csv  one row per metro in scripts/data/metro_counties.csv
                                (the county each taxRates.js metro stands for)
   loan_limits_YEAR_states.csv  one row per state: the LOWEST one-unit limit in
                                any of its counties, used when no metro is chosen

2. build: write src/data/loanLimits.js from those two CSVs.

     python3 scripts/build-loan-limits.py build --year YEAR

Fails loudly (non-zero exit, message on stderr) when a mapped county is missing
from either file, when its name in the FHFA file differs from metro_counties.csv
(this catches a wrong FIPS code), or when a limit is outside the published
national bounds for its year.
"""

import argparse
import csv
import importlib.util
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "scripts", "data")
OUT_PATH = os.path.join(ROOT, "src", "data", "loanLimits.js")
METRO_MAP = os.path.join(DATA_DIR, "metro_counties.csv")

_spec = importlib.util.spec_from_file_location("tn", os.path.join(ROOT, "scripts", "build-tn-loan-limits.py"))
tn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tn)

# Alaska, Hawaii, Guam and the U.S. Virgin Islands: FHFA sets their one-unit
# baseline at the national ceiling, with a higher ceiling of their own.
# 2027: FHFA news release "FHFA Announces Conforming Loan Limit for 2027", 11/24/2026.
SPECIAL_AREAS = {"AK", "HI", "GU", "VI"}
SPECIAL_CEILING = {2027: 1924650}

# The 50 states and DC (the territories are not in the site's state list).
STATES = sorted("""AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO
MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY""".split())

die = tn.die


def metros_path(year):
    return os.path.join(DATA_DIR, f"loan_limits_{year}_metros.csv")


def states_path(year):
    return os.path.join(DATA_DIR, f"loan_limits_{year}_states.csv")


def read_fhfa(src):
    """(state, county3) -> (county name, one-unit limit) for every county in the FHFA file."""
    if src.lower().endswith(".xlsx"):
        rows = tn.read_xlsx_rows(src)
    else:
        with open(src, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.reader(f))
    norm = lambda row: [re.sub(r"\s+", " ", h).strip() for h in row]
    start = next((i for i, r in enumerate(rows) if norm(r)[: len(tn.FHFA_COLUMNS)] == tn.FHFA_COLUMNS), None)
    if start is None:
        die(f"no FHFA header row found in {src}")
    out = {}
    for r in rows[start + 1 :]:
        if len(r) < 6 or not r[3].strip():
            continue
        key = (r[3].strip(), r[1].strip().zfill(3))
        if key in out:
            die(f"FHFA: {key} appears more than once")
        out[key] = (r[2].strip(), tn.money(r[5]))
    return out


def read_hud(src):
    """(state, county3) -> one-unit FHA limit for every county in the HUD forward file."""
    out = {}
    with open(src, encoding="latin-1") as f:
        for line in f:
            st, county = line[101:103], line[103:106]
            if not re.fullmatch(r"[A-Z]{2}", st) or not re.fullmatch(r"\d{3}", county):
                continue  # national summary rows
            key = (st, county)
            if key in out:
                die(f"HUD: {key} appears more than once")
            out[key] = int(line[73:80])
    return out


def check(value, lo, hi, what):
    if not lo <= value <= hi:
        die(f"{what}: {value} is outside [{lo}, {hi}]")


def extract(year, fhfa_src, hud_src):
    if year not in tn.CONFORMING_BOUNDS or year not in tn.FHA_BOUNDS or year not in SPECIAL_CEILING:
        die(f"no published bounds recorded for {year}")
    c_lo, c_hi = tn.CONFORMING_BOUNDS[year]
    f_lo, f_hi = tn.FHA_BOUNDS[year]
    special_hi = SPECIAL_CEILING[year]
    fhfa, hud = read_fhfa(fhfa_src), read_hud(hud_src)
    if set(fhfa) != set(hud):
        die(f"FHFA and HUD list different counties: {sorted(set(fhfa) ^ set(hud))[:10]}")

    with open(METRO_MAP, newline="", encoding="utf-8") as f:
        mapping = list(csv.DictReader(f))
    seen = set()
    metro_rows = []
    for m in mapping:
        key = (m["state"], m["county_fips"])
        if (m["state"], m["metro"]) in seen:
            die(f"metro_counties.csv: {m['state']} {m['metro']} listed twice")
        seen.add((m["state"], m["metro"]))
        if key not in fhfa:
            die(f"{m['state']} {m['metro']}: county {m['county_fips']} not in the FHFA file")
        name, conv = fhfa[key]
        if name != m["county_name"]:
            die(f"{m['state']} {m['metro']}: FHFA county {m['county_fips']} is {name!r}, mapping says {m['county_name']!r}")
        fha = hud[key]
        check(conv, c_lo, c_hi, f"{m['metro']} conforming {year}")
        check(fha, f_lo, f_hi, f"{m['metro']} FHA {year}")
        metro_rows.append([m["state"], m["metro"], m["county_fips"], name, conv, fha])

    state_rows = []
    for st in STATES:
        keys = [k for k in fhfa if k[0] == st]
        if not keys:
            die(f"no counties for {st}")
        conv = min(fhfa[k][1] for k in keys)
        fha = min(hud[k] for k in keys)
        if st in SPECIAL_AREAS:
            check(conv, c_hi, special_hi, f"{st} statewide conforming {year}")
            check(fha, f_lo, special_hi, f"{st} statewide FHA {year}")
        else:
            check(conv, c_lo, c_hi, f"{st} statewide conforming {year}")
            check(fha, f_lo, f_hi, f"{st} statewide FHA {year}")
        state_rows.append([st, len(keys), conv, fha])

    with open(metros_path(year), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["state", "metro", "county_fips", "county_name", "conforming_1unit", "fha_1unit"])
        w.writerows(metro_rows)
    with open(states_path(year), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["state", "counties", "min_conforming_1unit", "min_fha_1unit"])
        w.writerows(state_rows)
    print(f"wrote {os.path.relpath(metros_path(year), ROOT)} ({len(metro_rows)} metros), "
          f"{os.path.relpath(states_path(year), ROOT)} ({len(state_rows)} states)")


def build(year):
    c_lo, _ = tn.CONFORMING_BOUNDS[year]
    f_lo, _ = tn.FHA_BOUNDS[year]
    lim = lambda conv, fha: {"fha": fha, "conv": conv, "va": conv}
    default = lim(c_lo, f_lo)
    with open(states_path(year), newline="", encoding="utf-8") as f:
        states = {r["state"]: lim(int(r["min_conforming_1unit"]), int(r["min_fha_1unit"])) for r in csv.DictReader(f)}
    with open(metros_path(year), newline="", encoding="utf-8") as f:
        metros = {f"{r['state']}|{r['metro']}": lim(int(r["conforming_1unit"]), int(r["fha_1unit"]))
                  for r in csv.DictReader(f)}
    j = lambda d: json.dumps(d, indent=2, ensure_ascii=False)
    text = f"""/**
 * Loan limits {year} (one unit) for the Calculator and PreQual.
 *
 * GENERATED FILE. Do not edit by hand. Built by scripts/build-loan-limits.py from
 * scripts/data/loan_limits_{year}_metros.csv and loan_limits_{year}_states.csv,
 * which are cut from the national files listed in scripts/data/README.md:
 *   conforming: {tn.CONFORMING_SOURCE[year]}
 *   FHA: {tn.FHA_SOURCE[year]}
 *
 * va: set equal to the conforming limit, as the tools have always done (see
 * QA_DEFECT_LOG.md O-5: VA has no limit for full entitlement since 2020).
 *
 * DEFAULT_LIMITS: the national conforming baseline and FHA floor.
 * STATE_LIMITS: each state's lowest county limits (used when no metro is chosen).
 * METRO_LIMITS: keyed "STATE|metro name" exactly as in src/data/taxRates.js.
 */

export const LOAN_LIMITS_YEAR = {year};

export const DEFAULT_LIMITS = {j(default)};

export const STATE_LIMITS = {j(states)};

export const METRO_LIMITS = {j(metros)};
"""
    with open(OUT_PATH, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    off = sum(v != default for v in metros.values())
    print(f"wrote {os.path.relpath(OUT_PATH, ROOT)}: {len(metros)} metros ({off} above the national defaults), "
          f"{len(states)} states")


def main(argv):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("extract")
    e.add_argument("year", type=int)
    e.add_argument("fhfa")
    e.add_argument("hud")
    b = sub.add_parser("build")
    b.add_argument("--year", type=int, required=True)
    a = p.parse_args(argv)
    if a.cmd == "extract":
        extract(a.year, a.fhfa, a.hud)
    else:
        build(a.year)


if __name__ == "__main__":
    main(sys.argv[1:])
