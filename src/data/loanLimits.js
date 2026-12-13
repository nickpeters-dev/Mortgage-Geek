/**
 * Loan limits 2027 (one unit) for the Calculator and PreQual.
 *
 * GENERATED FILE. Do not edit by hand. Built by scripts/build-loan-limits.py from
 * scripts/data/loan_limits_2027_metros.csv and loan_limits_2027_states.csv,
 * which are cut from the national files listed in scripts/data/README.md:
 *   conforming: FHFA 2027 Conforming Loan Limit Values (FullCountyLoanLimitList2027_HERA-BASED_FINAL_FLAT), announced 11/24/2026
 *   FHA: HUD CY2027 FHA forward limits (hud.gov/pub/chums/cy2027-forward-limits.txt), HUD Press Release No. 26-103 dated 12/04/2026
 *
 * va: set equal to the conforming limit, as the tools have always done (see
 * QA_DEFECT_LOG.md O-5: VA has no limit for full entitlement since 2020).
 *
 * DEFAULT_LIMITS: the national conforming baseline and FHA floor.
 * STATE_LIMITS: each state's lowest county limits (used when no metro is chosen).
 * METRO_LIMITS: keyed "STATE|metro name" exactly as in src/data/taxRates.js.
 */

export const LOAN_LIMITS_YEAR = 2027;

export const DEFAULT_LIMITS = {
  "fha": 556010,
  "conv": 855400,
  "va": 855400
};

export const STATE_LIMITS = {
  "AK": {
    "fha": 556010,
    "conv": 1283100,
    "va": 1283100
  },
  "AL": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AZ": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "CA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "CO": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "CT": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "DC": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "DE": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "FL": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "GA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "HI": {
    "fha": 638250,
    "conv": 1283100,
    "va": 1283100
  },
  "IA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "ID": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IL": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IN": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KS": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KY": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "LA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MD": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "ME": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MI": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MN": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MO": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MT": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NC": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "ND": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NE": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NH": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NJ": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NM": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NV": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NY": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "OH": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "OK": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "OR": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "PA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "RI": {
    "fha": 897000,
    "conv": 897000,
    "va": 897000
  },
  "SC": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "SD": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TX": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "UT": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "VA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "VT": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "WA": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "WI": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "WV": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "WY": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  }
};

