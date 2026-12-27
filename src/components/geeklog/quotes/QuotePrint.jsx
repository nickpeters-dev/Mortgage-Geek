// The printed quote ("Mortgage Financing Option"), rendered through the
// browser's print dialog. It is portaled to <body> and hidden on screen; in
// print, everything else on the page is hidden and this shows on a light
// background, US Letter, with selectable text.
//
// Layout is our own. It deliberately does not follow the Loan Estimate or
// Closing Disclosure layout, headings or table structure. Fee line numbers
// (800 to 1300 series) follow the owner's loan worksheet, so a fee can be
// found by number when going over the quote with a customer.
//
// Data: the saved record's stored inputs and results (a reprint never
// recalculates), plus the customer name and street, which exist only in the
// screen's memory and are never saved.
//
// The two disclosures are hard-coded constants below. No prop, template or
// config can change, hide or remove them. The second line also repeats at the
// bottom of every printed page through the frame table's <tfoot>, which Chrome
// repeats on each page a table spans.

import { createPortal } from "react-dom";
import { P, F } from "../../../theme";
import { EHLLogo } from "../../EHLLogo";
import { COMPANY } from "./companyConfig";
import { FEE_SECTIONS, PREPAID_LINES, normalizeSection, upfrontLabel, upfrontLine, monthlyMiLabel } from "./quoteConfig";
import { DEFAULT_COUNTY } from "./quoteDefaults";
import { money, pct, longDate, termLabel } from "./quoteFormat";

const DISCLOSURE_1 = "YOUR ACTUAL RATE, PAYMENT, AND COSTS COULD BE HIGHER. GET AN OFFICIAL LOAN ESTIMATE BEFORE CHOOSING A LOAN.";
const DISCLOSURE_2 = "This is not a Loan Estimate. All figures are estimates, and closing costs could vary.";

const LINE_LABELS = {
  A: "Sales price", B: "Improvements and repairs", C: "Land", D: "Refinance payoff", E: "Debts paid off",
  F: "Closing costs, prepaids and escrow, upfront fee (see page 2)", G: "Discount points (line 802)", H: "Total due",
  I: "Total loan amount", J: "Other new loans", K: "Total loans", L: "Seller credit", M: "Other credits", N: "Total credits",
};

const PRINT_CSS = `
@media screen { .mgq-print-root { display: none !important; } }
@media print {
  @page { size: letter; margin: 0.4in 0.5in; }
  html, body { background: ${P.white} !important; margin: 0 !important; }
  body > *:not(.mgq-print-root) { display: none !important; }
  .mgq-print-root { display: block !important; color: ${P.text}; font-family: ${F.body}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .mgq-keep { break-inside: avoid; }
  .mgq-page2 { break-before: page; }
  .mgq-print-root table { border-collapse: collapse; }
  .mgq-print-root tr { break-inside: avoid; }
}
`;

