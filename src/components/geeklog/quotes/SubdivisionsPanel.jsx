// Subdivisions sub-tab: the new construction subdivisions the quote editor's
// Subdivision dropdown offers. Add, edit and delete here; each one keeps its
// location and HOA charges (see subdivisions.js for what picking one fills).
// Saved on the server with the quotes and templates.

import { useState } from "react";
import { T, FF } from "../gl2Tokens";
import { createSubdivision, updateSubdivision, deleteSubdivision } from "../../../utils/geeklogApi";
import { ALL_STATES_LIST } from "../../../data/taxRates";
import { countiesFor, DEFAULT_COUNTY, DEFAULT_STATE } from "./quoteDefaults";
import { money } from "./quoteFormat";
import { assessmentRatioFor, subdivisionTaxCents } from "./quoteConfig";
import { TextField, SelectField, MoneyField, NumberField, Btn, grid, hintStyle } from "./QuoteFields";

const BLANK = { name: "", city: "", state: DEFAULT_STATE, county: DEFAULT_COUNTY, zip: "", hoaMonthly: 0, duesMonthsAtClosing: 3, workingCapital: 0, transferFee: 0, assessmentRatioPct: assessmentRatioFor(DEFAULT_STATE), taxRatePct: 0 };
const EXAMPLE_PRICE = 30000000; // $300,000, for the check on the form
const FIELDS = Object.keys(BLANK);
// A subdivision saved before the tax fields gets its state's ratio.
const clean = (s) => Object.fromEntries(FIELDS.map((k) => [k, s[k] ?? (k === "assessmentRatioPct" ? assessmentRatioFor(s.state) : BLANK[k])]));

export function SubdivisionsPanel({ subdivisions, onChange }) {
  const [editing, setEditing] = useState(null); // { id|null, form }
  const sorted = [...subdivisions].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const saved = (rec) => {
    onChange([...subdivisions.filter((x) => x.id !== rec.id), rec]);
    setEditing(null);
  };
  return (
    <section aria-label="Subdivisions">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h2 style={{ fontFamily: FF.body, fontSize: 16, fontWeight: 800, color: T.cream, margin: 0 }}>Subdivisions</h2>
        {!editing && <Btn small onClick={() => setEditing({ id: null, form: { ...BLANK } })}>New Subdivision</Btn>}
      </div>
      <div style={{ ...hintStyle, marginTop: 0, marginBottom: 10 }}>
        Pick one at the top of a quote to fill in the city, state, county and ZIP, the monthly HOA dues, and the HOA charges at closing (section 1300).
      </div>
      {editing && !editing.id && <SubdivisionForm initial={editing.form} onSaved={saved} onCancel={() => setEditing(null)} />}
      {sorted.length === 0 && !editing ? <div style={hintStyle}>No subdivisions yet.</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {sorted.map((s) => (editing && editing.id === s.id
            ? <SubdivisionForm key={s.id} id={s.id} initial={clean(s)} onSaved={saved} onCancel={() => setEditing(null)} />
            : <SubdivisionRow key={s.id} s={s} onEdit={() => setEditing({ id: s.id })} onDeleted={() => onChange(subdivisions.filter((x) => x.id !== s.id))} />))}
        </div>
      )}
    </section>
  );
}