export const METRO_LIMITS = {
  "AL|Birmingham": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AL|Huntsville": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AL|Mobile": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AZ|Phoenix/Maricopa": {
    "fha": 557750,
    "conv": 855400,
    "va": 855400
  },
  "AZ|Tucson/Pima": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Benton County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Craighead County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Faulkner County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Greene County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Lonoke County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Pulaski County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Saline County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|Washington County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "AR|White County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "CA|Los Angeles": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "CA|San Francisco": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "CA|San Diego": {
    "fha": 1143100,
    "conv": 1143100,
    "va": 1143100
  },
  "CA|Orange County": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "CA|Sacramento": {
    "fha": 768200,
    "conv": 855400,
    "va": 855400
  },
  "CA|Riverside": {
    "fha": 690000,
    "conv": 855400,
    "va": 855400
  },
  "CO|Denver": {
    "fha": 862500,
    "conv": 862500,
    "va": 862500
  },
  "CO|Colorado Springs": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "CO|Aurora/Arapahoe": {
    "fha": 862500,
    "conv": 862500,
    "va": 862500
  },
  "FL|Miami-Dade": {
    "fha": 672750,
    "conv": 855400,
    "va": 855400
  },
  "FL|Jacksonville/Duval": {
    "fha": 580750,
    "conv": 855400,
    "va": 855400
  },
  "FL|Tampa/Hillsborough": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "FL|Orlando/Orange": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "FL|Palm Beach": {
    "fha": 672750,
    "conv": 855400,
    "va": 855400
  },
  "FL|Broward/Ft Lauderdale": {
    "fha": 672750,
    "conv": 855400,
    "va": 855400
  },
  "GA|Atlanta/Fulton": {
    "fha": 718750,
    "conv": 855400,
    "va": 855400
  },
  "GA|Cobb County": {
    "fha": 718750,
    "conv": 855400,
    "va": 855400
  },
  "GA|DeKalb County": {
    "fha": 718750,
    "conv": 855400,
    "va": 855400
  },
  "GA|Gwinnett County": {
    "fha": 718750,
    "conv": 855400,
    "va": 855400
  },
  "IL|Chicago/Cook": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IL|DuPage County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IL|Lake County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IL|Will County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IN|Indianapolis/Marion": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "IN|Fort Wayne/Allen": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KS|Kansas City/Johnson": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KS|Wichita/Sedgwick": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KY|Louisville/Jefferson": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "KY|Lexington/Fayette": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MD|Baltimore City": {
    "fha": 747500,
    "conv": 855400,
    "va": 855400
  },
  "MD|Montgomery County": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "MD|Prince George's": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "MD|Anne Arundel": {
    "fha": 747500,
    "conv": 855400,
    "va": 855400
  },
  "MA|Boston/Suffolk": {
    "fha": 977500,
    "conv": 977500,
    "va": 977500
  },
  "MA|Middlesex County": {
    "fha": 977500,
    "conv": 977500,
    "va": 977500
  },
  "MA|Worcester County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MI|Detroit/Wayne": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MI|Oakland County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MI|Grand Rapids/Kent": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MN|Minneapolis/Hennepin": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MN|St Paul/Ramsey": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|DeSoto County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Forrest County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|George County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Harrison County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Hinds County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Jackson County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Lamar County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Madison County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Marshall County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MS|Rankin County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MO|St Louis City": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "MO|Kansas City/Jackson": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NV|Las Vegas/Clark": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NV|Reno/Washoe": {
    "fha": 667000,
    "conv": 855400,
    "va": 855400
  },
  "NJ|Bergen County": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NJ|Essex County": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NJ|Middlesex County": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NJ|Morris County": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NY|New York City": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NY|Long Island/Nassau": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NY|Westchester": {
    "fha": 1283100,
    "conv": 1224750,
    "va": 1224750
  },
  "NY|Buffalo/Erie": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NC|Charlotte/Mecklenburg": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NC|Raleigh/Wake": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "NC|Durham": {
    "fha": 638250,
    "conv": 855400,
    "va": 855400
  },
  "OH|Columbus/Franklin": {
    "fha": 595700,
    "conv": 855400,
    "va": 855400
  },
  "OH|Cleveland/Cuyahoga": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "OH|Cincinnati/Hamilton": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "OR|Portland/Multnomah": {
    "fha": 711850,
    "conv": 855400,
    "va": 855400
  },
  "OR|Washington County": {
    "fha": 711850,
    "conv": 855400,
    "va": 855400
  },
  "PA|Philadelphia": {
    "fha": 644000,
    "conv": 855400,
    "va": 855400
  },
  "PA|Pittsburgh/Allegheny": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "PA|Montgomery County": {
    "fha": 644000,
    "conv": 855400,
    "va": 855400
  },
  "SC|Charleston": {
    "fha": 730250,
    "conv": 855400,
    "va": 855400
  },
  "SC|Greenville": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "SC|Columbia/Richland": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Anderson County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Blount County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Bradley County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Chattanooga/Hamilton": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Fayette County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Greene County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Hamblen County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Jefferson County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Knoxville/Knox": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Lincoln County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Madison County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Marshall County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Maury County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|McMinn County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Memphis/Shelby": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Nashville/Davidson": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|Putnam County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Rhea County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Roane County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Robertson County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|Rutherford County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|Sevier County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Sullivan County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Sumner County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|Union County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Washington County": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TN|Williamson County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TN|Wilson County": {
    "fha": 1086750,
    "conv": 1086750,
    "va": 1086750
  },
  "TX|Houston/Harris": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  },
  "TX|Dallas/Dallas Co": {
    "fha": 563500,
    "conv": 855400,
    "va": 855400
  },
  "TX|Austin/Travis": {
    "fha": 571550,
    "conv": 855400,
    "va": 855400
  },
  "TX|San Antonio/Bexar": {
    "fha": 557750,
    "conv": 855400,
    "va": 855400
  },
  "TX|Fort Worth/Tarrant": {
    "fha": 563500,
    "conv": 855400,
    "va": 855400
  },
  "TX|Collin County": {
    "fha": 563500,
    "conv": 855400,
    "va": 855400
  },
  "UT|Salt Lake County": {
    "fha": 657800,
    "conv": 855400,
    "va": 855400
  },
  "UT|Utah County": {
    "fha": 621000,
    "conv": 855400,
    "va": 855400
  },
  "VA|Fairfax County": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "VA|Virginia Beach": {
    "fha": 757850,
    "conv": 855400,
    "va": 855400
  },
  "VA|Arlington County": {
    "fha": 1283100,
    "conv": 1283100,
    "va": 1283100
  },
  "VA|Richmond City": {
    "fha": 782000,
    "conv": 855400,
    "va": 855400
  },
  "WA|Seattle/King": {
    "fha": 1063750,
    "conv": 1063750,
    "va": 1063750
  },
  "WA|Tacoma/Pierce": {
    "fha": 1063750,
    "conv": 1063750,
    "va": 1063750
  },
  "WA|Snohomish County": {
    "fha": 1063750,
    "conv": 1063750,
    "va": 1063750
  },
  "WI|Milwaukee": {
    "fha": 557750,
    "conv": 855400,
    "va": 855400
  },
  "WI|Madison/Dane": {
    "fha": 556010,
    "conv": 855400,
    "va": 855400
  }
};
