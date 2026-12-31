// Allow-list schemas for the Geek Log quotes API. Helper module (leading
// underscore), not a serverless function.
//
// Privacy rule: the customer's name and street address never reach the
// server. This file is the server-side enforcement of that rule. It names every
// field a saved quote or template may contain, and validate() REJECTS (does not
// strip) any key it does not name, at any depth. There is no free-text notes
// field. The only free text accepted is short labels: fee names, custom credit
// names, template names, city and county.
//
// Kept self-contained (no import from src/) so the server bundle stays small.
// tests/quoteApi.test.mjs asserts these lists match the engine's outputs and
// the client's serializer, so the two sides cannot drift.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CENTS = 10_000_000_000; // $100M ceiling on any single amount

export const S = {
  int: (min = -MAX_CENTS, max = MAX_CENTS) => ({ t: "int", min, max }),
  num: (min, max) => ({ t: "num", min, max }),
  bool: () => ({ t: "bool" }),
  str: (max, re = null) => ({ t: "str", max, re }),
  oneOf: (values) => ({ t: "enum", values }),
  date: (optional = false) => ({ t: "date", optional }),
  obj: (fields, required = []) => ({ t: "obj", fields, required }),
  arr: (item, max) => ({ t: "arr", item, max }),
};

const PROGRAMS = ["Conventional", "FHA", "VA", "USDA"];
// Worksheet series (engine 1.1.0) plus the named sections engine 1.0.0 saved.
const SECTIONS = ["800", "1100", "1200", "1300", "lender", "services", "title", "government", "other"];
const AUTO_FEES = ["lendersTitle", "ownersTitle", "stateTaxes"];
const LABEL = S.str(60);
const ID = S.str(40, /^[A-Za-z0-9_-]+$/);
const cents = () => S.int(0);
const months = () => S.int(0, 36);

const FEE = S.obj({
  id: ID, name: LABEL, section: S.oneOf(SECTIONS), line: S.str(4, /^\d{3,4}$/), auto: S.oneOf(AUTO_FEES),
  amount: cents(), sellerPaid: S.bool(), financeCharge: S.bool(),
}, ["name", "section", "amount"]);
// kind (1.5.0): "lender" counts toward the IPC limit; "earnest" does not.
const CREDIT = S.obj({ id: ID, name: LABEL, amount: cents(), kind: S.oneOf(["lender", "earnest"]) }, ["name", "amount"]);

// Inputs a template keeps: program setup, down payment %, fees, escrow months, credits.
export const TEMPLATE_INPUT_FIELDS = {
  program: S.oneOf(PROGRAMS),
  termYears: S.int(5, 40),
  downPaymentPct: S.num(0, 100),
  fhaAnnualMipPct: S.num(0, 5),
  convMiFactorPct: S.num(0, 5),
  vaUse: S.oneOf(["first", "subsequent"]),
  vaExempt: S.bool(),
  financeUpfront: S.bool(),
  insurancePrepaidMonths: months(),
  insuranceReserveMonths: months(),
  taxPrepaidMonths: months(),
  taxReserveMonths: months(),
  fees: S.arr(FEE, 60),
  sellerCredit: cents(),
  lenderCredit: cents(),
  lenderCreditMode: S.oneOf(["amount", "pct"]),
  lenderCreditPct: S.num(0, 10),
  earnestMoney: cents(),
  customCredits: S.arr(CREDIT, 20),
  buydown: S.oneOf(["none", "2-1", "3-2-1"]),
  buydownPaidBy: S.oneOf(["seller", "buyer"]),
  sellerCreditBasis: S.oneOf(["lump"]),
};

// Inputs a saved quote keeps: the template's, plus the scenario's amounts,
// rate and points.
export const QUOTE_INPUT_FIELDS = {
  ...TEMPLATE_INPUT_FIELDS,
  ratePct: S.num(0, 25),
  salesPrice: cents(),
  pointsPct: S.num(-10, 10),
  pointsSellerPaid: S.bool(),
  improvements: cents(),
  land: cents(),
  refinancePayoff: cents(),
  debtsPaidOff: cents(),
  otherNewLoans: cents(),
  interestDays: S.int(0, 366),
  insuranceMonthly: cents(),
  taxMonthly: cents(),
  hoaMonthly: cents(),
  aggregateAdjustment: S.int(),
  downPaymentMode: S.oneOf(["pct", "amount"]),
  downPaymentAmount: cents(),
  // Seller credit on the purchase agreement: the editor's cap on all seller
  // money (line L) for Max Seller Credit. Saved, never printed. 0 = not set.
  contractSellerCredit: cents(),
};

export const OVERRIDE_FIELDS = {
  baseLoan: S.int(), upfrontMi: S.int(), upfrontMiFinanced: S.int(), totalLoan: S.int(), pi: S.int(),
  monthlyMi: S.int(), perDiem: S.int(), prepaidInterest: S.int(), insurancePrepaid: S.int(),
  insuranceReserve: S.int(), taxPrepaid: S.int(), taxReserve: S.int(), closingCostsSubtotal: S.int(),
  prepaidsSubtotal: S.int(), F: S.int(), G: S.int(), H: S.int(), K: S.int(), N: S.int(),
  cashToClose: S.int(), monthlyPayment: S.int(), apr: S.num(0, 50), buydownCost: S.int(),
};

const LINE_FIELDS = Object.fromEntries("ABCDEFGHIJKLMN".split("").map((k) => [k, S.int()]));

