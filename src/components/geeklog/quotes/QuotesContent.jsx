// Geek Log Quotes tab (desktop). Two sub-tabs, Quotes and Templates, each one
// vertical list, newest first. Opens the editor, a saved quote, or a template.
//
// Lists live in component state for this visit only: no localStorage cache,
// unlike other Geek Log tabs. Nothing on this tab writes to browser storage.

import { useState, useEffect, useCallback } from "react";
import { T, FF } from "../gl2Tokens";
import { withAlpha } from "../../../utils/format";
import { fetchQuotesAndTemplates, deleteQuote, renameTemplate, deleteTemplate } from "../../../utils/geeklogApi";
import { centralDateKey, addDays } from "../gl2Week";
import { blankDraft, draftFromQuote, draftFromTemplate } from "./quoteRecord";
import { money, shortDate, pct } from "./quoteFormat";
import { QuoteEditor } from "./QuoteEditor";
import { QuoteView } from "./QuoteView";
import { SubdivisionsPanel } from "./SubdivisionsPanel";
import { Btn, fieldStyle, hintStyle } from "./QuoteFields";

const newestFirst = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);

function newDraft(base) {
  const today = centralDateKey();
  const d = base || blankDraft(today);
  return { ...d, quoteDate: today, goodThrough: addDays(today, 7) };
}

