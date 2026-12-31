// Display formatting for the Quotes tab and printout. Pure.

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const USD0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// Cents to "$1,234.56"; negatives as "-$1,234.56".
export const money = (cents) => USD.format((Number(cents) || 0) / 100);
export const moneyWhole = (cents) => USD0.format((Number(cents) || 0) / 100);
export const pct = (n, digits = 3) => (Number.isFinite(n) ? `${n.toFixed(digits)}%` : "");

// Cents to the string an input shows ("1,234.56", commas so the digits are
// easy to count), and back. Typing commas or a $ is fine.
const INPUT = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const centsToInput = (cents) => (cents ? INPUT.format((Number(cents) || 0) / 100) : "");
export function inputToCents(text) {
  const clean = String(text || "").replace(/[$,\s]/g, "");
  if (clean === "" || clean === "-") return 0;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "2026-12-27" -> "December 27, 2026", with no time zone shift.
export function longDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
export function shortDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${y}`;
}
export const termLabel = (years) => `${years}-year fixed`;
