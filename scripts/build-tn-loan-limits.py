#!/usr/bin/env python3
"""Assemble the Tennessee loan limits data file from committed source extracts.

Standard library only. Two jobs:

1. extract: cut the Tennessee rows out of a full national download and save
   them as a small CSV under scripts/data/ (the file that gets committed).

     python3 scripts/build-tn-loan-limits.py extract-fhfa YEAR PATH_TO_FHFA.csv|.xlsx
     python3 scripts/build-tn-loan-limits.py extract-hud  YEAR PATH_TO_cyYYYY-forward-limits.txt

2. build: join the county geometry, the FHFA extract and the HUD extract into
   src/data/tnLoanLimits<YEAR>.js.

     python3 scripts/build-tn-loan-limits.py build --year 2027

   --year sets both programs. A mixed-year build (for example 2027 conforming
   with 2026 FHA while HUD has not published) needs both flags spelled out:

     python3 scripts/build-tn-loan-limits.py build --conforming-year 2027 --fha-year 2026

The build fails loudly (non-zero exit, message on stderr) when:
  - a county is missing from, or duplicated in, any input;
  - a county name in an extract does not match the geometry file;
  - a one-unit limit is outside the published [baseline, ceiling] for that
    program and year, or the year has no published bounds recorded below;
  - the SVG path or fips of any county would differ from the previous data
    file (the geometry is meant to be carried over byte for byte).

Sources and download dates for every extract are in scripts/data/README.md.
"""

import argparse
import csv
import glob
import io
import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "scripts", "data")
OUT_DIR = os.path.join(ROOT, "src", "data")
GEOMETRY_CSV = os.path.join(DATA_DIR, "tn_county_geometry.csv")

TN_STATE_FIPS = "47"
TN_COUNTY_COUNT = 95

# One-unit national bounds, copied from the primary-source documents. These
# are the only place the bounds live in this script; they are never derived
# from the extracts.
CONFORMING_BOUNDS = {
    # FHFA news release "FHFA Announces Conforming Loan Limit Values for 2026", 11/25/2025.
    2026: (832750, 1249125),
    # FHFA news release "FHFA Announces Conforming Loan Limit for 2027", 11/24/2026.
    2027: (855400, 1283100),
}
FHA_BOUNDS = {
    # HUD Mortgagee Letter 2025-23, December 11, 2025 (CY2026 forward limits):
    # floor $541,287 (65% of $832,750), ceiling $1,249,125 (150% of $832,750).
    2026: (541287, 1249125),
    # HUD Press Release No. 26-103, December 4, 2026 (CY2027 forward limits; no
    # Mortgagee Letter was issued for them): floor $556,010 (65% of $855,400),
    # ceiling $1,283,100 (150% of $855,400).
    2027: (556010, 1283100),
}

CONFORMING_SOURCE = {
    2026: "FHFA 2026 Conforming Loan Limit Values (FullCountyLoanLimitList2026_HERA-BASED_FINAL_FLAT), announced 11/25/2025",
    2027: "FHFA 2027 Conforming Loan Limit Values (FullCountyLoanLimitList2027_HERA-BASED_FINAL_FLAT), announced 11/24/2026",
}
FHA_SOURCE = {
    2026: "HUD CY2026 FHA forward limits (hud.gov/pub/chums/cy2026-forward-limits.txt), Mortgagee Letter 2025-23 dated 12/11/2025",
    2027: "HUD CY2027 FHA forward limits (hud.gov/pub/chums/cy2027-forward-limits.txt), HUD Press Release No. 26-103 dated 12/04/2026",
}

HUD_FIELDS = [
    # (csv column, start, end) using the 1-based positions from the HUD
    # "CHUMS Data Files" layout at hud.gov/pub/chums/file_layouts.html.
    ("msa_code", 1, 5),
    ("metro_division_code", 6, 10),
    ("msa_name", 11, 60),
    ("soa_code", 61, 65),
    ("limit_type", 66, 66),
    ("median_price", 67, 73),
    ("limit_1unit", 74, 80),
    ("limit_2unit", 81, 87),
    ("limit_3unit", 88, 94),
    ("limit_4unit", 95, 101),
    ("state", 102, 103),
    ("county_fips", 104, 106),
    ("state_name", 107, 132),
    ("county_name", 133, 147),
    ("county_transaction_date", 148, 155),
    ("limit_transaction_date", 156, 163),
    ("median_price_determining_limit", 164, 170),
    ("median_year", 171, 175),
]

