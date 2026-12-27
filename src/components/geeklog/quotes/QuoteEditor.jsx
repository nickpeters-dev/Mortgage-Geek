// Quote editor: inputs on the left, the live summary on the right.
//
// mode "quote":    Save and Print saves the quote (the server assigns its
//                  number), then the parent opens the saved record and prints
//                  it from the stored results. A failed save shows the error
//                  and nothing prints.
// mode "template": only the fields a template keeps are shown and saved.
//
// Customer name and street address are held in their own state here, never in
// the draft, and are handed to the parent only in memory for printing.

import { useState, useMemo, useEffect } from "react";
import { T, FF } from "../gl2Tokens";
import { computeQuote } from "./quoteEngine";
import { QUOTE_PROGRAMS, FEE_SECTIONS, vaFundingFeePct } from "./quoteConfig";
import { buildQuotePayload, buildTemplatePayload, newRowId, defaultFhaMip } from "./quoteRecord";
import { createQuote, createTemplate, updateTemplate } from "../../../utils/geeklogApi";
import { QuoteSummary } from "./QuoteSummary";
import { TextField, DateField, SelectField, MoneyField, MoneyCell, NumberField, CheckField, Btn, Section, grid, hintStyle, fieldStyle } from "./QuoteFields";

const NO_NAMES = "Do not enter customer names.";
const TERMS = [30, 25, 20, 15, 10].map((y) => ({ value: String(y), label: `${y} years` }));