export function QuotesContent() {
  const [sub, setSub] = useState("quotes");
  const [quotes, setQuotes] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [subdivisions, setSubdivisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [screen, setScreen] = useState({ kind: "list" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickTemplate, setPickTemplate] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchQuotesAndTemplates()
      .then((res) => { setQuotes((res?.quotes || []).sort(newestFirst)); setTemplates((res?.templates || []).sort(newestFirst)); setSubdivisions(res?.subdivisions || []); setLoadError(""); })
      .catch((e) => setLoadError(e.message || "Could not load quotes"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const toList = (tab = sub) => { setScreen({ kind: "list" }); setSub(tab); setPickTemplate(false); window.scrollTo(0, 0); };
  const go = (s) => { setScreen(s); setMenuOpen(false); window.scrollTo(0, 0); };

  const startFromTemplate = (t) => go({ kind: "edit", draft: newDraft(draftFromTemplate(t, centralDateKey())), heading: `New quote from "${t.name}"`, keepFactors: true });

  if (screen.kind === "edit") {
    return (
      <QuoteEditor key={screen.key || "edit"} initialDraft={screen.draft} heading={screen.heading} keepFactors={!!screen.keepFactors} subdivisions={subdivisions}
        onCancel={() => toList("quotes")}
        onSavedQuote={(rec, customer) => { setQuotes((q) => [rec, ...q.filter((x) => x.number !== rec.number)]); go({ kind: "view", record: rec, customer, autoPrint: true }); }} />
    );
  }
  if (screen.kind === "template") {
    return (
      <QuoteEditor mode="template" template={screen.template} initialDraft={screen.draft} heading={screen.template ? `Edit template "${screen.template.name}"` : "New template"} keepFactors
        onCancel={() => toList("templates")}
        onSavedTemplate={(rec) => { setTemplates((ts) => [rec, ...ts.filter((x) => x.id !== rec.id)].sort(newestFirst)); toList("templates"); }} />
    );
  }
  if (screen.kind === "view") {
    return (
      <QuoteView key={screen.record.number} record={screen.record} initialCustomer={screen.customer} autoPrint={screen.autoPrint}
        deleteQuote={deleteQuote}
        onBack={() => toList("quotes")}
        onDuplicate={(rec) => go({ kind: "edit", key: `dup-${rec.number}`, draft: newDraft(draftFromQuote(rec, centralDateKey())), heading: `New quote from ${rec.number}`, keepFactors: true })}
        onDeleted={(num) => { setQuotes((q) => q.filter((x) => x.number !== num)); toList("quotes"); }}
        onTemplateSaved={(rec) => setTemplates((ts) => [rec, ...ts.filter((x) => x.id !== rec.id)])} />
    );
  }

  return (
    <div style={{ padding: "0 24px 40px", maxWidth: 1280, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 4, padding: 4, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 999 }}>
          {[{ id: "quotes", label: "Quotes" }, { id: "templates", label: "Templates" }, { id: "subdivisions", label: "Subdivisions" }].map((o) => (
            <button key={o.id} type="button" aria-pressed={sub === o.id} onClick={() => { setSub(o.id); setPickTemplate(false); }}
              style={{ border: "none", borderRadius: 999, padding: "7px 16px", fontFamily: FF.body, fontSize: 13, fontWeight: 700, cursor: "pointer", background: sub === o.id ? withAlpha(T.greenBright, 0.15) : "none", color: sub === o.id ? T.greenBright : T.dim }}>
              {o.label}
            </button>
          ))}
        </div>
        <div style={{ position: "relative" }}>
          <Btn kind="primary" onClick={() => setMenuOpen((m) => !m)}>New Quote</Btn>
          {menuOpen && (
            <div role="menu" style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 5, background: T.surfaceHi, border: `1px solid ${T.line}`, borderRadius: 10, padding: 6, display: "flex", flexDirection: "column", minWidth: 190 }}>
              <MenuItem onClick={() => go({ kind: "edit", key: `blank-${Date.now()}`, draft: newDraft(), heading: "New quote" })}>Start blank</MenuItem>
              <MenuItem onClick={() => { setMenuOpen(false); setSub("templates"); setPickTemplate(true); }}>Start from template</MenuItem>
            </div>
          )}
        </div>
      </div>

      {loadError && <div role="alert" style={{ fontFamily: FF.body, color: T.redLiftHi, marginBottom: 10 }}>Could not load: {loadError} <Btn small onClick={load}>Retry</Btn></div>}
      {loading && <div style={hintStyle}>Loading…</div>}

      {sub === "quotes" && !loading && (
        <section aria-label="Previous Quotes">
          <h2 style={{ fontFamily: FF.body, fontSize: 16, fontWeight: 800, color: T.cream, margin: "0 0 8px" }}>Previous Quotes</h2>
          {quotes.length === 0 ? <div style={hintStyle}>No quotes yet.</div> : (
            <QuoteList quotes={quotes} onOpen={(q) => go({ kind: "view", record: q })}
              onDeleted={(nums) => setQuotes((q) => q.filter((x) => !nums.includes(x.number)))} />
          )}
        </section>
      )}

      {sub === "subdivisions" && !loading && <SubdivisionsPanel subdivisions={subdivisions} onChange={setSubdivisions} />}

      {sub === "templates" && !loading && (
        <section aria-label="Templates">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <h2 style={{ fontFamily: FF.body, fontSize: 16, fontWeight: 800, color: T.cream, margin: 0 }}>Templates</h2>
            <Btn small onClick={() => go({ kind: "template", template: null, draft: blankDraft(centralDateKey()) })}>New template</Btn>
          </div>
          {pickTemplate && <div role="status" style={{ ...hintStyle, color: T.greenBright, marginBottom: 8 }}>Pick a template to start a new quote.</div>}
          {templates.length === 0 ? <div style={hintStyle}>No templates yet. Save one from a quote, or start a new template.</div> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {templates.map((t) => (
                <TemplateRow key={t.id} t={t}
                  onStart={() => startFromTemplate(t)}
                  onEdit={() => go({ kind: "template", template: t, draft: draftFromTemplate(t, centralDateKey()) })}
                  onRenamed={(rec) => setTemplates((ts) => ts.map((x) => (x.id === rec.id ? rec : x)))}
                  onDeleted={() => setTemplates((ts) => ts.filter((x) => x.id !== t.id))} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function MenuItem({ children, onClick }) {
  return (
    <button type="button" role="menuitem" onClick={onClick}
      style={{ textAlign: "left", border: "none", background: "none", color: T.cream, fontFamily: FF.body, fontSize: 14, fontWeight: 600, padding: "9px 12px", borderRadius: 8, cursor: "pointer" }}>
      {children}
    </button>
  );
}

const COLS = "90px 92px 108px 118px 124px 72px minmax(120px,1fr) 104px 118px";
const HEAD = ["Quote", "Date", "Program", "Price", "Loan Amount", "Rate", "City, State", "Payment", "Cash to Close"];

// The list, with a checkbox on each row to delete old quotes, one or many at a
// time, after an inline confirmation. A deleted quote's number is not reused.
function QuoteList({ quotes, onOpen, onDeleted }) {
  const [picked, setPicked] = useState(() => new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const live = new Set(quotes.map((q) => q.number));
  const chosen = [...picked].filter((n) => live.has(n));
  const toggle = (n) => setPicked((p) => { const s = new Set(p); if (s.has(n)) s.delete(n); else s.add(n); return s; });
  const allOn = chosen.length === quotes.length;
  const del = async () => {
    setBusy(true);
    setErr("");
    const gone = [];
    for (const n of chosen) {
      try { await deleteQuote(n); gone.push(n); }
      catch (e) { if (/not found/i.test(e.message || "")) gone.push(n); else setErr(`Not deleted: ${n}: ${e.message}`); }
    }
    onDeleted(gone);
    setPicked(new Set());
    setConfirm(false);
    setBusy(false);
  };
  const cellText = { fontFamily: FF.body, fontSize: 13.5, color: T.cream, fontVariantNumeric: "tabular-nums", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 32, marginBottom: 6 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: FF.body, fontSize: 12.5, color: T.dim, cursor: "pointer" }}>
          <input type="checkbox" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(quotes.map((q) => q.number)))} style={checkStyle} />
          Select All
        </label>
        {chosen.length > 0 && !confirm && <Btn small kind="danger" onClick={() => setConfirm(true)}>Delete Selected ({chosen.length})</Btn>}
        {confirm && (
          <div role="alert" style={{ display: "flex", gap: 6, alignItems: "center", fontFamily: FF.body, fontSize: 13, color: T.cream }}>
            Delete {chosen.length === 1 ? `quote ${chosen[0]}` : `${chosen.length} quotes`}? This cannot be undone, and the numbers will not be reused.
            <Btn small kind="danger" disabled={busy} onClick={del}>{busy ? "Deleting…" : chosen.length === 1 ? "Delete Quote" : "Delete Quotes"}</Btn>
            <Btn small disabled={busy} onClick={() => setConfirm(false)}>Keep Them</Btn>
          </div>
        )}
      </div>
      {err && <div role="alert" style={{ ...hintStyle, color: T.redLiftHi, marginBottom: 6 }}>{err}</div>}
      <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: `28px ${COLS}`, gap: 10, padding: "0 14px 6px" }}>
        <div />
        {HEAD.map((h) => <div key={h} style={{ fontFamily: FF.body, fontSize: 11.5, fontWeight: 700, color: T.dim, textAlign: ["Price", "Loan Amount", "Payment", "Cash to Close", "Rate"].includes(h) ? "right" : "left" }}>{h}</div>)}
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {quotes.map((q) => {
          const o = q.options[0];
          const r = o.results;
          const loc = [q.location?.city, q.location?.state].filter(Boolean).join(", ");
          const cells = [q.number, shortDate(q.quoteDate), `${o.inputs.program} ${o.inputs.termYears}`, money(o.inputs.salesPrice), money(r.totalLoan), pct(o.inputs.ratePct), loc, money(r.monthlyPayment), r.cashToClose < 0 ? `${money(-r.cashToClose)} back` : money(r.cashToClose)];
          const on = picked.has(q.number);
          return (
            <li key={q.number} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr)", alignItems: "center", gap: 0, background: on ? T.redWash : T.surface, border: `1px solid ${on ? T.redLiftLine : T.line}`, borderRadius: 10, paddingLeft: 14 }}>
              <input type="checkbox" aria-label={`Select quote ${q.number}`} checked={on} onChange={() => toggle(q.number)} style={checkStyle} />
              <button type="button" onClick={() => onOpen(q)}
                aria-label={`Open quote ${q.number}, ${o.inputs.program}, ${money(o.inputs.salesPrice)}`}
                style={{ width: "100%", display: "grid", gridTemplateColumns: COLS, gap: 10, alignItems: "center", textAlign: "left", background: "none", border: "none", padding: "11px 14px 11px 10px", cursor: "pointer" }}>
                {cells.map((c, i) => <span key={HEAD[i]} style={{ ...cellText, fontWeight: i === 0 ? 800 : 500, textAlign: [3, 4, 5, 7, 8].includes(i) ? "right" : "left" }}>{c}</span>)}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const checkStyle = { width: 16, height: 16, accentColor: T.red, cursor: "pointer", margin: 0 };

function TemplateRow({ t, onStart, onEdit, onRenamed, onDeleted }) {
  const [renaming, setRenaming] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  const loc = [t.location?.county && `${t.location.county} County`, t.location?.state].filter(Boolean).join(", ");
  const i = t.inputs || {};

  const saveName = async () => {
    try { onRenamed(await renameTemplate(t.id, renaming)); setRenaming(null); setErr(""); }
    catch (e) { setErr(e.message); }
  };
  const del = async () => {
    try { await deleteTemplate(t.id); onDeleted(); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div style={{ background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: "10px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {renaming !== null ? (
          <div style={{ flex: 1 }}>
            <label htmlFor={`rn-${t.id}`} style={{ ...hintStyle, display: "block", marginTop: 0, marginBottom: 4 }}>Template name. Do not enter customer names.</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input id={`rn-${t.id}`} type="text" autoComplete="off" maxLength={60} value={renaming} onChange={(e) => setRenaming(e.target.value)} style={fieldStyle} />
              <Btn small kind="primary" disabled={!renaming.trim()} onClick={saveName}>Save</Btn>
              <Btn small onClick={() => setRenaming(null)}>Cancel</Btn>
            </div>
          </div>
        ) : (
          <button type="button" onClick={onStart} aria-label={`Start a new quote from template ${t.name}`}
            style={{ flex: 1, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
            <div style={{ fontFamily: FF.body, fontSize: 14.5, fontWeight: 800, color: T.cream }}>{t.name}</div>
            <div style={{ fontFamily: FF.body, fontSize: 12.5, color: T.dim, marginTop: 2 }}>
              {[i.program && `${i.program} ${i.termYears || ""}`.trim(), Number.isFinite(i.downPaymentPct) && `${i.downPaymentPct}% down`, loc, `${(i.fees || []).length} fees`, `updated ${shortDate(new Date(t.updatedAt || t.createdAt).toISOString().slice(0, 10))}`].filter(Boolean).join(". ")}
            </div>
          </button>
        )}
        {renaming === null && !confirm && (
          <div style={{ display: "flex", gap: 6 }}>
            <Btn small onClick={() => setRenaming(t.name)}>Rename</Btn>
            <Btn small onClick={onEdit}>Edit</Btn>
            <Btn small kind="danger" onClick={() => setConfirm(true)}>Delete</Btn>
          </div>
        )}
        {confirm && (
          <div role="alert" style={{ display: "flex", gap: 6, alignItems: "center", fontFamily: FF.body, fontSize: 13, color: T.cream }}>
            Delete this template?
            <Btn small kind="danger" onClick={del}>Delete template</Btn>
            <Btn small onClick={() => setConfirm(false)}>Keep it</Btn>
          </div>
        )}
      </div>
      {err && <div role="alert" style={{ ...hintStyle, color: T.redLiftHi }}>{err}</div>}
    </div>
  );
}