const cell = { padding: "2.5pt 0", fontSize: "9.5pt", verticalAlign: "top" };
const num = { ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const h2 = { fontSize: "11pt", fontWeight: 800, margin: "0 0 4pt", color: P.navy, borderBottom: `1.5pt solid ${P.gold}`, paddingBottom: "2pt" };

function MoneyTable({ rows, totalLabel, total, totalNote, numbered = false }) {
  return (
    <table className="mgq-keep" style={{ width: "100%" }}>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key || r.label}>
            <td style={{ ...cell, paddingRight: "8pt" }}>
              {r.letter && <span style={{ display: "inline-block", width: "13pt", fontWeight: 700, color: P.textLight }}>{r.letter}</span>}
              {numbered && <span style={{ display: "inline-block", width: "26pt", fontWeight: 700, color: P.textLight, fontVariantNumeric: "tabular-nums" }}>{r.line || ""}</span>}
              {r.label}
              {r.note && <span style={{ color: P.textLight, fontSize: "8.5pt" }}> {r.note}</span>}
            </td>
            <td style={{ ...num, fontWeight: r.strong ? 800 : 400 }}>{r.text ?? money(r.value)}</td>
          </tr>
        ))}
        {totalLabel && (
          <tr>
            <td style={{ ...cell, fontWeight: 800, borderTop: `1pt solid ${P.navy}`, paddingTop: "3pt" }}>
              {totalLabel}{totalNote && <span style={{ fontWeight: 400, color: P.textLight, fontSize: "8.5pt" }}> {totalNote}</span>}
            </td>
            <td style={{ ...num, fontWeight: 800, borderTop: `1pt solid ${P.navy}`, paddingTop: "3pt" }}>{money(total)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function QuotePrint({ record, customer }) {
  if (typeof document === "undefined" || !record) return null;
  const opt = record.options[0];
  const { inputs: inp, results: r } = opt;
  const loc = record.location || {};
  const program = inp.program;
  const up = upfrontLabel(program);
  const mi = monthlyMiLabel(program);
  const cashLabel = r.cashToClose < 0 ? "Cash to borrower" : "Cash to close";
  const cityLine = [loc.city, [loc.state, loc.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  const paymentRows = [
    { label: "Principal and interest", value: r.pi },
    mi && r.monthlyMi > 0 && { label: mi, value: r.monthlyMi, note: r.miByYear && r.miByYear[1] && r.miByYear[1] !== r.monthlyMi ? "(first year; recalculated each year)" : null },
    r.insuranceMonthly > 0 && { label: "Homeowners insurance", value: r.insuranceMonthly },
    r.taxMonthly > 0 && { label: "Property taxes", value: r.taxMonthly },
    r.hoaMonthly > 0 && { label: "HOA dues", value: r.hoaMonthly },
  ].filter(Boolean);

  const summaryRows = "ABCDEFGHIJKLMN".split("")
    .filter((k) => r.lines[k] !== 0)
    .map((k) => ({ key: k, letter: k, label: LINE_LABELS[k], value: r.lines[k], strong: ["H", "K", "N"].includes(k),
      note: k === "I" && r.upfrontMiFinanced > 0 ? `(base loan ${money(r.baseLoan)} plus ${money(r.upfrontMiFinanced)} of financed ${up || "fee"})` : null }));

  // Fees in worksheet order. Quotes saved before line numbers have none.
  const byLine = (a, b) => (Number(a.line) || 9999) - (Number(b.line) || 9999);
  const fees = (inp.fees || []).filter((f) => f.amount > 0).map((f) => ({ ...f, section: normalizeSection(f.section) })).sort(byLine);
  const L = PREPAID_LINES;
  const prepaidRows = [
    { line: L.perDiem, label: `Prepaid interest (${r.interestDays} days at ${money(r.perDiem)} per day)`, value: r.prepaidInterest },
    { line: L.insurancePrepaid, label: `Homeowners insurance premium (${inp.insurancePrepaidMonths} months)`, value: r.insurancePrepaid },
    { line: L.taxPrepaid, label: `Property taxes prepaid (${inp.taxPrepaidMonths} months)`, value: r.taxPrepaid },
    { line: L.insuranceReserve, label: `Homeowners insurance reserve (${inp.insuranceReserveMonths} months)`, value: r.insuranceReserve },
    { line: L.taxReserve, label: `Property tax reserve (${inp.taxReserveMonths} months)`, value: r.taxReserve },
    { line: L.aggregateAdjustment, label: "Escrow aggregate adjustment", value: r.aggregateAdjustment },
  ].filter((x) => x.value !== 0);
  const countyLine = !loc.county || loc.county === DEFAULT_COUNTY ? null
    : /County|\//.test(loc.county) ? loc.county : `${loc.county} County`;

  const page1 = (
    <div>
      <div className="mgq-keep" style={{ border: `1.5pt solid ${P.navy}`, padding: "6pt 9pt", marginBottom: "10pt" }}>
        <div style={{ fontSize: "12.5pt", fontWeight: 800, lineHeight: 1.3, color: P.text }}>{DISCLOSURE_1}</div>
        <div style={{ fontSize: "10.5pt", fontWeight: 600, marginTop: "3pt", color: P.text }}>{DISCLOSURE_2}</div>
      </div>

      <div className="mgq-keep" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12pt", marginBottom: "10pt" }}>
        <div>
          <img src={COMPANY.logo.src} alt={COMPANY.logo.alt} width={COMPANY.logo.width} height={COMPANY.logo.height} style={{ display: "block" }} />
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "17pt", fontWeight: 800, color: P.navy }}>Mortgage Financing Option</div>
          <div style={{ fontSize: "9.5pt", marginTop: "2pt" }}>Quote <strong>{record.number}</strong></div>
          <div style={{ fontSize: "9.5pt" }}>Quote date {longDate(record.quoteDate)}</div>
          {record.goodThrough && <div style={{ fontSize: "9.5pt" }}>Good through {longDate(record.goodThrough)}</div>}
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14pt", marginBottom: "10pt", fontSize: "9.5pt", lineHeight: 1.4 }}>
        <div>
          <div style={h2}>Prepared for</div>
          <div style={{ fontWeight: 700 }}>{customer?.name || " "}</div>
          <div style={{ fontWeight: 700, marginTop: "4pt" }}>Property</div>
          {customer?.street && <div>{customer.street}</div>}
          {cityLine && <div>{cityLine}</div>}
          {countyLine && <div>{countyLine}</div>}
        </div>
        <div>
          <div style={h2}>Your loan officer</div>
          <div style={{ fontWeight: 700 }}>{COMPANY.officerName}, {COMPANY.officerTitle}</div>
          <div>NMLS #{COMPANY.officerNmls}</div>
          <div>{COMPANY.phone}</div>
          <div>{COMPANY.email}</div>
          <div>{COMPANY.tradeName} ({COMPANY.legalName}), NMLS #{COMPANY.companyNmls}</div>
        </div>
      </div>

      <div className="mgq-keep" style={{ marginBottom: "10pt" }}>
        <div style={h2}>Loan</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6pt 12pt", fontSize: "9.5pt" }}>
          {[
            ["Program", `${program}, ${termLabel(inp.termYears)}`],
            ["Interest rate", pct(inp.ratePct)],
            ["APR", pct(r.apr)],
            ["Sales price", money(inp.salesPrice)],
            ["Down payment", `${money(r.downPayment)} (${inp.downPaymentPct}%)`],
            ["Base loan amount", money(r.baseLoan)],
            ["Total loan amount", money(r.totalLoan)],
            ...(inp.pointsPct ? [["Discount points", `${inp.pointsPct}% (${money(r.lines.G)})`]] : []),
          ].map(([k, v]) => (
            <div key={k}>
              <div style={{ color: P.textLight, fontSize: "8.5pt" }}>{k}</div>
              <div style={{ fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12pt", marginBottom: "12pt" }}>
        {[["Total monthly payment", r.monthlyPayment], [cashLabel, Math.abs(r.cashToClose)]].map(([k, v]) => (
          <div key={k} style={{ border: `1.5pt solid ${P.gold}`, borderRadius: "4pt", padding: "7pt 10pt" }}>
            <div style={{ fontSize: "10pt", fontWeight: 700, color: P.navy }}>{k}</div>
            <div style={{ fontSize: "22pt", fontWeight: 800, color: P.text, fontVariantNumeric: "tabular-nums" }}>{money(v)}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: "16pt", alignItems: "start" }}>
        <div className="mgq-keep">
          <div style={h2}>Monthly payment</div>
          <MoneyTable rows={paymentRows} totalLabel="Total monthly payment" total={r.monthlyPayment} />
        </div>
        <div className="mgq-keep">
          <div style={h2}>Transaction summary</div>
          <MoneyTable rows={summaryRows} totalLabel={cashLabel} total={Math.abs(r.cashToClose)} totalNote="(H minus K minus N)" />
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "flex", gap: "8pt", alignItems: "flex-start", fontSize: "8pt", color: P.textLight, lineHeight: 1.4, marginTop: "14pt" }}>
        <EHLLogo size={18} color={P.navy} />
        <div>{COMPANY.licensingText}</div>
      </div>
    </div>
  );

  const page2 = (
    <div className="mgq-page2">
      <div style={{ fontSize: "14pt", fontWeight: 800, color: P.navy, marginBottom: "2pt" }}>Itemized costs</div>
      <div style={{ fontSize: "9pt", color: P.textLight, marginBottom: "8pt" }}>Quote {record.number}. These three subtotals make up line F on page 1.</div>

      <div className="mgq-keep" style={{ marginBottom: "10pt" }}>
        <div style={h2}>1. Closing costs</div>
        {FEE_SECTIONS.map((s) => {
          const rows = fees.filter((f) => f.section === s.id);
          if (!rows.length) return null;
          return (
            <div key={s.id} className="mgq-keep" style={{ marginBottom: "4pt" }}>
              <div style={{ fontSize: "9pt", fontWeight: 700, color: P.textLight, marginTop: "3pt" }}>{s.label}</div>
              <MoneyTable numbered rows={rows.map((f, i) => ({ key: f.id || `${s.id}${i}`, line: f.line, label: f.name, value: f.amount, note: f.sellerPaid ? "(seller-paid)" : null }))} />
            </div>
          );
        })}
        <MoneyTable rows={[]} totalLabel="Closing costs subtotal" total={r.closingCostsSubtotal} />
      </div>

      <div className="mgq-keep" style={{ marginBottom: "10pt" }}>
        <div style={h2}>2. Prepaids and escrow</div>
        <div style={{ fontSize: "9pt", fontWeight: 700, color: P.textLight, marginTop: "3pt" }}>900. Items paid in advance; 1000. Escrow reserves</div>
        <MoneyTable numbered rows={prepaidRows} totalLabel="Prepaids and escrow subtotal" total={r.prepaidsSubtotal} />
      </div>

      {r.upfrontMi > 0 && (
        <div className="mgq-keep" style={{ marginBottom: "10pt" }}>
          <div style={h2}>3. {up}</div>
          <MoneyTable
            numbered
            rows={[
              { line: upfrontLine(program), label: `${up} (${r.upfrontPct}% of the base loan)`, value: r.upfrontMi },
              ...(r.upfrontMiFinanced > 0 ? [{ label: "Financed into the loan amount", value: r.upfrontMiFinanced, note: "(included in line I)" }] : []),
              ...(r.upfrontMiFinanced > 0 && r.upfrontMiCash > 0 ? [{ label: "Paid at closing", value: r.upfrontMiCash }] : []),
            ]}
            totalLabel={`${up} subtotal`} total={r.upfrontMi} />
        </div>
      )}

      <div className="mgq-keep" style={{ border: `1.5pt solid ${P.navy}`, padding: "6pt 9pt", marginBottom: "12pt" }}>
        <MoneyTable
          rows={[
            { label: "1. Closing costs subtotal", value: r.closingCostsSubtotal },
            { label: "2. Prepaids and escrow subtotal", value: r.prepaidsSubtotal },
            ...(r.upfrontMi > 0 ? [{ label: `3. ${up} subtotal`, value: r.upfrontMi }] : []),
          ]}
          totalLabel="Line F on page 1" total={r.lines.F} />
      </div>

    </div>
  );

  return createPortal(
    <div className="mgq-print-root">
      <style>{PRINT_CSS}</style>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td style={{ padding: 0 }}>{page1}{page2}</td></tr>
        </tbody>
        <tfoot>
          <tr>
            <td style={{ padding: "8pt 0 0" }}>
              <div style={{ borderTop: `0.75pt solid ${P.warmGrayLight}`, paddingTop: "4pt", fontSize: "9pt", fontWeight: 600, color: P.text, display: "flex", justifyContent: "space-between" }}>
                <span>{DISCLOSURE_2}</span>
                <span style={{ color: P.textLight }}>Quote {record.number}</span>
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>,
    document.body,
  );
}
