# Tennessee loan limit source extracts

Inputs for `scripts/build-tn-loan-limits.py`. Each CSV holds only the 95
Tennessee rows (state FIPS 47) of a national government file, cut out with the
script's `extract-fhfa` / `extract-hud` commands. Nothing in these files is
typed by hand.

| File | Source | Published | Downloaded |
| --- | --- | --- | --- |
| `fhfa_cll_2027_tn.csv` | FHFA, 2027 Conforming Loan Limits (All Counties): https://www.fhfa.gov/document/d/cll/fullcountyloanlimitlist2027_hera-based_final_flat.csv (listed on https://www.fhfa.gov/data/conforming-loan-limit) | 2026-11-24 (FHFA news release "FHFA Announces Conforming Loan Limit for 2027") | 2026-11-28 |
| `fhfa_cll_2026_tn.csv` | FHFA, 2026 Conforming Loan Limits (All Counties): https://www.fhfa.gov/document/d/cll/fullcountyloanlimitlist2026_hera-based_final_flat.csv | 2025-11-25 (FHFA news release "FHFA Announces Conforming Loan Limit Values for 2026") | 2026-11-28 |
| `hud_fha_forward_2027_tn.csv` | HUD, CY2027 FHA Forward Limits full file: https://www.hud.gov/pub/chums/cy2027-forward-limits.txt (listed on https://www.hud.gov/pub/chums/file_layouts.html) | 2026-12-04 (HUD Press Release No. 26-103, "HUD's Federal Housing Administration Announces 2027 Loan Limits"); limits effective for case numbers assigned on or after 2027-01-01 | 2026-12-13 |
| `hud_fha_forward_2026_tn.csv` | HUD, CY2026 FHA Forward Limits full file: https://www.hud.gov/pub/chums/cy2026-forward-limits.txt (listed on https://www.hud.gov/pub/chums/file_layouts.html) | 2025-12-11 (Mortgagee Letter 2025-23); limits effective for case numbers assigned on or after 2026-01-01 | 2026-11-28 |
| `tn_county_geometry.csv` | County names and SVG paths, copied from `src/data/tnLoanLimits2026.js` as first committed in a8437a9 | n/a | n/a |

Notes:

- FHFA: the 2027 `.xlsx` and `.csv` downloads were both extracted and produced
  byte-identical TN extracts. Dollar strings such as `"$855,400 "` are stored
  as plain integers. The `.csv` header has line breaks inside the quoted
  column names; the extract writes them on one line.
- HUD: the source is fixed width. Columns are split at the positions in HUD's
  published layout (file_layouts.html, "loan-limit data files") and kept as
  text, leading zeros included. HUD truncates county names to 15 characters.
- National one-unit bounds used for validation (recorded in the script and in
  `tests/tnLoanLimits.test.mjs`):
  - Conforming 2026: $832,750 baseline, $1,249,125 ceiling (FHFA, 2025-11-25).
  - Conforming 2027: $855,400 baseline, $1,283,100 ceiling (FHFA, 2026-11-24).
  - FHA 2026: $541,287 floor, $1,249,125 ceiling (HUD ML 2025-23, 2025-12-11).
  - FHA 2027: $556,010 floor, $1,283,100 ceiling (HUD Press Release No. 26-103,
    2026-12-04). HUD issued no Mortgagee Letter for the CY2027 limits: on
    2026-12-13 the newest single family ML on hud.gov/hudclips/letters/mortgagee
    was ML 2026-14 (borrower eligibility).
- FHFA 2027 was downloaded again on 2026-12-13; its Tennessee extract was
  byte-identical to the 2026-11-28 one.

## Next year

Follow the annual update playbook in the header of `src/data/tnLoanLimits<YEAR>.js`.