function SubdivisionRow({ s, onEdit, onDeleted }) {
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  const del = async () => {
    try { await deleteSubdivision(s.id); onDeleted(); }
    catch (e) { setErr(e.message); }
  };
  const place = [s.city, [s.state, s.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const charges = [
    `HOA ${money(s.hoaMonthly)} a month`,
    s.duesMonthsAtClosing > 0 && `${s.duesMonthsAtClosing} months at closing`,
    s.workingCapital > 0 && `working capital ${money(s.workingCapital)}`,
    s.transferFee > 0 && `transfer fee ${money(s.transferFee)}`,
    s.taxRatePct > 0 && `taxes ${s.assessmentRatioPct ?? assessmentRatioFor(s.state)}% x ${Number(s.taxRatePct).toFixed(6)}%`,
  ].filter(Boolean).join(". ");
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: "10px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: FF.body, fontSize: 14.5, fontWeight: 800, color: T.cream }}>{s.name}</div>
          <div style={{ fontFamily: FF.body, fontSize: 12.5, color: T.dim, marginTop: 2 }}>{[place, charges].filter(Boolean).join(". ")}</div>
        </div>
        {!confirm ? (
          <div style={{ display: "flex", gap: 6 }}>
            <Btn small ariaLabel={`Edit ${s.name}`} onClick={onEdit}>Edit</Btn>
            <Btn small kind="danger" ariaLabel={`Delete ${s.name}`} onClick={() => setConfirm(true)}>Delete</Btn>
          </div>
        ) : (
          <div role="alert" style={{ display: "flex", gap: 6, alignItems: "center", fontFamily: FF.body, fontSize: 13, color: T.cream }}>
            Delete this subdivision? Saved quotes keep its name.
            <Btn small kind="danger" onClick={del}>Delete Subdivision</Btn>
            <Btn small onClick={() => setConfirm(false)}>Keep It</Btn>
          </div>
        )}
      </div>
      {err && <div role="alert" style={{ ...hintStyle, color: T.redLiftHi }}>{err}</div>}
    </div>
  );
}

function SubdivisionForm({ id = null, initial, onSaved, onCancel }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const counties = countiesFor(f.state);
  const setState = (v) => setF((x) => {
    const list = countiesFor(v);
    return { ...x, state: v, county: list ? (list.includes(DEFAULT_COUNTY) ? DEFAULT_COUNTY : list[0]) : "", assessmentRatioPct: assessmentRatioFor(v) };
  });
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const body = { ...clean(f), name: f.name.trim() };
      onSaved(id ? await updateSubdivision(id, body) : await createSubdivision(body));
    } catch (e) {
      setErr(`Not saved: ${e.message}`);
      setBusy(false);
    }
  };
  const atClosing = (Number(f.hoaMonthly) || 0) * (Number(f.duesMonthsAtClosing) || 0);
  const ex = subdivisionTaxCents(EXAMPLE_PRICE, f.assessmentRatioPct, f.taxRatePct);
  return (
    <div role="group" aria-label={id ? `Edit subdivision ${initial.name}` : "New subdivision"} style={{ background: T.surface, border: `1.5px solid ${T.greenWashLine}`, borderRadius: 10, padding: "12px 14px", marginBottom: 6 }}>
      <div style={grid(4)}>
        <TextField label="Subdivision Name" value={f.name} onChange={(v) => set("name", v)} style={{ gridColumn: "span 2" }} />
        <TextField label="City" value={f.city} onChange={(v) => set("city", v)} />
        <TextField label="ZIP" value={f.zip} maxLength={5} onChange={(v) => set("zip", v.replace(/\D/g, ""))} />
        <SelectField label="State" value={f.state} onChange={setState} options={ALL_STATES_LIST.map(([code, name]) => ({ value: code, label: name }))} />
        {counties
          ? <SelectField label="County" value={counties.includes(f.county) ? f.county : counties[0]} onChange={(v) => set("county", v)} options={counties.map((c) => ({ value: c, label: c }))} />
          : <TextField label="County" value={f.county} onChange={(v) => set("county", v)} />}
      </div>
      <div style={{ ...grid(4), marginTop: 10 }}>
        <MoneyField label="HOA Dues per Month" cents={f.hoaMonthly} onChange={(v) => set("hoaMonthly", v)} />
        <NumberField label="Months of Dues at Closing" value={f.duesMonthsAtClosing} integer max={12} onChange={(v) => set("duesMonthsAtClosing", v)} hint={atClosing > 0 ? `${money(atClosing)} at closing` : null} />
        <MoneyField label="Working Capital Fee" cents={f.workingCapital} onChange={(v) => set("workingCapital", v)} />
        <MoneyField label="HOA Transfer Fee" cents={f.transferFee} onChange={(v) => set("transferFee", v)} />
      </div>
      <div style={{ ...grid(4), marginTop: 10 }}>
        <NumberField label="Assessment Ratio (%)" value={f.assessmentRatioPct} max={100} decimals={2} onChange={(v) => set("assessmentRatioPct", v)}
          hint={`${f.state || "This state"} default: ${assessmentRatioFor(f.state)}%`} />
        <NumberField label="City + County Tax Rate (%)" value={f.taxRatePct} max={20} decimals={6} onChange={(v) => set("taxRatePct", v)}
          hint="Per $100 of assessed value. 0 uses the county rate." />
        <div role="status" aria-label="Tax check" data-testid="tax-check" style={{ gridColumn: "span 2", alignSelf: "start", marginTop: 18, padding: "8px 12px", border: `1px solid ${T.line}`, borderRadius: 8, background: T.bg1, fontFamily: FF.body, fontSize: 12.5, color: T.cream, fontVariantNumeric: "tabular-nums" }}>
          {f.taxRatePct > 0 ? (
            <>
              <div style={{ color: T.dim, fontWeight: 700, marginBottom: 2 }}>Check at a $300,000 price</div>
              <div>$300,000.00 x {Number(f.assessmentRatioPct).toFixed(2)}% = {money(Math.round(EXAMPLE_PRICE * f.assessmentRatioPct / 100))} assessed</div>
              <div>x {Number(f.taxRatePct).toFixed(6)}% = <strong>{money(ex.annual)}</strong> a year, <strong>{money(ex.monthly)}</strong> a month</div>
            </>
          ) : <span style={{ color: T.dim }}>Enter the city + county rate to see the taxes on a $300,000 price.</span>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
        <Btn small kind="primary" disabled={!f.name.trim() || busy} onClick={save}>{busy ? "Saving…" : "Save Subdivision"}</Btn>
        <Btn small onClick={onCancel}>Cancel</Btn>
        {err && <span role="alert" style={{ ...hintStyle, marginTop: 0, color: T.redLiftHi }}>{err}</span>}
      </div>
    </div>
  );
}