FHFA_COLUMNS = [
    "FIPS State Code",
    "FIPS County Code",
    "County Name",
    "State",
    "CBSA Number",
    "One-Unit Limit",
    "Two-Unit Limit",
    "Three-Unit Limit",
    "Four-Unit Limit",
]


def die(msg):
    print(f"build-tn-loan-limits: ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def money(s):
    s = s.strip().replace("$", "").replace(",", "")
    if not re.fullmatch(r"\d+", s):
        die(f"not a whole-dollar amount: {s!r}")
    return int(s)


def fhfa_path(year):
    return os.path.join(DATA_DIR, f"fhfa_cll_{year}_tn.csv")


def hud_path(year):
    return os.path.join(DATA_DIR, f"hud_fha_forward_{year}_tn.csv")


# ---------------------------------------------------------------- extract

def read_xlsx_rows(path):
    """Rows of the first worksheet as lists of strings (shared strings resolved)."""
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
                shared.append("".join(t.text or "" for t in si.iter(f"{{{ns['m']}}}t")))
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
    rows = []
    for row in sheet.iter(f"{{{ns['m']}}}row"):
        cells = {}
        for c in row.findall("m:c", ns):
            col = re.match(r"[A-Z]+", c.get("r")).group(0)
            idx = 0
            for ch in col:
                idx = idx * 26 + (ord(ch) - 64)
            v = c.find("m:v", ns)
            if c.get("t") == "inlineStr":
                text = "".join(t.text or "" for t in c.iter(f"{{{ns['m']}}}t"))
            elif v is None:
                text = ""
            elif c.get("t") == "s":
                text = shared[int(v.text)]
            else:
                text = v.text
            cells[idx - 1] = text
        if cells:
            rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
    return rows


def extract_fhfa(year, src):
    if src.lower().endswith(".xlsx"):
        rows = read_xlsx_rows(src)
    else:
        with open(src, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.reader(f))
    # The .xlsx has a title row above the column headers; the .csv does not.
    norm = lambda row: [re.sub(r"\s+", " ", h).strip() for h in row]
    start = next((i for i, r in enumerate(rows) if norm(r)[: len(FHFA_COLUMNS)] == FHFA_COLUMNS), None)
    if start is None:
        die(f"no FHFA header row {FHFA_COLUMNS} found in {src}")
    out = []
    for r in rows[start + 1 :]:
        if not r or r[0].strip().zfill(2) != TN_STATE_FIPS:
            continue
        rec = [r[0].strip().zfill(2), r[1].strip().zfill(3), r[2].strip(), r[3].strip(), r[4].strip()]
        rec += [str(money(x)) for x in r[5:9]]
        out.append(rec)
    if len(out) != TN_COUNTY_COUNT:
        die(f"expected {TN_COUNTY_COUNT} TN rows in {src}, found {len(out)}")
    dest = fhfa_path(year)
    with open(dest, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(FHFA_COLUMNS)
        w.writerows(out)
    print(f"wrote {os.path.relpath(dest, ROOT)} ({len(out)} counties)")


def extract_hud(year, src):
    out = []
    with open(src, encoding="latin-1") as f:
        for line in f:
            line = line.rstrip("\r\n")
            if line[101:103] != "TN":
                continue
            out.append([line[a - 1 : b].strip() for _, a, b in HUD_FIELDS])
    if len(out) != TN_COUNTY_COUNT:
        die(f"expected {TN_COUNTY_COUNT} TN rows in {src}, found {len(out)}")
    dest = hud_path(year)
    with open(dest, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow([name for name, _, _ in HUD_FIELDS])
        w.writerows(out)
    print(f"wrote {os.path.relpath(dest, ROOT)} ({len(out)} counties)")


# ---------------------------------------------------------------- build

def read_csv(path, what):
    if not os.path.exists(path):
        die(f"{what} extract not found: {os.path.relpath(path, ROOT)}")
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def index_by_fips(rows, key, what):
    by = {}
    for r in rows:
        fips = int(r[key])
        if fips in by:
            die(f"{what}: county fips {fips} appears more than once")
        by[fips] = r
    return by


def check_same_counties(geo, other, what):
    missing = sorted(set(geo) - set(other))
    extra = sorted(set(other) - set(geo))
    if missing or extra:
        die(f"{what}: missing fips {missing}, unexpected fips {extra}")


def check_bounds(value, bounds, program, year, county):
    lo, hi = bounds
    if not lo <= value <= hi:
        die(f"{county}: {program} {year} one-unit limit {value} is outside [{lo}, {hi}]")


def previous_geometry(path):
    """fips -> path string as written in an existing data file."""
    with open(path, encoding="utf-8") as f:
        text = f.read()
    pairs = re.findall(r'"fips": (\d+),\n\s+"name": "[^"]*",\n\s+"name_full": "[^"]*",\n\s+"path": "([^"]*)"', text)
    return {int(a): b for a, b in pairs}


def header(cy, fy):
    if cy == fy:
        title = f"Tennessee Loan Limits {cy} data"
    else:
        title = f"Tennessee Loan Limits data (MIXED YEARS: conforming {cy}, FHA {fy})"
    return f"""/**
 * {title}
 *
 * GENERATED FILE. Do not edit by hand. Built by scripts/build-tn-loan-limits.py
 * from the extracts in scripts/data/ (sources and dates in scripts/data/README.md).
 *
 * Single source of truth for the TN Loan Limits deep dive.
 *
 * ANNUAL UPDATE PLAYBOOK (each November/December):
 * 1. FHFA (late November): download the full county list from
 *    fhfa.gov/data/conforming-loan-limit and run
 *    `python3 scripts/build-tn-loan-limits.py extract-fhfa YEAR <file>`.
 * 2. HUD (usually December): download cyYEAR-forward-limits.txt from
 *    hud.gov/pub/chums/file_layouts.html and run
 *    `python3 scripts/build-tn-loan-limits.py extract-hud YEAR <file>`.
 * 3. Add the new year's national floor/ceiling (from the FHFA release and the
 *    HUD Mortgagee Letter or press release) to the bounds tables in the script and in
 *    tests/tnLoanLimits.test.mjs, and record the sources in scripts/data/README.md.
 * 4. Run `python3 scripts/build-tn-loan-limits.py build --year YEAR`. It writes
 *    src/data/tnLoanLimitsYEAR.js; point src/components/TNLoanLimitsMap.jsx and
 *    tests/tnLoanLimits.test.mjs at it and delete the old year's file.
 * 5. Update the year references and figures in src/pages/TNLoanLimitsPage.jsx
 *    (meta export, body copy, sources list) and the map's aria labels.
 * 6. Update the sitemap.xml lastmod date, then `npm run verify`.
 *
 * Data sources: {CONFORMING_SOURCE[cy]}; {FHA_SOURCE[fy]}.
 */

"""


def build(cy, fy, out_path, previous_path):
    if cy not in CONFORMING_BOUNDS or cy not in CONFORMING_SOURCE:
        die(f"no published FHFA bounds recorded for {cy}")
    if fy not in FHA_BOUNDS or fy not in FHA_SOURCE:
        die(f"no published HUD FHA bounds recorded for {fy} (has HUD issued the CY{fy} limits?)")

    geo_rows = read_csv(GEOMETRY_CSV, "geometry")
    geo = index_by_fips(geo_rows, "fips", "geometry")
    if len(geo) != TN_COUNTY_COUNT:
        die(f"geometry has {len(geo)} counties, expected {TN_COUNTY_COUNT}")

    fhfa = index_by_fips(read_csv(fhfa_path(cy), f"FHFA {cy}"), "FIPS County Code", f"FHFA {cy}")
    hud = index_by_fips(read_csv(hud_path(fy), f"HUD {fy}"), "county_fips", f"HUD {fy}")
    check_same_counties(geo, fhfa, f"FHFA {cy}")
    check_same_counties(geo, hud, f"HUD {fy}")

    base_c, _ = CONFORMING_BOUNDS[cy]
    counties = []
    # Keep the geometry file's row order (the original data file's order).
    for fips in (int(r["fips"]) for r in geo_rows):
        g, f, h = geo[fips], fhfa[fips], hud[fips]
        if f["State"] != "TN" or f["FIPS State Code"] != TN_STATE_FIPS or h["state"] != "TN":
            die(f"fips {fips}: not a Tennessee row")
        if f["County Name"] != g["name_full"]:
            die(f"fips {fips}: FHFA name {f['County Name']!r} != geometry {g['name_full']!r}")
        # HUD truncates county names to 15 characters.
        if h["county_name"] != g["name_full"][:15]:
            die(f"fips {fips}: HUD name {h['county_name']!r} != geometry {g['name_full']!r}")
        conforming = int(f["One-Unit Limit"])
        fha = int(h["limit_1unit"])
        check_bounds(conforming, CONFORMING_BOUNDS[cy], "conforming", cy, g["name"])
        check_bounds(fha, FHA_BOUNDS[fy], "FHA", fy, g["name"])
        fha_floor = FHA_BOUNDS[fy][0]
        if (h["limit_type"] == "H") != (fha > fha_floor):
            die(f"{g['name']}: HUD limit type {h['limit_type']!r} disagrees with FHA limit {fha}")
        counties.append({
            "fips": fips,
            "name": g["name"],
            "name_full": g["name_full"],
            "path": g["path"],
            "msa_name": h["msa_name"],
            "is_high_cost": conforming > base_c,
            "conforming_1unit": conforming,
            "fha_1unit": fha,
        })

    if previous_path:
        prev = previous_geometry(previous_path)
        if len(prev) != TN_COUNTY_COUNT:
            die(f"could not read {TN_COUNTY_COUNT} county paths from {previous_path} (found {len(prev)})")
        for c in counties:
            if prev.get(c["fips"]) != c["path"]:
                die(f"{c['name']} (fips {c['fips']}): SVG path differs from {os.path.relpath(previous_path, ROOT)}")

    data = {
        "metadata": {
            "state": "TN",
            "year": cy if cy == fy else None,
            "conforming_year": cy,
            "fha_year": fy,
            "svg_viewbox": "0 0 1000 242",
            "svg_width": 1000,
            "svg_height": 242,
            "data_sources": {
                "fha": FHA_SOURCE[fy],
                "conforming": CONFORMING_SOURCE[cy],
            },
        },
        "counties": counties,
    }
    text = header(cy, fy) + "export const tnLoanLimitsData = " + json.dumps(data, indent=2) + ";\n"
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    hc = sum(c["is_high_cost"] for c in counties)
    print(f"wrote {os.path.relpath(out_path, ROOT)}: {len(counties)} counties, {hc} high-cost "
          f"(conforming {cy}, FHA {fy})")


def newest_existing_data_file():
    files = sorted(glob.glob(os.path.join(OUT_DIR, "tnLoanLimits[0-9][0-9][0-9][0-9].js")))
    return files[-1] if files else None


def main(argv):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("extract-fhfa", "extract-hud"):
        s = sub.add_parser(name)
        s.add_argument("year", type=int)
        s.add_argument("source")
    b = sub.add_parser("build")
    b.add_argument("--year", type=int, help="sets both --conforming-year and --fha-year")
    b.add_argument("--conforming-year", type=int)
    b.add_argument("--fha-year", type=int)
    b.add_argument("--out", help="output path (default src/data/tnLoanLimits<conforming year>.js)")
    b.add_argument("--previous", help="existing data file whose SVG paths must be preserved "
                   "(default: newest src/data/tnLoanLimitsYYYY.js)")
    a = p.parse_args(argv)

    if a.cmd == "extract-fhfa":
        extract_fhfa(a.year, a.source)
    elif a.cmd == "extract-hud":
        extract_hud(a.year, a.source)
    else:
        if a.year is not None and (a.conforming_year or a.fha_year):
            die("use either --year or --conforming-year/--fha-year, not both")
        cy = a.year or a.conforming_year
        fy = a.year or a.fha_year
        if not cy or not fy:
            die("give --year, or both --conforming-year and --fha-year")
        out = a.out or os.path.join(OUT_DIR, f"tnLoanLimits{cy}.js")
        prev = a.previous or newest_existing_data_file()
        build(cy, fy, out, prev)


if __name__ == "__main__":
    main(sys.argv[1:])
