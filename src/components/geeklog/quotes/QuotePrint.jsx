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
import { downPaymentOf } from "./quoteMath";
import { PAPERS, DEFAULT_PAPER, PAGE_MARGIN_IN, CONTENT_WIDTH_PX, DENSITIES, pickFit, splitBlocksByRow } from "./printLayout";

const pct3 = (v) => `${(Number(v) || 0).toFixed(3)}%`;

const DISCLOSURE_1 = "YOUR ACTUAL RATE, PAYMENT, AND COSTS COULD BE HIGHER. GET AN OFFICIAL LOAN ESTIMATE BEFORE CHOOSING A LOAN.";
const DISCLOSURE_2 = "This is not a Loan Estimate. All figures are estimates, and closing costs could vary.";

// The disclosure box at the top: the same at every density. The owner's spec
// requires the first disclosure at 12pt or more, so the box was made about 25%
// shorter (2026-12-29) with tighter leading and padding and a smaller second
// line, and the first stays at exactly 12pt.
const DISCLOSURE_BOX = { first: "12pt", leading: 1.15, second: "9.5pt", gap: "1.5pt", pad: "3pt 7pt" };

// Lines A to N, every letter always printed, in the order of the owner's
// worksheet: what is due, the loans, the credits, then the calculation.
const LINE_LABELS = {
  A: "Sales Contract Price", B: "Improvements, Renovations and Repairs", C: "Land (If Acquired Separately)",
  D: "Refinance: Mortgage Balances Paid Off", E: "Credit Cards and Other Debts Paid Off",
  F: "Borrower Closing Costs (Itemized Below)", G: "Discount Points (Line 802)",
  H: "Total Due from Borrower (A through G)", I: "Loan Amount", J: "Other New Mortgage Loans on the Property",
  K: "Total Mortgage Loans (I and J)", L: "Seller Credits", M: "Other Credits", N: "Total Credits (L and M)",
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
  const cell = { paddingTop: pad, paddingBottom: pad, paddingLeft: 0, paddingRight: 0, fontSize: size, verticalAlign: "top", lineHeight: 1.25 };
  const num = { ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  return (
    <table className="mgq-keep" style={{ width: "100%", ...(numbered ? { tableLayout: "fixed" } : {}) }}>
      {numbered && <colgroup><col style={{ width: "27pt" }} /><col /><col style={{ width: "58pt" }} /></colgroup>}
      <tbody>
        {rows.map((r) => (r.heading ? (
          <tr key={r.key || r.heading}>
            <td colSpan={numbered ? 3 : 2} style={{ ...cell, paddingTop: "3pt", fontSize: d.note, fontWeight: 800, color: P.navy, letterSpacing: "0.04em", textTransform: "uppercase" }}>{r.heading}</td>
          </tr>
        ) : (
          <tr key={r.key || r.label}>
            {numbered && <td style={{ ...cell, whiteSpace: "nowrap", fontWeight: 700, color: P.textLight, fontVariantNumeric: "tabular-nums" }}>{r.line || ""}</td>}
            <td style={{ ...cell, paddingRight: "6pt", ...(r.sub ? { paddingLeft: r.letterless ? 0 : "12pt", fontSize: d.note, color: P.textLight } : {}), ...(r.strong ? { fontWeight: 800 } : {}) }}>
              {r.letter && <span style={{ display: "inline-block", width: "12pt", fontWeight: 700, color: P.textLight }}>{r.letter}</span>}
              {r.tag && <span style={{ fontWeight: 800, color: P.gold, marginRight: "4pt" }}>({r.tag})</span>}
              {r.label}
              {r.note && <span style={{ color: P.textLight, fontSize: d.note }}> {r.note}</span>}
            </td>
            <td style={{ ...num, fontWeight: r.strong ? 800 : 400, ...(r.sub ? { fontSize: d.note, color: P.textLight } : {}), ...(r.rule ? { borderTop: `1pt solid ${P.navy}` } : {}) }}>{r.text ?? money(r.value)}</td>
          </tr>
        )))}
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
  const cashLabel = r.cashToClose < 0 ? "Cash to Borrower" : "Cash to Close";
  const cityLine = [loc.city, [loc.state, loc.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const countyLine = !loc.county || loc.county === DEFAULT_COUNTY ? null
    : /County|\//.test(loc.county) ? loc.county : `${loc.county} County`;

  // Payment parts in the worksheet's order: P&I, insurance, taxes, mortgage
  // insurance, HOA (owner, 2026-12-29).
  const paymentRows = [
    { label: "Principal and Interest", value: r.pi },
    r.insuranceMonthly > 0 && { label: "Homeowners Insurance", value: r.insuranceMonthly },
    r.taxMonthly > 0 && { label: "Property Taxes", value: r.taxMonthly },
    mi && r.monthlyMi > 0 && { label: mi, value: r.monthlyMi, note: r.miByYear && r.miByYear[1] && r.miByYear[1] !== r.monthlyMi ? "(first year; recalculated each year)" : null },
    r.hoaMonthly > 0 && { label: "HOA Dues", value: r.hoaMonthly },
  ].filter(Boolean);

  // Lines A to N: every letter prints; an empty line shows no amount. Totals
  // (H, K, N) always show their amount.
  const line = (k) => ({ key: k, letter: k, label: LINE_LABELS[k], value: r.lines[k], strong: ["H", "K", "N"].includes(k), rule: ["H", "K", "N"].includes(k),
    text: r.lines[k] === 0 && !["H", "K", "N"].includes(k) ? "" : undefined });
  const sub = (key, label, value) => ({ key, label, value, sub: true });
  const buydownSeller = r.buydownSellerCredit || 0;
  const sellerFees = (r.sellerPaidFees || 0) - buydownSeller;
  const sellerPoints = r.sellerPaidPoints || 0;
  const sellerOther = r.lines.L - (r.sellerPaidFees || 0) - sellerPoints;
  const credits = inp.customCredits || [];
  const lenderCredit = r.lenderCredit ?? inp.lenderCredit ?? 0;
  const lenderCreditPct = r.lenderCreditPct ?? (r.totalLoan > 0 ? (lenderCredit / r.totalLoan) * 100 : 0);
  const dueRows = [
    { heading: "Due from Borrower" }, ...["A", "B", "C", "D", "E", "F", "G", "H"].map(line),
    { heading: "Total Mortgage Loans" }, line("I"),
    ...(r.upfrontMiFinanced > 0 ? [sub("I1", "Base Loan Amount", r.baseLoan), sub("I2", `Financed ${up}`, r.upfrontMiFinanced)] : []),
    line("J"), line("K"),
  ];
  const creditRows = [
    { heading: "Total Credits" }, line("L"),
    ...(sellerFees > 0 ? [sub("L1", "Seller-Paid Closing Costs", sellerFees)] : []),
    ...(buydownSeller > 0 ? [sub("L2", `Temporary Buydown (${inp.buydown})`, buydownSeller)] : []),
    ...(sellerPoints > 0 ? [sub("L4", "Seller-Paid Discount Points (Line 802e)", sellerPoints)] : []),
    ...(sellerOther > 0 && (sellerFees > 0 || buydownSeller > 0 || sellerPoints > 0) ? [sub("L3", "Seller Credit toward Other Costs", sellerOther)] : []),
    line("M"),
    ...(lenderCredit > 0 ? [sub("M1", "Lender Credit (Line 802b)", lenderCredit)] : []),
    ...(inp.earnestMoney > 0 ? [sub("M2", "Earnest Money", inp.earnestMoney)] : []),
    ...credits.filter((c) => c.amount > 0).map((c, i) => sub(`M3${i}`, c.name, c.amount)),
    line("N"),
    { heading: "Calculation" },
    { key: "c1", label: "Total Due from Borrower (Line H)", value: r.lines.H },
    { key: "c2", label: "Less Total Mortgage Loans (K) and Total Credits (N)", value: r.lines.K + r.lines.N },
    { key: "c3", label: `${r.cashToClose < 0 ? "Cash to the Borrower" : "Cash from the Borrower"} (H Minus K and N)`, value: Math.abs(r.cashToClose), strong: true, rule: true },
  ];
  // Who pays the closing costs (line F), in three parts (owner, 2026-12-29):
  // (a) the borrower pays at closing, (b) the borrower pays through the loan
  // (the financed upfront fee), (c) others pay (seller-paid fees and buydown).
  // Lowercase, so they do not read as lines A, B and C.
  const financedCosts = r.upfrontMiFinanced || 0;
  const othersPaid = r.sellerPaidFees || 0;
  const atClosing = r.lines.F - financedCosts - othersPaid;
  const costRows = [
    { key: "a", tag: "a", label: "Borrower-Paid at Closing", value: atClosing },
    { key: "b", tag: "b", label: "Borrower-Paid, Financed into the Loan", value: financedCosts },
    { key: "c", tag: "c", label: "Paid by Others (Seller)", value: othersPaid },
    { key: "abc", tag: "a+b+c", label: "Total Closing Costs, Line F", value: r.lines.F, strong: true, rule: true },
  ];
  // The cash to close formula, in its own box (owner, 2026-12-31; design B,
  // tuned): Down Payment + Closing Costs (a) [+ Discount Points] - Credits.
  // Closing Costs are only what the borrower pays at closing, (a). Seller-paid
  // fees (c) and seller-paid points are paid by the seller directly, so they
  // are out of both sides: Credits are line N less those items (the seller
  // credit toward other costs, the lender credit, earnest money and other
  // credits). Points the borrower pays (line G) get their own tile. "Other"
  // (improvements, land, payoffs, other new loans, or an override) is the
  // remainder, shown only when it is not zero, so the tiles always add up.
  const ccDown = r.downPayment;
  const ccCosts = atClosing;
  const ccPoints = r.lines.G - sellerPoints;
  const ccCredits = r.lines.N - othersPaid - sellerPoints;
  const ccOther = r.cashToClose - ccDown - ccCosts - ccPoints + ccCredits;
  const buydownRows = r.buydownSchedule && r.buydownSchedule.length ? [
    { heading: `With the ${inp.buydown} Buydown` },
    ...r.buydownSchedule.map((y, i) => ({ key: `y${y.year}`, label: i === r.buydownSchedule.length - 1 ? `Year ${y.year} and After (${pct(y.ratePct)})` : `Year ${y.year} (${pct(y.ratePct)})`, value: y.monthlyPayment, strong: i === 0 })),
  ] : [];

  // Fees in worksheet order. Quotes saved before line numbers have none.
  const byLine = (a, b) => (Number(a.line) || 9999) - (Number(b.line) || 9999);
  const buydownFee = r.buydownCost > 0
    ? [{ id: "buydown", line: r.buydownLine, name: `Temporary Buydown (${inp.buydown})`, section: "1300", amount: r.buydownCost, sellerPaid: (r.buydownSellerCredit || 0) > 0 }]
    : [];
  const fees = [...(inp.fees || []), ...buydownFee].filter((f) => f.amount > 0).map((f) => ({ ...f, section: normalizeSection(f.section) })).sort(byLine);
  const L = PREPAID_LINES;
  const L802 = PREPAID_LINES.points;
  const prepaidRows = [
    { line: L.perDiem, label: `Prepaid Interest (${r.interestDays} Days at ${money(r.perDiem)} per Day)`, value: r.prepaidInterest },
    { line: L.insurancePrepaid, label: `Homeowners Insurance (${inp.insurancePrepaidMonths} Months)`, value: r.insurancePrepaid },
    { line: L.taxPrepaid, label: `Property Taxes Prepaid (${inp.taxPrepaidMonths} Months)`, value: r.taxPrepaid },
    { line: L.insuranceReserve, label: `Homeowners Insurance Reserve (${inp.insuranceReserveMonths} Months)`, value: r.insuranceReserve },
    { line: L.taxReserve, label: `Property Tax Reserve (${inp.taxReserveMonths} Months)`, value: r.taxReserve },
    { line: L.aggregateAdjustment, label: "Escrow Aggregate Adjustment", value: r.aggregateAdjustment },
  ].filter((x) => x.value !== 0);

  // Itemized blocks, in worksheet order, in two balanced columns. A long
  // section continues at the top of the right column (splitBlocksByRow).
  // The 800 section always prints, for line 802 (credit or points), which
  // always shows, boxed, even at zero: it shows a no-point loan as one. Fees
  // numbered 801 print above it and 803 on below it, as on the worksheet.
  const feeRow = (f, j, id) => ({ key: f.id || `${id}${j}`, line: f.line, label: f.name, value: f.amount, note: f.sellerPaid ? "(seller-paid)" : null });
  const feeSections = FEE_SECTIONS.map((s) => ({ s, rows: fees.filter((f) => f.section === s.id) })).filter((x) => x.s.id === "800" || x.rows.length);
  const blocks = [];
  feeSections.forEach(({ s, rows }, i) => {
    const total = i === feeSections.length - 1 ? { totalLabel: "Closing Costs Subtotal", total: r.closingCostsSubtotal } : {};
    if (s.id !== "800") {
      blocks.push({ key: s.id, title: s.label, numbered: true, rows: rows.map((f, j) => feeRow(f, j, s.id)), ...total });
      return;
    }
    const before = rows.filter((f) => (Number(f.line) || 9999) < 802);
    const after = rows.filter((f) => (Number(f.line) || 9999) >= 802);
    if (before.length) blocks.push({ key: "800a", title: s.label, numbered: true, rows: before.map((f, j) => feeRow(f, j, "800a")) });
    blocks.push({
      key: "802", title: before.length ? null : s.label, points: true, numbered: true,
      rows: [
        { key: "802h", line: L802, label: "Your Credit or Points", text: "", strong: true },
        { key: "802b", label: `(b) Origination Credit ${pct3(lenderCreditPct)}`, value: lenderCredit, note: lenderCredit ? "(in line M)" : null, sub: true },
        { key: "802e", label: `(e) Discount Points ${pct3(Number(inp.pointsPct) || 0)}`, value: r.lines.G, note: r.lines.G ? (sellerPoints > 0 ? "(line G, seller-paid)" : "(line G)") : null, sub: true },
      ],
      ...(after.length ? {} : total),
    });
    if (after.length) blocks.push({ key: "800b", title: s.label, hideTitle: true, numbered: true, rows: after.map((f, j) => feeRow(f, j, "800b")), ...total });
  });
  if (prepaidRows.length) blocks.push({ key: "prepaids", title: "900. Items Paid in Advance; 1000. Escrow Reserves", numbered: true, rows: prepaidRows, totalLabel: "Prepaids and Escrow Subtotal", total: r.prepaidsSubtotal });
  if (r.upfrontMi > 0) {
    blocks.push({
      key: "upfront", title: up, numbered: true, totalLabel: `${up} Subtotal`, total: r.upfrontMi,
      rows: [
        { line: upfrontLine(program), label: `${up} (${r.upfrontPct}%)`, value: r.upfrontMi },
        ...(r.upfrontMiFinanced > 0 ? [{ label: "Financed into the Loan Amount", value: r.upfrontMiFinanced, note: "(in line I)" }] : []),
        ...(r.upfrontMiFinanced > 0 && r.upfrontMiCash > 0 ? [{ label: "Paid at Closing", value: r.upfrontMiCash }] : []),
      ],
    });
  }
  // The closing box: the same (a), (b), (c) as the cash to close box, adding
  // up to line F. The section subtotals print with their sections above.
  blocks.push({
    key: "recap", boxed: true, total: r.lines.F,
    totalLabel: <><span style={{ fontWeight: 800, color: P.gold, marginRight: "4pt" }}>(a+b+c)</span>Total Closing Costs, Line F</>,
    rows: [
      ...costRows.filter((x) => x.key !== "abc").map((x) => ({ ...x, key: `r${x.key}` })),
    ],
  });
  const columns = splitBlocksByRow(blocks.map((b) => ({ rows: b.rows.length, total: !!b.totalLabel, atomic: !!b.boxed || !!b.points })));
  const part = (p) => {
    const b = blocks[p.block];
    const table = <MoneyTable d={d} fee numbered={b.numbered} rows={b.rows.slice(p.from, p.to)} totalLabel={p.total ? b.totalLabel : null} total={b.total} />;
    if (b.boxed) return <div style={{ border: `1.5pt solid ${P.navy}`, padding: "3pt 7pt" }}>{table}</div>;
    const title = b.title && (!b.hideTitle || p.continued)
      ? <div style={{ fontSize: d.fee, fontWeight: 800, color: P.navy, marginBottom: "1pt" }}>{b.title}{p.continued ? " (continued)" : ""}</div>
      : null;
    if (b.points) {
      return (
        <div>
          {title}
          <div data-testid="line-802" style={{ border: `1.25pt solid ${P.gold}`, background: P.cream, padding: "1.5pt 5pt", margin: "1pt 0" }}>{table}</div>
        </div>
      );
    }
    return <div>{title}{table}</div>;
  };
  const column = (list) => (
    <div style={{ display: "flex", flexDirection: "column", gap: d.gap, minWidth: 0 }}>
      {list.map((p) => <div key={`${blocks[p.block].key}-${p.from}`} className="mgq-keep">{part(p)}</div>)}
    </div>
  );

  const loanItems = [
    ["Program", `${program}, ${termLabel(inp.termYears)}`],
    ["Interest Rate", pct(inp.ratePct)],
    ["APR", pct(r.apr)],
    ["Down Payment", `${money(r.downPayment)} (${Math.round(downPaymentOf(inp).downPct * 1000) / 1000}%)`],
    ["Base Loan Amount", money(r.baseLoan)],
    ...(inp.pointsPct ? [["Discount Points", `${inp.pointsPct}% (${money(r.lines.G)})`]] : []),
  ];

  const bigBox = { border: `1.5pt solid ${P.gold}`, borderRadius: "4pt", padding: "6pt 9pt" };
  const bigLabel = { fontSize: "10pt", fontWeight: 700, color: P.navy };
  const bigNum = { fontSize: d.big, fontWeight: 800, color: P.text, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, marginBottom: "4pt" };
  const partyLabel = { fontSize: "8pt", fontWeight: 800, color: P.textLight, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: "2pt" };

  const content = (
    <div>
      <div className="mgq-keep" data-testid="disclosure-box" style={{ border: `1.25pt solid ${P.navy}`, padding: DISCLOSURE_BOX.pad, marginBottom: d.gap }}>
        <div style={{ fontSize: DISCLOSURE_BOX.first, fontWeight: 800, lineHeight: DISCLOSURE_BOX.leading, color: P.text }}>{DISCLOSURE_1}</div>
        <div style={{ fontSize: DISCLOSURE_BOX.second, fontWeight: 600, marginTop: DISCLOSURE_BOX.gap, color: P.text }}>{DISCLOSURE_2}</div>
      </div>

      <div className="mgq-keep" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "12pt", marginBottom: d.gap }}>
        <img src={COMPANY.logo.src} alt={COMPANY.logo.alt} width={COMPANY.logo.width} height={COMPANY.logo.height} style={{ display: "block" }} />
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "16pt", fontWeight: 800, color: P.navy, lineHeight: 1.2 }}>Mortgage Financing Option</div>
          <div style={{ fontSize: "9pt", marginTop: "1pt" }}>
            Quote <strong>{record.number}</strong>
            <span style={{ color: P.textLight }}> · </span>Quote Date {longDate(record.quoteDate)}
            {record.goodThrough && <><span style={{ color: P.textLight }}> · </span>Good Through {longDate(record.goodThrough)}</>}
          </div>
        </div>
      </div>

      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "0.8fr 1fr 1.4fr", gap: "12pt", marginBottom: d.gap, fontSize: "9pt", lineHeight: 1.35, borderTop: `1.5pt solid ${P.gold}`, paddingTop: "5pt" }}>
        <div>
          <div style={partyLabel}>Prepared For</div>
          <div style={{ fontWeight: 700 }}>{customer?.name || " "}</div>
        </div>
        <div>
          <div style={partyLabel}>Property</div>
          {loc.subdivision && <div style={{ fontWeight: 700 }}>{loc.subdivision}</div>}
          {customer?.street && <div>{customer.street}</div>}
          {cityLine && <div>{cityLine}</div>}
          {countyLine && <div>{countyLine}</div>}
        </div>
        <div>
          <div style={partyLabel}>Your Loan Officer</div>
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
          <div style={bigLabel}>Total Estimated Monthly Payment</div>
          <div style={bigNum}>{money(r.monthlyPayment)}</div>
          <MoneyTable d={d} rows={[...paymentRows, ...buydownRows]} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "6pt" }}>
          <div style={bigBox}>
            <div style={bigLabel}>{cashLabel}</div>
            <div style={bigNum}>{money(Math.abs(r.cashToClose))}</div>
            <div data-testid="ctc-formula" aria-label="How cash to close is figured" style={{ display: "flex", alignItems: "center", margin: "1pt 0 1pt" }}>
              <FormulaTile label="Down Payment" value={ccDown} />
              <FormulaOp>+</FormulaOp>
              <FormulaTile label="Closing Costs" value={ccCosts} />
              {ccPoints !== 0 && <><FormulaOp>{ccPoints > 0 ? "+" : "\u2212"}</FormulaOp><FormulaTile label="Points" value={Math.abs(ccPoints)} /></>}
              {ccOther !== 0 && <><FormulaOp>{ccOther > 0 ? "+" : "\u2212"}</FormulaOp><FormulaTile label="Other" value={Math.abs(ccOther)} /></>}
              <FormulaOp>{"\u2212"}</FormulaOp>
              <FormulaTile label="Credits" value={ccCredits} />
            </div>
          </div>
          <div data-testid="cost-split" style={{ border: `1.25pt solid ${P.navy}`, borderRadius: "4pt", padding: "4pt 9pt" }}>
            <MoneyTable d={d} rows={costRows} />
          </div>
        </div>
      </div>

      <div style={h2()}>Transaction Summary</div>
      <div className="mgq-keep" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14pt", alignItems: "start", marginBottom: d.gap }}>
        <MoneyTable d={d} rows={dueRows} />
        <MoneyTable d={d} rows={creditRows} />
      </div>

      <div style={h2()}>Itemized Costs (Line F)</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14pt", alignItems: "start", marginTop: "4pt" }}>
        {column(columns[0])}
        {column(columns[1])}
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

// One term of the cash to close formula: a light tile with its amount.
function FormulaTile({ label, tag, value }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: P.cream, border: `0.75pt solid ${P.creamDark}`, borderRadius: "3pt", padding: "2.5pt 3pt", textAlign: "center" }}>
      <div style={{ fontSize: "6.5pt", fontWeight: 800, letterSpacing: "0.05em", color: P.textLight, whiteSpace: "nowrap" }}>
        <span style={{ textTransform: "uppercase" }}>{label}</span>{tag && <span style={{ color: P.gold, letterSpacing: 0, marginLeft: "2pt" }}>{tag}</span>}
      </div>
      <div style={{ fontSize: "10pt", fontWeight: 800, color: P.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(value)}</div>
    </div>
  );
}
function FormulaOp({ children }) {
  return <div aria-hidden="true" style={{ fontSize: "13pt", fontWeight: 800, color: P.gold, padding: "0 2.5pt" }}>{children}</div>;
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
