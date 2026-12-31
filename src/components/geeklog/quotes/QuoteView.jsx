// A saved quote: a fixed record. Shows the stored results (never
// recalculated), and offers Print (Legal paper), Print on Letter, Duplicate as
// New Quote, Save as Template, and Delete (with an inline confirmation).
//
// Name and street address are blank when a quote is reopened; retype them to
// print. When the editor has just saved this quote, it hands them over in
// memory and the view prints at once (autoPrint).

import { useState, useEffect, useRef } from "react";
import { T, FF } from "../gl2Tokens";
import { QuoteSummary } from "./QuoteSummary";
import { QuotePrint } from "./QuotePrint";
import { TextField, Btn, Section, grid, hintStyle } from "./QuoteFields";
import { longDate, money, pct } from "./quoteFormat";
import { printFileName, buildTemplatePayload, draftFromQuote } from "./quoteRecord";
import { PAPERS, DEFAULT_PAPER } from "./printLayout";
import { createTemplate } from "../../../utils/geeklogApi";

// Open the print dialog with a suggested file name of quote number and program.
// Chrome takes the PDF name from document.title; it is restored afterwards.
export function printQuote(record) {
  const prev = document.title;
  document.title = printFileName(record.number, record.options[0].inputs.program);
  const restore = () => { document.title = prev; window.removeEventListener("afterprint", restore); };
  window.addEventListener("afterprint", restore);
  // window.print() blocks until the dialog closes in desktop Chrome, so the
  // title is restored right after it; afterprint is the backstop.
  requestAnimationFrame(() => requestAnimationFrame(() => { window.print(); restore(); }));
}

export function QuoteView({ record, initialCustomer, autoPrint = false, onBack, onDuplicate, onDeleted, onTemplateSaved, deleteQuote }) {
  const [customer, setCustomer] = useState(initialCustomer || { name: "", street: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [templateName, setTemplateName] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [paper, setPaper] = useState(DEFAULT_PAPER);
  const [fit, setFit] = useState(null);
  const printed = useRef(false);
  const opt = record.options[0];
  // The paper choice is set first; the printout re-renders for it before the
  // dialog opens (printQuote waits two frames).
  const printOn = (p) => { setPaper(p); printQuote(record); };

  useEffect(() => {
    if (autoPrint && !printed.current) { printed.current = true; printQuote(record); }
  }, [autoPrint, record]);

  const saveTemplate = async () => {
    if (!templateName || !templateName.trim() || busy) return;
    setBusy(true);
    try {
      const rec = await createTemplate(buildTemplatePayload(templateName, draftFromQuote(record, record.quoteDate)));
      setTemplateName(null);
      setMsg(`Saved template "${rec.name}".`);
      onTemplateSaved(rec);
    } catch (e) {
      setMsg(`Template not saved: ${e.message}`);
    }
    setBusy(false);
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteQuote(record.number);
      onDeleted(record.number);
    } catch (e) {
      setMsg(`Not deleted: ${e.message}`);
      setBusy(false);
    }
  };

  const loc = record.location || {};
  return (
    <div style={{ padding: "0 24px 40px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <Btn small onClick={onBack}>Back to quotes</Btn>
          <h2 style={{ margin: "10px 0 0", fontFamily: FF.body, fontSize: 20, fontWeight: 800, color: T.cream }}>
            Quote {record.number} <span style={{ fontWeight: 500, color: T.dim, fontSize: 15 }}>{longDate(record.quoteDate)}</span>
          </h2>
          <div style={{ fontFamily: FF.body, fontSize: 13, color: T.dim, marginTop: 2 }}>
            {opt.inputs.program}, {opt.inputs.termYears} years at {pct(opt.inputs.ratePct)}. Price {money(opt.inputs.salesPrice)}. {[loc.city, loc.state].filter(Boolean).join(", ")}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Btn kind="primary" onClick={() => printOn("legal")} title="Prints on Legal paper">Print</Btn>
          <Btn onClick={() => printOn("letter")}>Print on Letter</Btn>
          <Btn onClick={() => onDuplicate(record)}>Duplicate as New Quote</Btn>
          <Btn onClick={() => { setTemplateName(""); setMsg(""); }}>Save as Template</Btn>
          <Btn kind="danger" onClick={() => setConfirmDelete(true)}>Delete</Btn>
        </div>
      </div>

      {fit && (
        <div role="status" aria-label="Print fit" style={{ fontFamily: FF.body, fontSize: 12.5, color: T.dim, margin: "-6px 0 12px", textAlign: "right" }}>
          {["legal", "letter"].map((p) => `${PAPERS[p].label}: ${fit[p].pages === 1 ? "1 page" : `${fit[p].pages} pages`}${fit[p].density === "normal" ? "" : " (smaller type)"}`).join(". ")}.
        </div>
      )}

      {confirmDelete && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, border: `1px solid ${T.redLiftLine}`, borderRadius: 10, padding: "10px 14px", marginBottom: 12, fontFamily: FF.body, fontSize: 14, color: T.cream }}>
          Delete quote {record.number}? Its number will not be reused.
          <Btn kind="danger" disabled={busy} onClick={doDelete}>Delete quote</Btn>
          <Btn onClick={() => setConfirmDelete(false)}>Keep it</Btn>
        </div>
      )}

      {templateName !== null && (
        <Section title="Save as template">
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <TextField label="Template name" value={templateName} onChange={setTemplateName} hint="Do not enter customer names." style={{ flex: 1 }} />
            <Btn kind="primary" disabled={!templateName.trim() || busy} onClick={saveTemplate} style={{ marginBottom: 20 }}>Save template</Btn>
            <Btn onClick={() => setTemplateName(null)} style={{ marginBottom: 20 }}>Cancel</Btn>
          </div>
        </Section>
      )}
      {msg && <div role="status" style={{ fontFamily: FF.body, fontSize: 13.5, color: T.greenBright, marginBottom: 10 }}>{msg}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(360px, 1fr)", gap: 20, alignItems: "start" }}>
        <div>
          <Section title="Customer">
            <div style={grid(2)}>
              <TextField label="Customer name" value={customer.name} onChange={(v) => setCustomer((c) => ({ ...c, name: v }))} hint="Prints on the PDF. Not saved." maxLength={80} />
              <TextField label="Street address" value={customer.street} onChange={(v) => setCustomer((c) => ({ ...c, street: v }))} hint="Prints on the PDF. Not saved." maxLength={100} />
            </div>
          </Section>
          <Section title="About this record">
            <div style={hintStyle}>
              A saved quote does not change. It reprints from the figures stored when it was saved (engine {record.engineVersion}).
              To change anything, use Duplicate as New Quote, which gets a new number.
            </div>
          </Section>
        </div>
        <aside aria-label="Saved summary" style={{ background: T.surface, border: `1px solid ${T.line}`, borderRadius: 12, padding: 14 }}>
          <QuoteSummary program={opt.inputs.program} ratePct={opt.inputs.ratePct} results={opt.results} readOnly />
        </aside>
      </div>

      <QuotePrint record={record} customer={customer} paper={paper} onFit={setFit} />
    </div>
  );
}