export function QuoteEditor({ initialDraft, mode = "quote", template = null, keepFactors = false, heading, onCancel, onSavedQuote, onSavedTemplate }) {
  const isTemplate = mode === "template";
  const [draft, setDraft] = useState(initialDraft);
  const [customer, setCustomer] = useState({ name: "", street: "" });
  const [templateName, setTemplateName] = useState(template?.name || "");
  // A duplicated quote or a template keeps the factor it was saved with.
  const [mipTouched, setMipTouched] = useState(keepFactors);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const inp = draft.inputs;
  const setInput = (k, v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, [k]: v } }));
  const setLoc = (k, v) => setDraft((d) => ({ ...d, location: { ...d.location, [k]: v } }));
  const setTop = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const setOverride = (k, v) => setDraft((d) => {
    const o = { ...d.overrides };
    if (v === undefined) delete o[k]; else o[k] = v;
    return { ...d, overrides: o };
  });

  const calc = useMemo(() => computeQuote(draft.inputs, draft.overrides, { quoteDate: draft.quoteDate }), [draft]);

  // Keep the FHA annual MIP factor on the HUD table until it is typed over.
  const mipDefault = inp.program === "FHA" ? defaultFhaMip(inp, calc.results.baseLoan) : null;
  useEffect(() => {
    if (inp.program === "FHA" && !mipTouched && mipDefault !== null && mipDefault !== inp.fhaAnnualMipPct) setInput("fhaAnnualMipPct", mipDefault);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mipDefault, inp.program, mipTouched]);

  // Fees and credits.
  const setFee = (id, k, v) => setInput("fees", inp.fees.map((f) => (f.id === id ? { ...f, [k]: v } : f)));
  const addFee = (section) => setInput("fees", [...inp.fees, { id: newRowId("f"), name: "", section, amount: 0, sellerPaid: false, financeCharge: false }]);
  const removeFee = (id) => setInput("fees", inp.fees.filter((f) => f.id !== id));
  const setCredit = (id, k, v) => setInput("customCredits", inp.customCredits.map((c) => (c.id === id ? { ...c, [k]: v } : c)));
  const addCredit = () => setInput("customCredits", [...inp.customCredits, { id: newRowId("c"), name: "", amount: 0 }]);
  const removeCredit = (id) => setInput("customCredits", inp.customCredits.filter((c) => c.id !== id));

  const unnamedFee = inp.fees.some((f) => !f.name.trim()) || inp.customCredits.some((c) => !c.name.trim());
  const canSave = isTemplate ? !!templateName.trim() && !unnamedFee : calc.checks.canSave && !unnamedFee;

  const save = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    setError("");
    try {
      if (isTemplate) {
        const payload = buildTemplatePayload(templateName, draft);
        const rec = template ? await updateTemplate(template.id, payload) : await createTemplate(payload);
        onSavedTemplate(rec);
      } else {
        const rec = await createQuote(buildQuotePayload(draft, calc.results));
        onSavedQuote(rec, customer);
      }
    } catch (e) {
      setError(`Not saved, nothing printed: ${e.message || "error"}`);
      setBusy(false);
    }
  };

  const upfront = inp.program !== "Conventional" && !(inp.program === "VA" && inp.vaExempt);
  const vaPct = inp.program === "VA" ? vaFundingFeePct({ vaUse: inp.vaUse, vaExempt: inp.vaExempt, downPaymentPct: inp.downPaymentPct }) : null;

  const left = (
    <div>
      {isTemplate && (
        <Section title="Template">
          <TextField label="Template name" value={templateName} onChange={setTemplateName} hint={NO_NAMES} />
          <div style={hintStyle}>A template keeps state and county, the program setup, down payment, fees, escrow months and credits. It never keeps a price, rate, points, dates or results.</div>
        </Section>
      )}

      {!isTemplate && (
        <Section title="Customer">
          <div style={grid(2)}>
            <TextField label="Customer name" value={customer.name} onChange={(v) => setCustomer((c) => ({ ...c, name: v }))} hint="Prints on the PDF. Not saved." maxLength={80} />
            <TextField label="Street address" value={customer.street} onChange={(v) => setCustomer((c) => ({ ...c, street: v }))} hint="Prints on the PDF. Not saved." maxLength={100} />
          </div>
        </Section>
      )}

      <Section title={isTemplate ? "Location" : "Property and dates"}>
        <div style={grid(4)}>
          {!isTemplate && <TextField label="City" value={draft.location.city} onChange={(v) => setLoc("city", v)} />}
          <TextField label="State" value={draft.location.state} maxLength={2} onChange={(v) => setLoc("state", v.toUpperCase().replace(/[^A-Z]/g, ""))} />
          {!isTemplate && <TextField label="ZIP" value={draft.location.zip} maxLength={5} onChange={(v) => setLoc("zip", v.replace(/\D/g, ""))} />}
          <TextField label="County" value={draft.location.county} onChange={(v) => setLoc("county", v)} />
        </div>
        {!isTemplate && (
          <div style={{ ...grid(3), marginTop: 10 }}>
            <DateField label="Quote date" value={draft.quoteDate} onChange={(v) => setTop("quoteDate", v)} />
            <DateField label="Good through" value={draft.goodThrough} onChange={(v) => setTop("goodThrough", v)} />
            <DateField label="Estimated closing date" value={draft.closingDate} onChange={(v) => setTop("closingDate", v)} />
          </div>
        )}
      </Section>

      <Section title="Loan">
        <div style={grid(4)}>
          <SelectField label="Program" value={inp.program} onChange={(v) => setInput("program", v)} options={QUOTE_PROGRAMS.map((p) => ({ value: p, label: p }))} />
          <SelectField label="Term" value={String(inp.termYears)} onChange={(v) => setInput("termYears", Number(v))} options={TERMS} />
          {!isTemplate && <NumberField label="Rate (%)" value={inp.ratePct} max={25} onChange={(v) => setInput("ratePct", v)} />}
          {!isTemplate && <NumberField label="Discount points (%)" value={inp.pointsPct} min={-10} max={10} onChange={(v) => setInput("pointsPct", v)} />}
          {!isTemplate && <MoneyField label="Sales price" cents={inp.salesPrice} onChange={(v) => setInput("salesPrice", v)} />}
          <NumberField label="Down payment (%)" value={inp.downPaymentPct} max={100} onChange={(v) => setInput("downPaymentPct", v)} />
          {inp.program === "FHA" && <NumberField label="Annual MIP (%)" value={inp.fhaAnnualMipPct} max={5} onChange={(v) => { setMipTouched(true); setInput("fhaAnnualMipPct", v); }} hint={mipTouched && mipDefault !== null && mipDefault !== inp.fhaAnnualMipPct ? `HUD table: ${mipDefault}%` : "From the HUD table"} />}
          {inp.program === "Conventional" && <NumberField label="MI factor (annual %)" value={inp.convMiFactorPct} max={5} onChange={(v) => setInput("convMiFactorPct", v)} hint="From the MI quote" />}
          {inp.program === "VA" && <SelectField label="VA use" value={inp.vaUse} onChange={(v) => setInput("vaUse", v)} options={[{ value: "first", label: "First use" }, { value: "subsequent", label: "Later use" }]} />}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10 }}>
          {inp.program === "VA" && <CheckField label="Funding fee exempt" checked={inp.vaExempt} onChange={(v) => setInput("vaExempt", v)} />}
          {upfront && <CheckField label="Finance the upfront fee" checked={inp.financeUpfront !== false} onChange={(v) => setInput("financeUpfront", v)} />}
          {vaPct !== null && <span style={hintStyle}>Funding fee {vaPct}%</span>}
        </div>
      </Section>

      {!isTemplate && (
        <Section title="Other amounts">
          <div style={grid(4)}>
            <MoneyField label="B. Improvements and repairs" cents={inp.improvements} onChange={(v) => setInput("improvements", v)} />
            <MoneyField label="C. Land" cents={inp.land} onChange={(v) => setInput("land", v)} />
            <MoneyField label="E. Debts paid off" cents={inp.debtsPaidOff} onChange={(v) => setInput("debtsPaidOff", v)} />
            <MoneyField label="J. Other new loans" cents={inp.otherNewLoans} onChange={(v) => setInput("otherNewLoans", v)} />
          </div>
        </Section>
      )}

      <Section title={isTemplate ? "Escrow months" : "Monthly costs, prepaids and escrow"}>
        {!isTemplate && (
          <div style={{ ...grid(4), marginBottom: 10 }}>
            <MoneyField label="Insurance per month" cents={inp.insuranceMonthly} onChange={(v) => setInput("insuranceMonthly", v)} />
            <MoneyField label="Taxes per month" cents={inp.taxMonthly} onChange={(v) => setInput("taxMonthly", v)} />
            <MoneyField label="HOA per month" cents={inp.hoaMonthly} onChange={(v) => setInput("hoaMonthly", v)} />
            <NumberField label="Days of interest" value={inp.interestDays} integer max={366} onChange={(v) => setInput("interestDays", v)} />
          </div>
        )}
        <div style={grid(4)}>
          <NumberField label="Insurance premium (months)" value={inp.insurancePrepaidMonths} integer max={36} onChange={(v) => setInput("insurancePrepaidMonths", v)} />
          <NumberField label="Insurance reserve (months)" value={inp.insuranceReserveMonths} integer max={36} onChange={(v) => setInput("insuranceReserveMonths", v)} />
          <NumberField label="Taxes prepaid (months)" value={inp.taxPrepaidMonths} integer max={36} onChange={(v) => setInput("taxPrepaidMonths", v)} />
          <NumberField label="Tax reserve (months)" value={inp.taxReserveMonths} integer max={36} onChange={(v) => setInput("taxReserveMonths", v)} />
          {!isTemplate && <MoneyField label="Aggregate adjustment" cents={inp.aggregateAdjustment} allowNegative onChange={(v) => setInput("aggregateAdjustment", v)} />}
        </div>
      </Section>

      <Section title="Fees" aside={<span style={{ ...hintStyle, marginTop: 0 }}>{NO_NAMES}</span>}>
        {FEE_SECTIONS.map((s) => {
          const rows = inp.fees.filter((f) => f.section === s.id);
          return (
            <div key={s.id} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream }}>{s.label}</div>
                <Btn small ariaLabel={`Add fee to ${s.label}`} onClick={() => addFee(s.id)}>Add fee</Btn>
              </div>
              {rows.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 130px 120px 82px 92px auto", gap: 6, alignItems: "center" }}>
                  {["Fee name", "Section", "Amount", "Seller-paid", "Finance charge", ""].map((h) => (
                    <div key={h} aria-hidden="true" style={{ fontFamily: FF.body, fontSize: 11.5, fontWeight: 600, color: T.dim }}>{h}</div>
                  ))}
                  {rows.map((f, i) => (
                    <FeeRow key={f.id} f={f} n={i + 1} section={s.label} setFee={setFee} removeFee={removeFee} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </Section>

      <Section title="Credits">
        <div style={grid(3)}>
          <MoneyField label="L. Seller credit (one total)" cents={inp.sellerCredit} onChange={(v) => setInput("sellerCredit", v)} />
          <MoneyField label="Lender credit" cents={inp.lenderCredit} onChange={(v) => setInput("lenderCredit", v)} />
          <MoneyField label="Earnest money" cents={inp.earnestMoney} onChange={(v) => setInput("earnestMoney", v)} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "12px 0 6px" }}>
          <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream }}>Other credits <span style={{ ...hintStyle, marginLeft: 8 }}>{NO_NAMES}</span></div>
          <Btn small onClick={addCredit}>Add credit</Btn>
        </div>
        {inp.customCredits.map((c, i) => (
          <div key={c.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 140px auto", gap: 6, marginBottom: 6 }}>
            <input aria-label={`Credit name, row ${i + 1}`} type="text" autoComplete="off" maxLength={60} value={c.name} placeholder="Credit name" onChange={(e) => setCredit(c.id, "name", e.target.value)} style={fieldStyle} />
            <MoneyCell ariaLabel={`Credit amount, row ${i + 1}`} cents={c.amount} onChange={(v) => setCredit(c.id, "amount", v)} />
            <Btn small kind="danger" onClick={() => removeCredit(c.id)}>Remove</Btn>
          </div>
        ))}
      </Section>
    </div>
  );

  return (
    <div style={{ padding: "0 24px 40px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <h2 style={{ margin: 0, fontFamily: FF.body, fontSize: 20, fontWeight: 800, color: T.cream }}>{heading}</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Btn onClick={onCancel}>Cancel</Btn>
          <Btn kind="primary" disabled={!canSave || busy} onClick={save}>{busy ? "Saving…" : isTemplate ? "Save template" : "Save and Print"}</Btn>
        </div>
      </div>
      {error && <div role="alert" style={{ fontFamily: FF.body, fontSize: 13.5, color: T.redLiftHi, border: `1px solid ${T.redLiftLine}`, borderRadius: 8, padding: "8px 12px", marginBottom: 12 }}>{error}</div>}
      {unnamedFee && <div style={{ ...hintStyle, color: T.amber, marginBottom: 10 }}>Every fee and credit needs a name before saving.</div>}
      {isTemplate ? (
        <div style={{ maxWidth: 900 }}>{left}</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(360px, 1fr)", gap: 20, alignItems: "start" }}>
          {left}
          <aside aria-label="Live summary" style={{ position: "sticky", top: 12, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 12, padding: 14, maxHeight: "calc(100vh - 24px)", overflowY: "auto" }}>
            <QuoteSummary program={inp.program} results={calc.results} checks={calc.checks} overrides={draft.overrides} onOverride={setOverride} />
          </aside>
        </div>
      )}
    </div>
  );
}

function FeeRow({ f, n, section, setFee, removeFee }) {
  const tag = `${section}, row ${n}`;
  return (
    <>
      <input aria-label={`Fee name, ${tag}`} type="text" autoComplete="off" maxLength={60} value={f.name} placeholder="Fee name" onChange={(e) => setFee(f.id, "name", e.target.value)} style={fieldStyle} />
      <select aria-label={`Section, ${tag}`} value={f.section} onChange={(e) => setFee(f.id, "section", e.target.value)} style={{ ...fieldStyle, colorScheme: "dark", padding: "8px 6px" }}>
        {FEE_SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <MoneyCell ariaLabel={`Amount, ${tag}`} cents={f.amount} onChange={(v) => setFee(f.id, "amount", v)} />
      <input aria-label={`Seller-paid, ${tag}`} type="checkbox" checked={!!f.sellerPaid} onChange={(e) => setFee(f.id, "sellerPaid", e.target.checked)} style={{ width: 16, height: 16, accentColor: T.green, justifySelf: "center" }} />
      <input aria-label={`Finance charge, ${tag}`} type="checkbox" checked={!!f.financeCharge} onChange={(e) => setFee(f.id, "financeCharge", e.target.checked)} style={{ width: 16, height: 16, accentColor: T.green, justifySelf: "center" }} />
      <Btn small kind="danger" onClick={() => removeFee(f.id)}>Remove</Btn>
    </>
  );
}