export const RESULT_FIELDS = {
  baseLoan: S.int(), downPayment: S.int(), upfrontPct: S.num(0, 10), upfrontMi: S.int(),
  upfrontMiFinanced: S.int(), upfrontMiCash: S.int(), totalLoan: S.int(), pi: S.int(),
  annualMiPct: S.num(0, 10), monthlyMi: S.int(), miMonths: S.int(0, 600), miByYear: S.arr(S.int(), 50),
  insuranceMonthly: S.int(), taxMonthly: S.int(), hoaMonthly: S.int(), monthlyPayment: S.int(),
  perDiem: S.int(), interestDays: S.int(0, 366), prepaidInterest: S.int(), insurancePrepaid: S.int(),
  insuranceReserve: S.int(), taxPrepaid: S.int(), taxReserve: S.int(), aggregateAdjustment: S.int(),
  prepaidsSubtotal: S.int(), closingCostsSubtotal: S.int(),
  sectionSubtotals: S.obj(Object.fromEntries(SECTIONS.map((s) => [s, S.int()]))),
  sellerPaidFees: S.int(), lines: S.obj(LINE_FIELDS), cashToClose: S.int(),
  prepaidFinanceCharges: S.int(), amountFinanced: S.int(), apr: S.num(0, 50),
  buydownCost: S.int(), lenderCredit: S.int(), lenderCreditPct: S.num(0, 100), sellerPaidPoints: S.int(), creditsCanPay: S.int(), maxSellerCredit: S.int(), ipcCredits: S.int(), buydownLine: S.str(4, /^\d{4}$/), buydownSellerCredit: S.int(),
  buydownSchedule: S.arr(S.obj({ year: S.int(1, 10), ratePct: S.num(0, 25), pi: S.int(), monthlyPayment: S.int() }, ["year", "ratePct", "pi", "monthlyPayment"]), 4),
};

const STATE = S.str(2, /^([A-Z]{2})?$/);
const COUNTY = S.str(60);

export const QUOTE_SCHEMA = S.obj({
  engineVersion: S.str(12, /^\d+\.\d+\.\d+$/),
  location: S.obj({ city: S.str(60), state: STATE, zip: S.str(5, /^(\d{5})?$/), county: COUNTY, subdivision: LABEL }),
  quoteDate: S.date(),
  goodThrough: S.date(true),
  closingDate: S.date(true),
  options: S.arr(S.obj({ inputs: S.obj(QUOTE_INPUT_FIELDS, ["program", "termYears", "ratePct", "salesPrice"]), overrides: S.obj(OVERRIDE_FIELDS), results: S.obj(RESULT_FIELDS, ["lines", "apr", "cashToClose", "monthlyPayment"]) }, ["inputs", "results"]), 4),
}, ["engineVersion", "quoteDate", "options"]);

export const TEMPLATE_SCHEMA = S.obj({
  name: S.str(60),
  location: S.obj({ state: STATE, county: COUNTY }),
  inputs: S.obj(TEMPLATE_INPUT_FIELDS, ["program"]),
}, ["name", "inputs"]);

// A new construction subdivision: its location and its HOA charges. Picking
// one in the editor fills the HOA dues, three section 1300 fees and the
// location. Money is integer cents.
export const SUBDIVISION_SCHEMA = S.obj({
  name: LABEL,
  city: S.str(60),
  state: STATE,
  county: COUNTY,
  zip: S.str(5, /^(\d{5})?$/),
  hoaMonthly: cents(),
  duesMonthsAtClosing: S.int(0, 12),
  workingCapital: cents(),
  transferFee: cents(),
  // Property tax for the subdivision: assessment ratio (percent of market
  // value) and the city + county rate, percent, to six places. 0 = use the
  // county rate.
  assessmentRatioPct: S.num(0, 100),
  taxRatePct: S.num(0, 20),
}, ["name", "state", "hoaMonthly", "duesMonthsAtClosing", "workingCapital", "transferFee"]);

// Returns null when value conforms, else a short error naming the path. The
// message names field paths only, never the submitted value.
export function validate(value, schema, path = "body") {
  switch (schema.t) {
    case "int":
      return Number.isInteger(value) && value >= schema.min && value <= schema.max ? null : `${path} must be a whole number of cents in range`;
    case "num":
      return typeof value === "number" && Number.isFinite(value) && value >= schema.min && value <= schema.max ? null : `${path} must be a number in range`;
    case "bool":
      return typeof value === "boolean" ? null : `${path} must be true or false`;
    case "str":
      if (typeof value !== "string" || value.length > schema.max) return `${path} must be text of at most ${schema.max} characters`;
      if (schema.re && !schema.re.test(value)) return `${path} has an invalid format`;
      return null;
    case "enum":
      return schema.values.includes(value) ? null : `${path} is not an allowed value`;
    case "date":
      if (schema.optional && value === "") return null;
      return typeof value === "string" && ISO_DATE.test(value) ? null : `${path} must be a YYYY-MM-DD date`;
    case "arr": {
      if (!Array.isArray(value) || value.length > schema.max) return `${path} must be a list of at most ${schema.max}`;
      for (let i = 0; i < value.length; i++) {
        const e = validate(value[i], schema.item, `${path}[${i}]`);
        if (e) return e;
      }
      return null;
    }
    case "obj": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return `${path} must be an object`;
      for (const k of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(schema.fields, k)) return `${path}.${k} is not an allowed field`;
        const e = validate(value[k], schema.fields[k], `${path}.${k}`);
        if (e) return e;
      }
      for (const k of schema.required) if (!(k in value)) return `${path}.${k} is required`;
      return null;
    }
    default:
      return `${path} has an unknown schema`;
  }
}

export const quoteNumber = (n) => `Q-${String(n).padStart(4, "0")}`;
export const QUOTE_NUMBER_RE = /^Q-\d{4,}$/;
export const TEMPLATE_ID_RE = /^T-[a-f0-9]{16}$/;
export const SUBDIVISION_ID_RE = /^S-[a-f0-9]{16}$/;
