// The printed quote ("Mortgage Financing Option"), rendered through the
// browser's print dialog. It is portaled to <body> and hidden on screen; in
// print, everything else on the page is hidden and this shows on a light
// background, with selectable text.
//
// One page. Legal paper by default, Letter on request (the paper prop). The
// layout is measured on screen at print width before printing, in one hidden
// copy per density, and printLayout.pickFit chooses the roomiest density that
// fits on one page (else the tightest, over more pages). See printLayout.js.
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

import { useState, useLayoutEffect, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { P, F } from "../../../theme";
import { EHLLogo } from "../../EHLLogo";
import { COMPANY } from "./companyConfig";
import { FEE_SECTIONS, PREPAID_LINES, normalizeSection, upfrontLabel, upfrontLine, monthlyMiLabel } from "./quoteConfig";
import { DEFAULT_COUNTY } from "./quoteDefaults";
import { money, pct, longDate, termLabel } from "./quoteFormat";
import { PAPERS, DEFAULT_PAPER, PAGE_MARGIN_IN, CONTENT_WIDTH_PX, DENSITIES, pickFit, splitColumns, blockWeight } from "./printLayout";

const DISCLOSURE_1 = "YOUR ACTUAL RATE, PAYMENT, AND COSTS COULD BE HIGHER. GET AN OFFICIAL LOAN ESTIMATE BEFORE CHOOSING A LOAN.";
const DISCLOSURE_2 = "This is not a Loan Estimate. All figures are estimates, and closing costs could vary.";

const LINE_LABELS = {
  A: "Sales price", B: "Improvements and repairs", C: "Land", D: "Refinance payoff", E: "Debts paid off",
  F: "Closing costs, prepaids and escrow (itemized below)", G: "Discount points (line 802)", H: "Total due",
  I: "Total loan amount", J: "Other new loans", K: "Total loans", L: "Seller credit", M: "Other credits", N: "Total credits",
};

// Type and spacing per density. Body text never goes below 8.5pt; the
// disclosures are outside these and never change size.
const DENSITY = {
  normal: { body: "9.5pt", pad: "2pt", fee: "9pt", feePad: "1.4pt", note: "8.5pt", gap: "9pt", big: "20pt" },
  compact: { body: "9pt", pad: "1.4pt", fee: "8.5pt", feePad: "0.8pt", note: "8pt", gap: "6pt", big: "19pt" },
  tight: { body: "8.5pt", pad: "0.8pt", fee: "8.5pt", feePad: "0.4pt", note: "8pt", gap: "4.5pt", big: "16pt" },
};

function printCss(paperId) {
  const paper = PAPERS[paperId] || PAPERS[DEFAULT_PAPER];
  return `
@media screen { .mgq-print-root { display: none !important; } }
@media print {
  @page { size: ${paper.id}; margin: ${PAGE_MARGIN_IN.vertical}in ${PAGE_MARGIN_IN.horizontal}in; }
  html, body { background: ${P.white} !important; margin: 0 !important; }
  body > *:not(.mgq-print-root) { display: none !important; }
  .mgq-print-root { display: block !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
.mgq-sheet { color: ${P.text}; font-family: ${F.body}; }
.mgq-sheet table { border-collapse: collapse; }
.mgq-sheet .mgq-keep, .mgq-sheet tr { break-inside: avoid; }
`;
}

function h2() {
  return { fontSize: "10pt", fontWeight: 800, margin: "0 0 3pt", color: P.navy, borderBottom: `1.5pt solid ${P.gold}`, paddingBottom: "1.5pt" };
}

function MoneyTable({ rows, totalLabel, total, totalNote, numbered = false, d, fee = false }) {
  const size = fee ? d.fee : d.body;
  const pad = fee ? d.feePad : d.pad;
  const cell = { padding: `${pad} 0`, fontSize: size, verticalAlign: "top", lineHeight: 1.25 };
  const num = { ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  return (
    <table className="mgq-keep" style={{ width: "100%" }}>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key || r.label}>
            {numbered && <td style={{ ...cell, width: "21pt", minWidth: "21pt", paddingRight: "6pt", whiteSpace: "nowrap", fontWeight: 700, color: P.textLight, fontVariantNumeric: "tabular-nums" }}>{r.line || ""}</td>}
            <td style={{ ...cell, paddingRight: "6pt" }}>
              {r.letter && <span style={{ display: "inline-block", width: "12pt", fontWeight: 700, color: P.textLight }}>{r.letter}</span>}
              {r.label}
              {r.note && <span style={{ color: P.textLight, fontSize: d.note }}> {r.note}</span>}
            </td>
            <td style={{ ...num, fontWeight: r.strong ? 800 : 400 }}>{r.text ?? money(r.value)}</td>
          </tr>
        ))}
        {totalLabel && (
          <tr>
            <td colSpan={numbered ? 2 : 1} style={{ ...cell, fontWeight: 800, borderTop: `1pt solid ${P.navy}`, paddingTop: "2.5pt" }}>
              {totalLabel}{totalNote && <span style={{ fontWeight: 400, color: P.textLight, fontSize: d.note }}> {totalNote}</span>}
            </td>
            <td style={{ ...num, fontWeight: 800, borderTop: `1pt solid ${P.navy}`, paddingTop: "2.5pt" }}>{money(total)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

// The whole printed document (frame table with the repeating footer). Used for
// the printout and for the two hidden measuring copies.
function Sheet({ record, customer, density }) {
  const d = DENSITY[density] || DENSITY.normal;
  const opt = record.options[0];
  const { inputs: inp, results: r } = opt;
  const loc = record.location || {};
  const program = inp.program;
  const up = upfrontLabel(program);
  const mi = monthlyMiLabel(program);
  const cashLabel = r.cashToClose < 0 ? "Cash to borrower" : "Cash to close";
  const cityLine = [loc.city, [loc.state, loc.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const countyLine = !loc.county || loc.county === DEFAULT_COUNTY ? null
    : /County|\//.test(loc.county) ? loc.county : `${loc.county} County`;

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

  // Itemized blocks, in worksheet order, split into two balanced columns.
  const feeSections = FEE_SECTIONS.map((s) => ({ s, rows: fees.filter((f) => f.section === s.id) })).filter((x) => x.rows.length);
  const blocks = [];
  feeSections.forEach(({ s, rows }, i) => {
    const last = i === feeSections.length - 1;
    blocks.push({
      key: s.id, weight: blockWeight({ rows: rows.length, total: last }),
      node: (
        <div>
          <div style={{ fontSize: d.fee, fontWeight: 800, color: P.navy, marginBottom: "1pt" }}>{s.label}</div>
          <MoneyTable d={d} fee numbered
            rows={rows.map((f, j) => ({ key: f.id || `${s.id}${j}`, line: f.line, label: f.name, value: f.amount, note: f.sellerPaid ? "(seller-paid)" : null }))}
            totalLabel={last ? "Closing costs subtotal" : null} total={r.closingCostsSubtotal} />
        </div>
      ),
    });
  });
  if (prepaidRows.length) {
    blocks.push({
      key: "prepaids", weight: blockWeight({ rows: prepaidRows.length, total: true }),
      node: (
        <div>
          <div style={{ fontSize: d.fee, fontWeight: 800, color: P.navy, marginBottom: "1pt" }}>900. Items paid in advance; 1000. Escrow reserves</div>
          <MoneyTable d={d} fee numbered rows={prepaidRows} totalLabel="Prepaids and escrow subtotal" total={r.prepaidsSubtotal} />
        </div>
      ),
    });
  }
  if (r.upfrontMi > 0) {
    const upRows = [
      { line: upfrontLine(program), label: `${up} (${r.upfrontPct}% of the base loan)`, value: r.upfrontMi },
      ...(r.upfrontMiFinanced > 0 ? [{ label: "Financed into the loan amount", value: r.upfrontMiFinanced, note: "(in line I)" }] : []),
      ...(r.upfrontMiFinanced > 0 && r.upfrontMiCash > 0 ? [{ label: "Paid at closing", value: r.upfrontMiCash }] : []),
    ];
    blocks.push({
      key: "upfront", weight: blockWeight({ rows: upRows.length, total: true }),
      node: (
        <div>
          <div style={{ fontSize: d.fee, fontWeight: 800, color: P.navy, marginBottom: "1pt" }}>{up}</div>
          <MoneyTable d={d} fee numbered rows={upRows} totalLabel={`${up} subtotal`} total={r.upfrontMi} />
        </div>
      ),
    });
  }
  const recapRows = [
    { label: "Closing costs subtotal", value: r.closingCostsSubtotal },
    { label: "Prepaids and escrow subtotal", value: r.prepaidsSubtotal },
    ...(r.upfrontMi > 0 ? [{ label: `${up} subtotal`, value: r.upfrontMi }] : []),
  ];
  blocks.push({
    key: "recap", weight: blockWeight({ rows: recapRows.length, heading: false, total: true, boxed: true }),
    node: (
      <div style={{ border: `1.5pt solid ${P.navy}`, padding: "3pt 7pt" }}>
        <MoneyTable d={d} fee rows={recapRows} totalLabel="Line F" total={r.lines.F} />
      </div>
    ),
  });
  const k = splitColumns(blocks.map((b) => b.weight));
  const column = (list) => (
    <div style={{ display: "flex", flexDirection: "column", gap: d.gap, minWidth: 0 }}>
      {list.map((b) => <div key={b.key} className="mgq-keep">{b.node}</div>)}
    </div>
  );

  const loanItems = [
    ["Program", `${program}, ${termLabel(inp.termYears)}`],
    ["Interest rate", pct(inp.ratePct)],
    ["APR", pct(r.apr)],
    ["Down payment", `${money(r.downPayment)} (${inp.downPaymentPct}%)`],
    ["Base loan amount", money(r.baseLoan)],
    ...(inp.pointsPct ? [["Discount points", `${inp.pointsPct}% (${money(r.lines.G)})`]] : []),
  ];

  const bigBox = { border: `1.5pt solid ${P.gold}`, borderRadius: "4pt", padding: "6pt 9pt" };
  const bigLabel = { fontSize: "10pt", fontWeight: 700, color: P.navy };
  const bigNum = { fontSize: d.big, fontWeight: 800, color: P.text, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, marginBottom: "4pt" };
  const partyLabel = { fontSize: "8pt", fontWeight: 800, color: P.textLight, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: "2pt" };

  const content = (
    <div>
      <div className="mgq-keep" style={{ border: `1.5pt solid ${P.navy}`, padding: "6pt 9pt", marginBottom: d.gap }}>
        <div style={{ fontSize: "12.5pt", fontWeight: 800, lineHeight: 1.3, color: P.text }}>{DISCLOSURE_1}</div>
        <div style={{ fontSize: "10.5pt", fontWeight: 600, marginTop: "3pt", color: P.text }}>{DISCLOSURE_2}</div>
      </div>

      <div className="mgq-keep" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "12pt", marginBottom: d.gap }}>
        <img src={COMPANY.logo.src} alt={COMPANY.logo.alt} width={COMPANY.logo.width} height={COMPANY.logo.height} style={{ display: "block" }} />
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "16pt", fontWeight: 800, color: P.navy, lineHeight: 1.2 }}>Mortgage Financing Option</div>
          <div style={{ fontSize: "9pt", marginTop: "1pt" }}>
            Quote <strong>{record.number}</strong>
            <span style={{ color: P.textLight }}> · </span>Quote date {longDate(record.quoteDate)}
            {record.goodThrough && <><span style={{ color: P.textLight }}> · </span>Good through {longDate(record.goodThrough)}</>}
          </div>
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "0.8fr 1fr 1.4fr", gap: "12pt", marginBottom: d.gap, fontSize: "9pt", lineHeight: 1.35, borderTop: `1.5pt solid ${P.gold}`, paddingTop: "5pt" }}>
        <div>
          <div style={partyLabel}>Prepared for</div>
          <div style={{ fontWeight: 700 }}>{customer?.name || " "}</div>
        </div>
        <div>
          <div style={partyLabel}>Property</div>
          {customer?.street && <div>{customer.street}</div>}
          {cityLine && <div>{cityLine}</div>}
          {countyLine && <div>{countyLine}</div>}
        </div>
        <div>
          <div style={partyLabel}>Your loan officer</div>
          <div style={{ fontWeight: 700 }}>{COMPANY.officerName}, {COMPANY.officerTitle}</div>
          <div>NMLS #{COMPANY.officerNmls} · {COMPANY.phone}</div>
          <div>{COMPANY.email}</div>
          <div>{COMPANY.tradeName} ({COMPANY.legalName}), NMLS #{COMPANY.companyNmls}</div>
        </div>
      </div>

      <div className="mgq-keep" style={{ marginBottom: d.gap }}>
        <div style={h2()}>Loan</div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "8pt", fontSize: "9.5pt" }}>
          {loanItems.map(([key, v]) => (
            <div key={key}>
              <div style={{ color: P.textLight, fontSize: "8pt" }}>{key}</div>
              <div style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: "12pt", alignItems: "start", marginBottom: d.gap }}>
        <div style={bigBox}>
          <div style={bigLabel}>Total monthly payment</div>
          <div style={bigNum}>{money(r.monthlyPayment)}</div>
          <MoneyTable d={d} rows={paymentRows} />
        </div>
        <div style={bigBox}>
          <div style={bigLabel}>{cashLabel}</div>
          <div style={bigNum}>{money(Math.abs(r.cashToClose))}</div>
          <MoneyTable d={d} rows={summaryRows} totalLabel={cashLabel} total={Math.abs(r.cashToClose)} totalNote="(H minus K minus N)" />
        </div>
      </div>

      <div style={h2()}>Itemized costs (line F)</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14pt", alignItems: "start", marginTop: "4pt" }}>
        {column(blocks.slice(0, k))}
        {column(blocks.slice(k))}
      </div>

      <div className="mgq-keep" style={{ display: "flex", gap: "8pt", alignItems: "flex-start", fontSize: "7.5pt", color: P.textLight, lineHeight: 1.35, marginTop: d.gap }}>
        <EHLLogo size={16} color={P.navy} />
        <div>{COMPANY.licensingText}</div>
      </div>
    </div>
  );

  return (
    <table className="mgq-sheet" data-density={density} style={{ width: "100%" }}>
      <tbody>
        <tr><td style={{ padding: 0 }}>{content}</td></tr>
      </tbody>
      <tfoot>
        <tr>
          <td style={{ padding: "6pt 0 0" }}>
            <div style={{ borderTop: `0.75pt solid ${P.warmGrayLight}`, paddingTop: "3pt", fontSize: "9pt", fontWeight: 600, color: P.text, display: "flex", justifyContent: "space-between" }}>
              <span>{DISCLOSURE_2}</span>
              <span style={{ color: P.textLight }}>Quote {record.number}</span>
            </div>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

// Offscreen, invisible copies at print width, used only to measure height.
// Hidden from assistive technology; hidden in print by the print CSS.
const MEASURE_STYLE = { position: "fixed", left: -20000, top: 0, width: CONTENT_WIDTH_PX, visibility: "hidden", pointerEvents: "none" };

// onFit({ legal: {density, pages}, letter: {density, pages} }) reports how the
// quote fits on each paper, for the Print buttons.
export function QuotePrint({ record, customer, paper = DEFAULT_PAPER, onFit }) {
  const refs = useRef({});
  const [heights, setHeights] = useState(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!DENSITIES.every((d) => refs.current[d])) return;
      const next = Object.fromEntries(DENSITIES.map((d) => [d, refs.current[d].offsetHeight]));
      setHeights((h) => (h && DENSITIES.every((d) => h[d] === next[d]) ? h : next));
    };
    measure();
    let live = true;
    if (typeof document !== "undefined" && document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (live) measure(); });
    return () => { live = false; };
  }, [record, customer]);

  const legal = pickFit(heights, "legal");
  const letter = pickFit(heights, "letter");
  useEffect(() => {
    if (onFit && heights) onFit({ legal, letter });
  }, [heights]); // eslint-disable-line react-hooks/exhaustive-deps

  if (typeof document === "undefined" || !record) return null;
  const fit = paper === "letter" ? letter : legal;
  return (
    <>
      <div aria-hidden="true" style={MEASURE_STYLE}>
        <style>{printCss(paper)}</style>
        {DENSITIES.map((d) => (
          <div key={d} ref={(el) => { refs.current[d] = el; }}><Sheet record={record} customer={customer} density={d} /></div>
        ))}
      </div>
      {createPortal(
        <div className="mgq-print-root" data-paper={paper} data-density={fit.density}>
          <style>{printCss(paper)}</style>
          <Sheet record={record} customer={customer} density={fit.density} />
        </div>,
        document.body,
      )}
    </>
  );
}
