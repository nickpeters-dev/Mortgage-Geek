/**
 * Tennessee Loan Limits 2027 data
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
 * Data sources: FHFA 2027 Conforming Loan Limit Values (FullCountyLoanLimitList2027_HERA-BASED_FINAL_FLAT), announced 11/24/2026; HUD CY2027 FHA forward limits (hud.gov/pub/chums/cy2027-forward-limits.txt), HUD Press Release No. 26-103 dated 12/04/2026.
 */

export const tnLoanLimitsData = {
  "metadata": {
    "state": "TN",
    "year": 2027,
    "conforming_year": 2027,
    "fha_year": 2027,
    "svg_viewbox": "0 0 1000 242",
    "svg_width": 1000,
    "svg_height": 242,
    "data_sources": {
      "fha": "HUD CY2027 FHA forward limits (hud.gov/pub/chums/cy2027-forward-limits.txt), HUD Press Release No. 26-103 dated 12/04/2026",
      "conforming": "FHFA 2027 Conforming Loan Limit Values (FullCountyLoanLimitList2027_HERA-BASED_FINAL_FLAT), announced 11/24/2026"
    }
  },
  "counties": [
    {
      "fips": 1,
      "name": "Anderson",
      "name_full": "ANDERSON COUNTY",
      "path": "M677.80 73.49L681.95 71.90L685.68 65.91L693.97 65.30L701.43 71.41L702.26 61.99L716.76 64.81L720.49 63.95L725.05 53.80L727.95 58.32L732.10 66.88L735.41 70.31L718.01 86.33L721.74 91.59L711.37 98.68L705.99 97.82L701.43 106.51L697.28 105.28L697.28 109.56L691.48 97.95L688.99 89.88L684.85 83.27L680.29 81.32L676.56 76.67L677.80 73.49Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 3,
      "name": "Bedford",
      "name_full": "BEDFORD COUNTY",
      "path": "M423.73 141.48L424.15 139.28L438.24 141.11L440.73 145.52L448.60 146.25L449.85 150.41L458.13 144.54L469.33 149.19L469.74 167.41L468.08 180.49L454.82 189.66L450.26 189.79L449.02 193.82L442.80 191.01L441.14 187.71L437.00 188.69L428.29 187.22L426.22 186.97L421.66 177.19L420.83 169.12L423.73 141.48Z",
      "msa_name": "SHELBYVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 5,
      "name": "Benton",
      "name_full": "BENTON COUNTY",
      "path": "M242.20 79.73L246.34 75.81L250.90 65.66L257.12 59.79L255.05 52.58L255.87 45.61L267.89 45.48L269.14 46.46L272.04 52.33L272.45 62.24L276.60 73.98L276.18 78.26L266.65 92.81L264.16 101.62L265.41 104.43L275.35 106.02L273.70 115.92L271.21 119.47L269.97 123.02L263.33 123.75L263.33 119.59L246.34 118.74L241.78 118.61L242.20 79.73Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 7,
      "name": "Bledsoe",
      "name_full": "BLEDSOE COUNTY",
      "path": "M564.24 158.36L582.48 136.47L583.72 130.11L608.59 129.25L609.83 132.92L621.44 129.74L622.68 130.72L607.76 151.14L600.71 157.87L601.54 163.13L596.15 169.24L599.88 171.44L597.40 173.89L593.67 174.26L587.03 188.69L576.67 179.76L566.73 169.12L563.00 162.15L564.24 158.36Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 9,
      "name": "Blount",
      "name_full": "BLOUNT COUNTY",
      "path": "M706.82 152.24L713.45 145.15L708.89 137.69L710.96 131.33L708.06 129.74L709.30 124.48L711.79 125.83L713.03 120.33L719.25 118.00L727.54 119.10L725.47 114.46L735.00 114.46L739.14 118.61L745.78 119.35L752.41 112.87L762.77 137.81L767.74 140.87L767.74 158.11L754.89 159.09L748.68 164.59L742.05 165.57L738.73 171.44L734.17 173.52L733.34 173.15L735.83 169.73L727.54 165.69L729.20 160.44L719.25 162.15L717.59 157.26L713.45 157.13L706.82 152.24Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 11,
      "name": "Bradley",
      "name_full": "BRADLEY COUNTY",
      "path": "M619.36 198.22L621.44 197.98L629.31 189.30L638.43 194.56L644.23 202.87L647.55 204.83L647.96 214.61L642.16 226.96L643.82 227.57L638.84 240.90L635.11 240.90L615.63 240.90L617.70 236.99L613.97 234.18L610.24 219.75L612.32 213.02L619.36 198.22Z",
      "msa_name": "CLEVELAND, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 13,
      "name": "Campbell",
      "name_full": "CAMPBELL COUNTY",
      "path": "M698.53 12.59L702.26 12.47L730.03 12.83L730.44 16.99L737.49 35.95L739.56 37.05L737.90 41.57L734.17 39.74L732.10 46.34L731.68 54.29L727.95 58.32L725.05 53.80L720.49 63.95L716.76 64.81L702.26 61.99L701.43 71.41L693.97 65.30L685.68 65.91L685.26 59.79L690.65 56.25L689.82 41.57L688.16 30.44L690.65 24.33L695.62 25.06L699.77 20.78L698.53 12.59Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 15,
      "name": "Cannon",
      "name_full": "CANNON COUNTY",
      "path": "M480.10 103.33L487.98 101.74L495.85 102.35L497.92 103.45L510.36 117.02L510.77 119.59L507.46 122.04L497.92 137.81L499.58 145.15L493.36 147.60L480.93 144.91L473.88 138.91L475.96 130.48L478.03 113.23L481.34 108.95L480.10 103.33Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 17,
      "name": "Carroll",
      "name_full": "CARROLL COUNTY",
      "path": "M186.66 87.92L191.22 87.67L191.22 80.09L205.31 80.34L205.31 75.20L242.20 76.06L242.20 79.73L241.78 118.61L246.34 118.74L245.93 122.89L201.16 121.79L196.61 126.81L185.00 126.56L185.41 125.83L186.66 87.92Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 19,
      "name": "Carter",
      "name_full": "CARTER COUNTY",
      "path": "M924.83 40.35L930.63 37.05L937.67 39.86L955.08 27.63L961.30 24.45L965.44 29.59L963.37 30.93L952.60 44.51L955.91 49.28L959.23 49.40L961.71 55.76L967.52 59.06L956.33 78.26L950.11 81.80L944.31 81.68L942.65 75.57L933.94 74.47L933.12 69.70L928.56 66.88L929.80 63.58L922.75 59.79L920.27 60.77L924.83 44.02L924.83 40.35Z",
      "msa_name": "JOHNSON CITY, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 21,
      "name": "Cheatham",
      "name_full": "CHEATHAM COUNTY",
      "path": "M368.19 31.91L381.46 40.96L383.53 44.26L392.23 42.30L393.06 44.63L383.94 64.68L382.29 78.50L377.73 83.39L376.07 90.36L361.15 89.75L363.22 74.83L364.88 71.65L360.32 66.64L363.22 63.22L359.91 61.38L364.05 58.08L364.46 53.31L354.10 50.74L349.13 50.99L349.96 46.34L361.56 36.43L364.88 37.41L368.19 31.91Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 23,
      "name": "Chester",
      "name_full": "CHESTER COUNTY",
      "path": "M169.66 178.29L172.57 178.29L188.73 169.49L195.78 158.11L195.78 155.42L201.58 155.54L203.65 161.05L208.21 166.31L218.99 170.46L224.79 169.00L225.20 179.51L224.79 184.89L201.16 184.77L192.87 187.71L189.97 193.70L187.07 195.04L183.76 203.97L176.30 203.85L175.05 192.23L169.66 184.41L169.66 178.29Z",
      "msa_name": "JACKSON, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 25,
      "name": "Claiborne",
      "name_full": "CLAIBORNE COUNTY",
      "path": "M730.03 12.83L736.66 13.20L764.43 13.81L766.08 11.24L789.71 11.73L798.00 20.66L801.31 31.42L799.24 38.02L793.44 38.02L792.20 43.53L786.81 42.92L784.32 45.97L775.62 44.51L773.13 47.56L766.91 47.81L763.60 44.75L759.45 47.69L755.72 39.98L751.16 34.72L747.85 37.05L744.53 34.97L739.56 37.05L737.49 35.95L730.44 16.99L730.03 12.83Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 27,
      "name": "Clay",
      "name_full": "CLAY COUNTY",
      "path": "M521.96 8.31L556.78 9.29L562.58 8.80L579.16 7.70L581.23 7.57L582.48 15.16L580.40 21.15L574.19 21.64L567.97 24.94L561.75 25.92L557.61 32.15L555.95 39.37L546.83 29.71L532.74 26.16L531.91 22.49L524.45 23.23L519.06 25.67L521.96 8.31Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 29,
      "name": "Cocke",
      "name_full": "COCKE COUNTY",
      "path": "M808.36 111.64L809.60 110.79L812.09 95.75L813.75 97.21L817.06 84.74L815.82 79.11L819.14 75.45L823.70 78.62L822.87 71.65L824.94 71.04L824.11 74.47L832.40 79.60L856.02 104.67L854.37 107.24L855.61 114.94L850.22 121.79L848.56 126.44L844.83 129.01L834.89 126.81L826.18 130.35L822.87 135.24L814.58 137.32L812.09 137.57L812.50 129.62L810.85 125.95L813.75 122.40L808.36 115.07L808.36 111.64Z",
      "msa_name": "NEWPORT, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 31,
      "name": "Coffee",
      "name_full": "COFFEE COUNTY",
      "path": "M468.08 180.49L469.74 167.41L469.33 149.19L469.33 141.11L473.88 138.91L480.93 144.91L493.36 147.60L499.58 145.15L502.90 150.90L503.73 157.50L512.02 164.59L510.36 175.97L511.60 189.54L508.70 192.11L507.87 197.98L500.41 193.94L497.51 194.31L493.36 190.28L479.27 187.58L467.67 191.62L469.33 189.66L465.18 184.04L468.08 180.49Z",
      "msa_name": "TULLAHOMA-MANCHESTER, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 33,
      "name": "Crockett",
      "name_full": "CROCKETT COUNTY",
      "path": "M111.64 113.72L119.10 112.99L127.39 102.10L129.46 96.85L135.68 101.37L136.09 111.03L138.58 116.41L155.16 121.43L160.96 125.71L163.45 127.54L148.94 143.68L143.14 140.50L137.75 139.65L131.53 134.39L119.93 131.70L115.37 129.13L109.98 122.77L111.64 113.72Z",
      "msa_name": "JACKSON, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 35,
      "name": "Cumberland",
      "name_full": "CUMBERLAND COUNTY",
      "path": "M582.06 126.20L585.38 123.87L588.69 109.56L584.96 109.20L582.48 99.78L584.96 89.02L584.55 82.42L595.32 82.66L601.54 77.03L609.83 72.51L612.73 74.96L621.02 75.93L623.92 74.59L628.07 77.28L632.63 84.86L635.53 83.88L637.18 88.29L645.47 97.58L650.03 109.81L644.65 116.90L638.43 121.67L636.36 121.67L622.68 130.72L621.44 129.74L609.83 132.92L608.59 129.25L583.72 130.11L583.72 129.99L581.65 127.05L582.06 126.20Z",
      "msa_name": "CROSSVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 37,
      "name": "Davidson",
      "name_full": "DAVIDSON COUNTY",
      "path": "M392.23 42.30L394.31 41.45L402.60 46.95L410.47 39.13L414.62 48.05L423.73 55.76L423.73 60.53L429.12 61.87L431.61 72.02L436.58 76.79L438.24 82.54L437.00 88.65L434.92 84.49L432.02 91.83L427.05 95.75L426.22 101.37L406.33 91.59L390.58 89.26L377.73 98.31L376.07 90.36L377.73 83.39L382.29 78.50L383.94 64.68L393.06 44.63L392.23 42.30Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 41,
      "name": "DeKalb",
      "name_full": "DEKALB COUNTY",
      "path": "M490.88 84.49L499.17 84.37L502.48 81.07L507.87 82.90L507.87 80.21L513.26 83.39L516.16 78.50L519.89 78.01L523.62 85.60L529.84 85.11L533.98 87.55L538.54 94.64L536.47 100.88L539.37 113.60L535.64 117.27L539.78 117.64L534.40 120.81L526.52 118.12L510.77 119.59L510.36 117.02L497.92 103.45L495.85 102.35L490.88 84.49Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 39,
      "name": "Decatur",
      "name_full": "DECATUR COUNTY",
      "path": "M245.93 122.89L246.34 118.74L263.33 119.59L263.33 123.75L269.97 123.02L267.89 130.72L262.92 137.08L264.58 145.15L262.51 150.65L269.55 165.94L267.89 170.46L261.68 175.85L265.82 178.90L269.14 182.94L263.75 183.30L259.19 179.76L252.14 184.53L243.85 185.14L238.88 178.90L238.88 163.86L244.68 152.49L245.93 122.89Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 43,
      "name": "Dickson",
      "name_full": "DICKSON COUNTY",
      "path": "M316.80 71.53L321.77 61.38L323.02 49.15L347.06 52.33L349.13 50.99L354.10 50.74L364.46 53.31L364.05 58.08L359.91 61.38L363.22 63.22L360.32 66.64L364.88 71.65L363.22 74.83L361.15 89.75L358.66 102.59L320.53 97.82L318.46 77.16L316.80 71.53Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 45,
      "name": "Dyer",
      "name_full": "DYER COUNTY",
      "path": "M66.46 96.72L71.44 93.91L72.68 84.74L81.80 79.85L83.04 75.45L78.48 70.43L95.06 70.06L95.47 66.52L133.61 67.62L132.36 93.05L129.46 96.85L127.39 102.10L119.10 112.99L111.64 113.72L104.18 104.43L94.65 104.18L91.74 107.00L78.48 107.61L76.82 110.42L75.58 107.36L68.12 101.37L66.46 96.72Z",
      "msa_name": "DYERSBURG, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 47,
      "name": "Fayette",
      "name_full": "FAYETTE COUNTY",
      "path": "M78.07 185.63L82.21 182.94L96.72 181.84L129.88 182.57L128.63 237.48L128.22 239.92L110.40 240.05L76.82 239.80L78.07 185.63Z",
      "msa_name": "MEMPHIS, TN-MS-AR",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 49,
      "name": "Fentress",
      "name_full": "FENTRESS COUNTY",
      "path": "M599.05 38.88L601.13 38.39L602.78 25.67L608.59 17.97L619.78 14.06L628.90 15.65L638.01 22.13L644.23 22.13L648.79 34.85L652.52 40.59L647.55 44.02L645.06 43.28L643.40 48.66L638.01 50.38L636.36 54.53L627.65 56.25L626.41 62.73L623.09 67.13L623.92 74.59L621.02 75.93L612.73 74.96L609.83 72.51L601.54 77.03L599.47 76.18L603.61 68.84L599.05 53.43L599.05 38.88Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 51,
      "name": "Franklin",
      "name_full": "FRANKLIN COUNTY",
      "path": "M467.67 191.62L479.27 187.58L493.36 190.28L497.51 194.31L500.41 193.94L507.87 197.98L512.43 207.40L513.67 207.76L513.26 240.78L461.86 240.41L461.04 240.41L461.04 221.09L462.69 205.68L468.08 197.00L467.67 191.62Z",
      "msa_name": "WINCHESTER, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 53,
      "name": "Gibson",
      "name_full": "GIBSON COUNTY",
      "path": "M133.61 67.62L155.57 68.11L155.99 65.05L163.45 71.65L169.66 79.24L178.37 80.83L186.66 87.92L185.41 125.83L185.00 126.56L160.96 125.71L155.16 121.43L138.58 116.41L136.09 111.03L135.68 101.37L129.46 96.85L132.36 93.05L133.61 67.62Z",
      "msa_name": "JACKSON, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 55,
      "name": "Giles",
      "name_full": "GILES COUNTY",
      "path": "M358.25 177.43L363.64 177.19L367.37 174.26L378.56 177.68L383.12 181.10L386.85 179.76L390.99 181.84L393.06 194.43L398.45 196.63L400.11 193.45L402.18 201.65L400.94 240.29L357.83 239.31L356.18 239.19L357.42 221.58L359.49 215.96L356.59 214.49L357.42 206.78L357.42 184.89L358.25 177.43Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 57,
      "name": "Grainger",
      "name_full": "GRAINGER COUNTY",
      "path": "M759.45 73.37L763.18 67.25L762.77 57.96L766.91 47.81L773.13 47.56L775.62 44.51L784.32 45.97L786.81 42.92L792.20 43.53L793.44 38.02L799.24 38.02L803.39 37.05L811.68 40.59L814.58 55.63L812.09 59.18L806.29 54.53L792.20 65.78L790.12 71.90L781.83 70.92L775.20 73.49L774.37 77.16L770.64 76.30L771.47 81.93L766.08 78.99L766.91 85.35L763.18 81.19L759.45 73.37Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 59,
      "name": "Greene",
      "name_full": "GREENE COUNTY",
      "path": "M824.94 71.04L827.84 70.06L834.47 62.36L840.27 57.47L845.25 55.76L851.46 49.15L853.95 50.01L862.66 44.02L865.56 45.00L878.41 38.39L886.69 37.17L884.62 75.93L890.84 83.15L892.91 85.60L890.01 91.10L886.69 87.43L873.02 95.99L864.73 107.97L861.41 104.18L856.02 104.67L832.40 79.60L824.11 74.47L824.94 71.04Z",
      "msa_name": "GREENEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 61,
      "name": "Grundy",
      "name_full": "GRUNDY COUNTY",
      "path": "M507.87 197.98L508.70 192.11L511.60 189.54L510.36 175.97L512.02 164.59L518.23 167.28L531.91 163.86L543.10 163.49L551.39 169.85L551.39 177.68L557.19 181.35L554.71 188.20L548.49 193.70L537.30 195.66L531.08 197.98L533.15 205.07L527.77 208.50L518.23 204.71L512.43 207.40L507.87 197.98Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 63,
      "name": "Hamblen",
      "name_full": "HAMBLEN COUNTY",
      "path": "M814.58 55.63L819.14 55.02L825.35 47.69L828.67 54.66L834.47 62.36L827.84 70.06L824.94 71.04L822.87 71.65L823.70 78.62L819.14 75.45L815.82 79.11L817.06 84.74L812.50 78.14L800.90 74.96L790.95 74.71L790.12 71.90L792.20 65.78L806.29 54.53L812.09 59.18L814.58 55.63Z",
      "msa_name": "MORRISTOWN, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 65,
      "name": "Hamilton",
      "name_full": "HAMILTON COUNTY",
      "path": "M558.44 241.51L568.38 233.44L571.28 226.72L567.97 221.95L568.38 218.16L584.96 193.70L587.03 188.69L593.67 174.26L597.40 173.89L601.54 178.17L605.27 176.95L611.07 180.86L609.42 185.14L615.63 187.46L619.36 198.22L612.32 213.02L610.24 219.75L613.97 234.18L617.70 236.99L615.63 240.90L582.48 241.27L571.28 241.51L558.44 241.51Z",
      "msa_name": "CHATTANOOGA, TN-GA",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 67,
      "name": "Hancock",
      "name_full": "HANCOCK COUNTY",
      "path": "M789.71 11.73L812.09 11.61L814.16 12.22L845.66 12.22L863.48 12.22L849.81 19.56L842.76 16.50L830.33 23.59L820.38 33.99L821.62 36.43L811.68 40.59L803.39 37.05L799.24 38.02L801.31 31.42L798.00 20.66L789.71 11.73Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 69,
      "name": "Hardeman",
      "name_full": "HARDEMAN COUNTY",
      "path": "M129.88 182.57L130.29 177.56L142.31 177.68L169.66 178.29L169.66 184.41L175.05 192.23L176.30 203.85L175.88 239.80L171.74 239.80L149.36 239.92L128.22 239.92L128.63 237.48L129.88 182.57Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 71,
      "name": "Hardin",
      "name_full": "HARDIN COUNTY",
      "path": "M224.79 184.89L225.20 179.51L238.88 178.90L243.85 185.14L252.14 184.53L259.19 179.76L263.75 183.30L266.24 189.17L264.58 196.51L268.72 197.12L268.31 238.34L243.44 237.97L243.44 239.80L224.79 239.80L222.72 239.80L224.79 184.89Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 73,
      "name": "Hawkins",
      "name_full": "HAWKINS COUNTY",
      "path": "M811.68 40.59L821.62 36.43L820.38 33.99L830.33 23.59L842.76 16.50L849.81 19.56L863.48 12.22L889.18 12.22L889.18 22.86L887.11 26.28L878.41 31.91L880.89 35.33L878.41 38.39L865.56 45.00L862.66 44.02L853.95 50.01L851.46 49.15L845.25 55.76L840.27 57.47L834.47 62.36L828.67 54.66L825.35 47.69L819.14 55.02L814.58 55.63L811.68 40.59Z",
      "msa_name": "KINGSPORT-BRISTOL, TN-VA",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 75,
      "name": "Haywood",
      "name_full": "HAYWOOD COUNTY",
      "path": "M109.98 122.77L115.37 129.13L119.93 131.70L131.53 134.39L137.75 139.65L143.14 140.50L142.31 177.68L130.29 177.56L129.88 182.57L96.72 181.84L97.13 161.29L93.40 156.52L97.13 154.44L97.55 141.97L102.11 132.80L100.45 130.11L105.01 122.04L109.98 122.77Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 77,
      "name": "Henderson",
      "name_full": "HENDERSON COUNTY",
      "path": "M196.61 126.81L201.16 121.79L245.93 122.89L244.68 152.49L238.88 163.86L238.88 178.90L225.20 179.51L224.79 169.00L218.99 170.46L208.21 166.31L203.65 161.05L201.58 155.54L195.78 155.42L196.61 126.81Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 79,
      "name": "Henry",
      "name_full": "HENRY COUNTY",
      "path": "M206.97 25.43L210.28 25.43L260.43 26.04L259.60 33.62L267.89 45.48L255.87 45.61L255.05 52.58L257.12 59.79L250.90 65.66L246.34 75.81L242.20 79.73L242.20 76.06L205.31 75.20L206.97 25.43Z",
      "msa_name": "PARIS, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 81,
      "name": "Hickman",
      "name_full": "HICKMAN COUNTY",
      "path": "M299.39 119.71L300.64 110.18L306.02 108.83L311.83 104.43L320.53 101.13L320.53 97.82L358.66 102.59L357.42 118.00L355.35 135.98L342.91 145.27L329.23 151.63L318.87 149.43L314.31 146.13L306.02 152.37L296.49 144.66L299.39 119.71Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 83,
      "name": "Houston",
      "name_full": "HOUSTON COUNTY",
      "path": "M269.14 46.46L279.08 49.15L287.37 50.01L294.83 47.93L299.39 44.38L313.90 44.51L314.31 48.17L323.02 49.15L321.77 61.38L316.80 71.53L314.73 68.60L305.61 68.11L294.83 62.36L285.72 63.71L272.45 62.24L272.04 52.33L269.14 46.46Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 85,
      "name": "Humphreys",
      "name_full": "HUMPHREYS COUNTY",
      "path": "M272.45 62.24L285.72 63.71L294.83 62.36L305.61 68.11L314.73 68.60L316.80 71.53L318.46 77.16L320.53 97.82L320.53 101.13L311.83 104.43L306.02 108.83L300.64 110.18L299.39 119.71L287.79 120.08L283.64 124.73L277.01 119.84L271.21 119.47L273.70 115.92L275.35 106.02L265.41 104.43L264.16 101.62L266.65 92.81L276.18 78.26L276.60 73.98L272.45 62.24Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 87,
      "name": "Jackson",
      "name_full": "JACKSON COUNTY",
      "path": "M517.40 38.15L519.06 25.67L524.45 23.23L531.91 22.49L532.74 26.16L546.83 29.71L555.95 39.37L555.95 53.80L555.95 56.98L551.39 62.24L539.78 66.40L523.21 62.97L517.40 60.40L515.33 55.76L517.40 38.15Z",
      "msa_name": "COOKEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 89,
      "name": "Jefferson",
      "name_full": "JEFFERSON COUNTY",
      "path": "M766.91 85.35L766.08 78.99L771.47 81.93L770.64 76.30L774.37 77.16L775.20 73.49L781.83 70.92L790.12 71.90L790.95 74.71L800.90 74.96L812.50 78.14L817.06 84.74L813.75 97.21L812.09 95.75L809.60 110.79L808.36 111.64L795.93 106.26L789.29 107.73L783.49 101.86L768.57 90.73L766.50 91.34L762.35 83.52L766.91 85.35Z",
      "msa_name": "MORRISTOWN, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 91,
      "name": "Johnson",
      "name_full": "JOHNSON COUNTY",
      "path": "M961.30 24.45L967.93 16.01L979.54 9.41L1000.26 9.65L996.94 13.08L993.21 20.41L994.87 30.20L992.38 31.67L990.73 41.20L993.63 48.66L986.58 48.66L983.27 45.85L978.71 47.32L969.17 55.88L967.52 59.06L961.71 55.76L959.23 49.40L955.91 49.28L952.60 44.51L963.37 30.93L965.44 29.59L961.30 24.45Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 93,
      "name": "Knox",
      "name_full": "KNOX COUNTY",
      "path": "M735.41 70.31L737.49 72.63L759.45 73.37L763.18 81.19L766.91 85.35L762.35 83.52L766.50 91.34L766.91 102.23L752.41 112.87L745.78 119.35L739.14 118.61L735.00 114.46L725.47 114.46L727.54 119.10L719.25 118.00L713.03 120.33L711.79 125.83L709.30 124.48L698.11 111.52L697.28 109.56L697.28 105.28L701.43 106.51L705.99 97.82L711.37 98.68L721.74 91.59L718.01 86.33L735.41 70.31Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 95,
      "name": "Lake",
      "name_full": "LAKE COUNTY",
      "path": "M88.43 48.91L92.57 43.65L88.43 36.43L91.33 28.61L88.84 25.92L95.06 26.04L94.23 29.83L99.62 30.69L102.94 25.80L111.22 25.18L109.57 38.51L104.59 46.71L104.59 52.09L101.69 59.91L95.47 66.52L95.06 70.06L78.48 70.43L69.78 63.34L71.02 60.77L83.46 62.73L89.67 60.89L89.26 57.59L80.55 52.82L80.55 48.30L88.43 48.91Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 97,
      "name": "Lauderdale",
      "name_full": "LAUDERDALE COUNTY",
      "path": "M76.82 110.42L78.48 107.61L91.74 107.00L94.65 104.18L104.18 104.43L111.64 113.72L109.98 122.77L105.01 122.04L100.45 130.11L102.11 132.80L97.55 141.97L97.13 154.44L93.40 156.52L89.67 153.34L75.99 146.86L67.29 148.57L63.56 146.62L50.71 156.40L46.15 162.52L40.77 156.40L42.01 153.47L52.78 148.33L51.54 143.68L46.57 146.50L42.84 144.42L40.35 136.10L46.57 131.09L50.30 133.66L57.34 130.96L61.07 124.61L65.63 124.48L70.19 120.45L61.90 116.05L65.63 110.05L75.58 112.87L76.82 110.42Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 99,
      "name": "Lawrence",
      "name_full": "LAWRENCE COUNTY",
      "path": "M315.97 182.45L322.60 182.45L323.43 180.13L330.48 179.27L330.48 174.01L344.57 174.13L348.30 175.85L358.25 177.43L357.42 184.89L357.42 206.78L356.59 214.49L359.49 215.96L357.42 221.58L356.18 239.19L312.24 238.58L314.31 230.88L313.90 218.89L315.97 212.04L315.97 182.45Z",
      "msa_name": "LAWRENCEBURG, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 101,
      "name": "Lewis",
      "name_full": "LEWIS COUNTY",
      "path": "M306.02 152.37L314.31 146.13L318.87 149.43L329.23 151.63L342.91 145.27L341.67 155.91L345.40 160.93L349.13 162.03L350.37 170.34L348.30 175.85L344.57 174.13L330.48 174.01L330.48 179.27L323.43 180.13L322.60 182.45L315.97 182.45L312.24 177.07L307.68 176.21L307.68 171.81L299.39 170.34L302.29 167.16L303.12 161.17L306.85 158.24L306.02 152.37Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 103,
      "name": "Lincoln",
      "name_full": "LINCOLN COUNTY",
      "path": "M402.18 201.65L411.30 203.12L417.10 197.12L428.29 192.60L428.29 187.22L437.00 188.69L437.00 194.80L444.46 197.49L452.33 205.68L455.23 214.73L455.23 220.85L461.04 221.09L461.04 240.41L407.16 240.29L400.94 240.29L402.18 201.65Z",
      "msa_name": "FAYETTEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 105,
      "name": "Loudon",
      "name_full": "LOUDON COUNTY",
      "path": "M661.22 147.47L667.44 143.68L669.51 137.20L671.59 137.20L680.70 128.64L683.61 129.74L684.85 122.77L688.58 120.69L690.65 112.01L696.04 114.58L698.11 111.52L709.30 124.48L708.06 129.74L710.96 131.33L708.89 137.69L713.45 145.15L706.82 152.24L699.36 150.78L695.21 145.88L687.34 144.42L682.78 147.96L679.88 143.56L668.27 146.37L667.86 150.29L661.22 147.47Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 111,
      "name": "Macon",
      "name_full": "MACON COUNTY",
      "path": "M473.88 5.74L500.41 7.33L521.96 8.31L519.06 25.67L517.40 38.15L500.00 36.19L478.44 33.50L475.54 28.12L471.40 27.39L473.88 5.74Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 113,
      "name": "Madison",
      "name_full": "MADISON COUNTY",
      "path": "M143.14 140.50L148.94 143.68L163.45 127.54L160.96 125.71L185.00 126.56L196.61 126.81L195.78 155.42L195.78 158.11L188.73 169.49L172.57 178.29L169.66 178.29L142.31 177.68L143.14 140.50Z",
      "msa_name": "JACKSON, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 115,
      "name": "Marion",
      "name_full": "MARION COUNTY",
      "path": "M512.43 207.40L518.23 204.71L527.77 208.50L533.15 205.07L531.08 197.98L537.30 195.66L548.49 193.70L548.90 195.29L561.75 201.77L566.73 207.40L568.38 218.16L567.97 221.95L571.28 226.72L568.38 233.44L558.44 241.51L543.10 241.39L513.26 240.78L513.67 207.76L512.43 207.40Z",
      "msa_name": "CHATTANOOGA, TN-GA",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 117,
      "name": "Marshall",
      "name_full": "MARSHALL COUNTY",
      "path": "M407.57 138.55L418.35 138.06L423.73 141.48L420.83 169.12L421.66 177.19L426.22 186.97L428.29 187.22L428.29 192.60L417.10 197.12L411.30 203.12L402.18 201.65L400.11 193.45L398.45 196.63L393.06 194.43L390.99 181.84L386.85 179.76L387.26 174.87L390.99 173.15L399.69 164.35L402.18 156.28L403.84 140.01L407.57 138.55Z",
      "msa_name": "LEWISBURG, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 119,
      "name": "Maury",
      "name_full": "MAURY COUNTY",
      "path": "M342.91 145.27L355.35 135.98L357.42 118.00L378.14 125.83L400.11 135.98L407.57 138.55L403.84 140.01L402.18 156.28L399.69 164.35L390.99 173.15L387.26 174.87L386.85 179.76L383.12 181.10L378.56 177.68L367.37 174.26L363.64 177.19L358.25 177.43L348.30 175.85L350.37 170.34L349.13 162.03L345.40 160.93L341.67 155.91L342.91 145.27Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 107,
      "name": "McMinn",
      "name_full": "MCMINN COUNTY",
      "path": "M629.31 189.30L635.94 174.38L638.84 172.91L642.16 166.43L645.06 164.96L657.08 147.35L661.22 147.47L667.86 150.29L677.39 173.28L678.22 179.02L681.53 182.45L682.36 192.11L676.14 193.70L671.59 198.47L669.10 201.16L651.69 201.04L647.55 204.83L644.23 202.87L638.43 194.56L629.31 189.30Z",
      "msa_name": "ATHENS, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 109,
      "name": "McNairy",
      "name_full": "MCNAIRY COUNTY",
      "path": "M176.30 203.85L183.76 203.97L187.07 195.04L189.97 193.70L192.87 187.71L201.16 184.77L224.79 184.89L222.72 239.80L175.88 239.80L176.30 203.85Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 121,
      "name": "Meigs",
      "name_full": "MEIGS COUNTY",
      "path": "M611.07 180.86L616.88 172.67L619.36 176.58L623.51 176.09L625.17 170.34L629.31 168.39L627.65 160.80L636.77 160.44L635.11 156.28L638.43 154.44L638.43 143.19L645.06 140.99L645.06 131.94L650.86 139.04L655.01 136.10L657.08 138.42L657.08 147.35L645.06 164.96L642.16 166.43L638.84 172.91L635.94 174.38L629.31 189.30L621.44 197.98L619.36 198.22L615.63 187.46L609.42 185.14L611.07 180.86Z",
      "msa_name": "ATHENS, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 123,
      "name": "Monroe",
      "name_full": "MONROE COUNTY",
      "path": "M667.86 150.29L668.27 146.37L679.88 143.56L682.78 147.96L687.34 144.42L695.21 145.88L699.36 150.78L706.82 152.24L713.45 157.13L717.59 157.26L719.25 162.15L729.20 160.44L727.54 165.69L735.83 169.73L733.34 173.15L726.30 180.86L727.95 186.24L724.22 189.30L725.47 197.61L717.18 203.97L705.57 204.46L704.33 201.28L695.21 207.15L694.80 209.72L688.99 210.09L687.34 205.93L671.59 198.47L676.14 193.70L682.36 192.11L681.53 182.45L678.22 179.02L677.39 173.28L667.86 150.29Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 125,
      "name": "Montgomery",
      "name_full": "MONTGOMERY COUNTY",
      "path": "M308.10 5.98L343.33 5.50L369.02 5.37L366.95 16.62L368.61 18.46L368.19 31.91L364.88 37.41L361.56 36.43L349.96 46.34L349.13 50.99L347.06 52.33L323.02 49.15L314.31 48.17L313.90 44.51L308.10 5.98Z",
      "msa_name": "CLARKSVILLE, TN-KY",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 127,
      "name": "Moore",
      "name_full": "MOORE COUNTY",
      "path": "M437.00 188.69L441.14 187.71L442.80 191.01L449.02 193.82L450.26 189.79L454.82 189.66L468.08 180.49L465.18 184.04L469.33 189.66L467.67 191.62L468.08 197.00L462.69 205.68L461.04 221.09L455.23 220.85L455.23 214.73L452.33 205.68L444.46 197.49L437.00 194.80L437.00 188.69Z",
      "msa_name": "TULLAHOMA-MANCHESTER, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 129,
      "name": "Morgan",
      "name_full": "MORGAN COUNTY",
      "path": "M647.55 44.02L657.91 58.32L662.47 58.81L662.88 63.09L674.07 67.74L677.80 73.49L676.56 76.67L680.29 81.32L684.85 83.27L688.99 89.88L676.97 98.80L665.78 101.25L664.54 103.82L658.74 104.67L650.03 109.81L645.47 97.58L637.18 88.29L635.53 83.88L632.63 84.86L628.07 77.28L623.92 74.59L623.09 67.13L626.41 62.73L627.65 56.25L636.36 54.53L638.01 50.38L643.40 48.66L645.06 43.28L647.55 44.02Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 131,
      "name": "Obion",
      "name_full": "OBION COUNTY",
      "path": "M111.22 25.18L116.61 24.57L151.43 25.31L170.49 25.18L171.32 25.18L172.57 38.39L164.28 40.84L157.23 38.15L155.99 65.05L155.57 68.11L133.61 67.62L95.47 66.52L101.69 59.91L104.59 52.09L104.59 46.71L109.57 38.51L111.22 25.18Z",
      "msa_name": "UNION CITY, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 133,
      "name": "Overton",
      "name_full": "OVERTON COUNTY",
      "path": "M555.95 39.37L557.61 32.15L561.75 25.92L567.97 24.94L574.19 21.64L580.40 21.15L587.45 23.47L596.15 31.91L599.05 38.88L599.05 53.43L603.61 68.84L599.47 76.18L589.52 75.08L575.84 68.35L575.43 65.78L564.65 63.22L560.92 59.55L560.09 53.56L555.95 53.80L555.95 39.37Z",
      "msa_name": "COOKEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 135,
      "name": "Perry",
      "name_full": "PERRY COUNTY",
      "path": "M269.97 123.02L271.21 119.47L277.01 119.84L283.64 124.73L287.79 120.08L299.39 119.71L296.49 144.66L306.02 152.37L306.85 158.24L303.12 161.17L302.29 167.16L299.39 170.34L289.45 170.10L267.89 174.62L265.82 178.90L261.68 175.85L267.89 170.46L269.55 165.94L262.51 150.65L264.58 145.15L262.92 137.08L267.89 130.72L269.97 123.02Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 137,
      "name": "Pickett",
      "name_full": "PICKETT COUNTY",
      "path": "M580.40 21.15L582.48 15.16L581.23 7.57L616.05 9.16L638.01 10.88L644.23 22.13L638.01 22.13L628.90 15.65L619.78 14.06L608.59 17.97L602.78 25.67L601.13 38.39L599.05 38.88L596.15 31.91L587.45 23.47L580.40 21.15Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 139,
      "name": "Polk",
      "name_full": "POLK COUNTY",
      "path": "M647.55 204.83L651.69 201.04L669.10 201.16L671.59 198.47L687.34 205.93L688.99 210.09L694.80 209.72L691.48 240.78L657.08 240.78L638.84 240.90L643.82 227.57L642.16 226.96L647.96 214.61L647.55 204.83Z",
      "msa_name": "CLEVELAND, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 141,
      "name": "Putnam",
      "name_full": "PUTNAM COUNTY",
      "path": "M523.21 62.97L539.78 66.40L551.39 62.24L555.95 56.98L555.95 53.80L560.09 53.56L560.92 59.55L564.65 63.22L575.43 65.78L575.84 68.35L589.52 75.08L599.47 76.18L601.54 77.03L595.32 82.66L584.55 82.42L584.96 89.02L582.48 99.78L577.09 97.82L577.50 92.32L554.71 85.11L548.49 86.33L545.17 90.98L542.69 90.24L538.54 94.64L533.98 87.55L529.84 85.11L523.62 85.60L519.89 78.01L523.21 62.97Z",
      "msa_name": "COOKEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 143,
      "name": "Rhea",
      "name_full": "RHEA COUNTY",
      "path": "M622.68 130.72L636.36 121.67L638.43 121.67L637.60 123.26L643.40 128.27L641.33 131.82L645.06 131.94L645.06 140.99L638.43 143.19L638.43 154.44L635.11 156.28L636.77 160.44L627.65 160.80L629.31 168.39L625.17 170.34L623.51 176.09L619.36 176.58L616.88 172.67L611.07 180.86L605.27 176.95L601.54 178.17L597.40 173.89L599.88 171.44L596.15 169.24L601.54 163.13L600.71 157.87L607.76 151.14L622.68 130.72Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 145,
      "name": "Roane",
      "name_full": "ROANE COUNTY",
      "path": "M638.43 121.67L644.65 116.90L650.03 109.81L658.74 104.67L664.54 103.82L665.78 101.25L676.97 98.80L688.99 89.88L691.48 97.95L697.28 109.56L698.11 111.52L696.04 114.58L690.65 112.01L688.58 120.69L684.85 122.77L683.61 129.74L680.70 128.64L671.59 137.20L669.51 137.20L667.44 143.68L661.22 147.47L657.08 147.35L657.08 138.42L655.01 136.10L650.86 139.04L645.06 131.94L641.33 131.82L643.40 128.27L637.60 123.26L638.43 121.67Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 147,
      "name": "Robertson",
      "name_full": "ROBERTSON COUNTY",
      "path": "M369.02 5.37L375.24 5.25L409.64 4.39L429.54 3.91L432.44 6.60L424.56 20.78L422.49 29.83L417.52 38.88L411.30 37.17L410.47 39.13L402.60 46.95L394.31 41.45L392.23 42.30L383.53 44.26L381.46 40.96L368.19 31.91L368.61 18.46L366.95 16.62L369.02 5.37Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 149,
      "name": "Rutherford",
      "name_full": "RUTHERFORD COUNTY",
      "path": "M426.22 101.37L427.05 95.75L432.02 91.83L434.92 84.49L437.00 88.65L438.24 82.54L460.21 98.92L468.50 102.35L479.27 101.98L480.10 103.33L481.34 108.95L478.03 113.23L475.96 130.48L473.88 138.91L469.33 141.11L469.33 149.19L458.13 144.54L449.85 150.41L448.60 146.25L440.73 145.52L438.24 141.11L424.15 139.28L423.73 141.48L418.35 138.06L416.69 136.35L421.25 126.56L427.05 126.68L427.88 117.39L425.39 108.83L426.22 101.37Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 151,
      "name": "Scott",
      "name_full": "SCOTT COUNTY",
      "path": "M638.01 10.88L638.84 10.88L665.78 11.98L698.53 12.59L699.77 20.78L695.62 25.06L690.65 24.33L688.16 30.44L689.82 41.57L690.65 56.25L685.26 59.79L685.68 65.91L681.95 71.90L677.80 73.49L674.07 67.74L662.88 63.09L662.47 58.81L657.91 58.32L647.55 44.02L652.52 40.59L648.79 34.85L644.23 22.13L638.01 10.88Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 153,
      "name": "Sequatchie",
      "name_full": "SEQUATCHIE COUNTY",
      "path": "M543.10 163.49L548.90 163.25L560.09 161.29L564.24 158.36L563.00 162.15L566.73 169.12L576.67 179.76L587.03 188.69L584.96 193.70L568.38 218.16L566.73 207.40L561.75 201.77L548.90 195.29L548.49 193.70L554.71 188.20L557.19 181.35L551.39 177.68L551.39 169.85L543.10 163.49Z",
      "msa_name": "CHATTANOOGA, TN-GA",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 155,
      "name": "Sevier",
      "name_full": "SEVIER COUNTY",
      "path": "M766.50 91.34L768.57 90.73L783.49 101.86L789.29 107.73L795.93 106.26L808.36 111.64L808.36 115.07L813.75 122.40L810.85 125.95L812.50 129.62L812.09 137.57L814.58 137.32L814.58 140.01L807.95 145.88L803.80 145.03L801.73 148.21L792.61 152.12L788.05 158.24L776.86 159.09L774.37 156.65L767.74 158.11L767.74 140.87L762.77 137.81L752.41 112.87L766.91 102.23L766.50 91.34Z",
      "msa_name": "SEVIERVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 157,
      "name": "Shelby",
      "name_full": "SHELBY COUNTY",
      "path": "M27.09 184.53L29.16 181.71L29.99 181.10L30.82 182.69L61.49 183.92L61.49 181.47L70.19 180.98L70.19 183.79L78.07 185.63L76.82 239.80L67.71 239.80L0.15 239.80L1.39 233.81L11.75 235.40L15.48 223.17L19.21 219.99L24.19 222.56L28.33 219.50L22.11 212.41L27.09 207.15L24.60 203.60L18.38 202.75L16.73 197.00L23.36 195.78L23.36 190.28L27.09 184.53Z",
      "msa_name": "MEMPHIS, TN-MS-AR",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 159,
      "name": "Smith",
      "name_full": "SMITH COUNTY",
      "path": "M500.00 36.19L517.40 38.15L515.33 55.76L517.40 60.40L523.21 62.97L519.89 78.01L516.16 78.50L513.26 83.39L507.87 80.21L507.87 82.90L502.48 81.07L499.17 84.37L490.88 84.49L481.76 54.66L488.39 46.22L493.36 42.43L499.58 40.47L500.00 36.19Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 161,
      "name": "Stewart",
      "name_full": "STEWART COUNTY",
      "path": "M258.78 0.24L284.06 2.32L283.64 6.60L301.88 6.11L308.10 5.98L313.90 44.51L299.39 44.38L294.83 47.93L287.37 50.01L279.08 49.15L269.14 46.46L267.89 45.48L259.60 33.62L260.43 26.04L262.92 18.21L258.78 0.24Z",
      "msa_name": "CLARKSVILLE, TN-KY",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 163,
      "name": "Sullivan",
      "name_full": "SULLIVAN COUNTY",
      "path": "M889.18 12.22L925.65 11.98L931.46 11.98L942.65 12.10L967.10 12.22L968.34 9.04L979.54 9.41L967.93 16.01L961.30 24.45L955.08 27.63L937.67 39.86L930.63 37.05L924.83 40.35L916.95 39.37L912.81 34.60L907.42 33.62L890.01 36.56L882.96 33.87L880.89 35.33L878.41 31.91L887.11 26.28L889.18 22.86L889.18 12.22Z",
      "msa_name": "KINGSPORT-BRISTOL, TN-VA",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 165,
      "name": "Sumner",
      "name_full": "SUMNER COUNTY",
      "path": "M432.44 6.60L439.07 3.91L450.26 4.15L473.88 5.74L471.40 27.39L470.15 32.52L466.84 32.28L466.42 45.73L465.18 47.32L463.11 52.33L456.06 52.45L457.72 49.89L453.99 46.83L452.75 52.70L445.70 49.03L438.24 54.29L434.92 51.11L429.12 61.87L423.73 60.53L423.73 55.76L414.62 48.05L410.47 39.13L411.30 37.17L417.52 38.88L422.49 29.83L424.56 20.78L432.44 6.60Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 167,
      "name": "Tipton",
      "name_full": "TIPTON COUNTY",
      "path": "M46.15 162.52L50.71 156.40L63.56 146.62L67.29 148.57L75.99 146.86L89.67 153.34L93.40 156.52L97.13 161.29L96.72 181.84L82.21 182.94L78.07 185.63L70.19 183.79L70.19 180.98L61.49 181.47L61.49 183.92L30.82 182.69L29.99 181.10L33.72 172.54L29.99 167.41L32.06 160.31L35.79 159.21L44.91 166.06L46.15 162.52ZM19.63 177.07L25.84 170.95L29.16 181.71L27.09 184.53L20.87 180.25L20.04 185.51L15.07 184.77L16.31 179.15L19.63 177.07Z",
      "msa_name": "MEMPHIS, TN-MS-AR",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 169,
      "name": "Trousdale",
      "name_full": "TROUSDALE COUNTY",
      "path": "M465.18 47.32L466.42 45.73L466.84 32.28L470.15 32.52L471.40 27.39L475.54 28.12L478.44 33.50L500.00 36.19L499.58 40.47L493.36 42.43L488.39 46.22L481.76 54.66L473.88 48.05L469.33 48.91L468.91 53.31L465.18 47.32Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 171,
      "name": "Unicoi",
      "name_full": "UNICOI COUNTY",
      "path": "M890.01 91.10L892.91 85.60L890.84 83.15L898.71 75.57L909.08 74.83L916.95 66.64L920.27 60.77L922.75 59.79L929.80 63.58L928.56 66.88L933.12 69.70L933.94 74.47L931.04 78.14L926.07 77.52L919.02 80.09L911.56 86.45L906.59 95.75L901.20 100.03L894.98 103.33L888.77 100.88L890.01 91.10Z",
      "msa_name": "JOHNSON CITY, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 173,
      "name": "Union",
      "name_full": "UNION COUNTY",
      "path": "M727.95 58.32L731.68 54.29L732.10 46.34L734.17 39.74L737.90 41.57L739.56 37.05L744.53 34.97L747.85 37.05L751.16 34.72L755.72 39.98L759.45 47.69L763.60 44.75L766.91 47.81L762.77 57.96L763.18 67.25L759.45 73.37L737.49 72.63L735.41 70.31L732.10 66.88L727.95 58.32Z",
      "msa_name": "KNOXVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 175,
      "name": "Van Buren",
      "name_full": "VAN BUREN COUNTY",
      "path": "M543.52 125.95L547.25 124.36L553.05 126.44L561.34 122.16L571.28 125.71L582.48 122.16L582.06 126.20L581.65 127.05L583.72 129.99L583.72 130.11L582.48 136.47L564.24 158.36L560.09 161.29L548.90 163.25L544.34 151.14L543.10 138.30L544.76 131.82L542.27 130.84L543.52 125.95Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 177,
      "name": "Warren",
      "name_full": "WARREN COUNTY",
      "path": "M510.77 119.59L526.52 118.12L534.40 120.81L543.52 125.95L542.27 130.84L544.76 131.82L543.10 138.30L544.34 151.14L548.90 163.25L543.10 163.49L531.91 163.86L518.23 167.28L512.02 164.59L503.73 157.50L502.90 150.90L499.58 145.15L497.92 137.81L507.46 122.04L510.77 119.59Z",
      "msa_name": "MCMINNVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 179,
      "name": "Washington",
      "name_full": "WASHINGTON COUNTY",
      "path": "M880.89 35.33L882.96 33.87L890.01 36.56L907.42 33.62L912.81 34.60L916.95 39.37L924.83 40.35L924.83 44.02L920.27 60.77L916.95 66.64L909.08 74.83L898.71 75.57L890.84 83.15L884.62 75.93L886.69 37.17L878.41 38.39L880.89 35.33Z",
      "msa_name": "JOHNSON CITY, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 181,
      "name": "Wayne",
      "name_full": "WAYNE COUNTY",
      "path": "M263.75 183.30L269.14 182.94L265.82 178.90L267.89 174.62L289.45 170.10L299.39 170.34L307.68 171.81L307.68 176.21L312.24 177.07L315.97 182.45L315.97 212.04L313.90 218.89L314.31 230.88L312.24 238.58L268.31 238.34L268.72 197.12L264.58 196.51L266.24 189.17L263.75 183.30Z",
      "msa_name": "NON-METRO",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 183,
      "name": "Weakley",
      "name_full": "WEAKLEY COUNTY",
      "path": "M171.32 25.18L172.57 25.18L206.97 25.43L205.31 75.20L205.31 80.34L191.22 80.09L191.22 87.67L186.66 87.92L178.37 80.83L169.66 79.24L163.45 71.65L155.99 65.05L157.23 38.15L164.28 40.84L172.57 38.39L171.32 25.18Z",
      "msa_name": "MARTIN, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 185,
      "name": "White",
      "name_full": "WHITE COUNTY",
      "path": "M581.65 127.05L583.72 129.99L581.65 127.05ZM534.40 120.81L539.78 117.64L535.64 117.27L539.37 113.60L536.47 100.88L538.54 94.64L542.69 90.24L545.17 90.98L548.49 86.33L554.71 85.11L577.50 92.32L577.09 97.82L582.48 99.78L584.96 109.20L588.69 109.56L585.38 123.87L582.06 126.20L582.48 122.16L571.28 125.71L561.34 122.16L553.05 126.44L547.25 124.36L543.52 125.95L534.40 120.81Z",
      "msa_name": "COOKEVILLE, TN",
      "is_high_cost": false,
      "conforming_1unit": 855400,
      "fha_1unit": 556010
    },
    {
      "fips": 187,
      "name": "Williamson",
      "name_full": "WILLIAMSON COUNTY",
      "path": "M358.66 102.59L361.15 89.75L376.07 90.36L377.73 98.31L390.58 89.26L406.33 91.59L426.22 101.37L425.39 108.83L427.88 117.39L427.05 126.68L421.25 126.56L416.69 136.35L418.35 138.06L407.57 138.55L400.11 135.98L378.14 125.83L357.42 118.00L358.66 102.59Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    },
    {
      "fips": 189,
      "name": "Wilson",
      "name_full": "WILSON COUNTY",
      "path": "M429.12 61.87L434.92 51.11L438.24 54.29L445.70 49.03L452.75 52.70L453.99 46.83L457.72 49.89L456.06 52.45L463.11 52.33L465.18 47.32L468.91 53.31L469.33 48.91L473.88 48.05L481.76 54.66L490.88 84.49L495.85 102.35L487.98 101.74L480.10 103.33L479.27 101.98L468.50 102.35L460.21 98.92L438.24 82.54L436.58 76.79L431.61 72.02L429.12 61.87Z",
      "msa_name": "NASHVILLE-DAVIDSON--MURFREESBORO--FRANKLIN, TN",
      "is_high_cost": true,
      "conforming_1unit": 1086750,
      "fha_1unit": 1086750
    }
  ]
};
