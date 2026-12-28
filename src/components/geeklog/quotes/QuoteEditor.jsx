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
//
// Cash to Close defaults (quoteDefaults.js): the summary and the save both use
// applyAutoDefaults(draft), so a value marked auto (fees on a formula,
// insurance, taxes, interest days, tax reserve months) follows the price,
// state, county and closing date until it is typed over. "Use calculated"
// puts it back on auto.

import { useState, useMemo, useEffect } from "react";
import { T, FF } from "../gl2Tokens";
import { computeQuote } from "./quoteEngine";
import { QUOTE_PROGRAMS, FEE_SECTIONS, MIN_DOWN_PCT, USDA_TERM_YEARS, BUYDOWNS, vaFundingFeePct } from "./quoteConfig";
import { downPaymentOf } from "./quoteMath";
import { applyAutoDefaults, autoFeeAmount, countiesFor, countyFor, canWaiveEscrows, DEFAULT_COUNTY } from "./quoteDefaults";
import { ALL_STATES_LIST } from "../../../data/taxRates";
import { moneyWhole, money } from "./quoteFormat";
import { buildQuotePayload, buildTemplatePayload, newRowId, defaultFhaMip } from "./quoteRecord";
import { createQuote, createTemplate, updateTemplate } from "../../../utils/geeklogApi";
import { QuoteSummary } from "./QuoteSummary";
import { TextField, DateField, SelectField, MoneyField, MoneyCell, NumberField, CheckField, Btn, Section, grid, hintStyle, fieldStyle } from "./QuoteFields";

const NO_NAMES = "Do not enter customer names.";
const AUTO_LABELS = { insuranceMonthly: "insurance per month", taxMonthly: "taxes per month", interestDays: "days of interest", taxReserveMonths: "tax reserve months" };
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
  // Collapsed fee sections. Screen only: nothing collapsed by default, never saved.
  const [collapsed, setCollapsed] = useState({});

  const inp = draft.inputs;
  const setInput = (k, v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, [k]: v } }));
  const setLoc = (k, v) => setDraft((d) => ({ ...d, location: { ...d.location, [k]: v } }));
  const setTop = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const setOverride = (k, v) => setDraft((d) => {
    const o = { ...d.overrides };
    if (v === undefined) delete o[k]; else o[k] = v;
    return { ...d, overrides: o };
  });

  // What the summary shows and the save stores: the draft with auto values filled in.
  const eff = useMemo(() => applyAutoDefaults(draft), [draft]);
  const calc = useMemo(() => computeQuote(eff.inputs, eff.overrides, { quoteDate: eff.quoteDate }), [eff]);
  const auto = draft.auto || {};
  const effIn = eff.inputs;
  // Typing over an auto value keeps the typed value.
  const setAutoInput = (k, v) => setDraft((d) => ({ ...d, auto: { ...d.auto, [k]: false }, inputs: { ...d.inputs, [k]: v } }));
  const resetAuto = (k) => setDraft((d) => ({ ...d, auto: { ...d.auto, [k]: true } }));
  const autoHint = (k, label) => (auto[k]
    ? label
    : <button type="button" onClick={() => resetAuto(k)} aria-label={`Use calculated ${AUTO_LABELS[k]}`} style={linkBtn}>Use calculated</button>);
  const setState = (v) => setDraft((d) => {
    const list = countiesFor(v);
    return { ...d, location: { ...d.location, state: v, county: list ? (list.includes(DEFAULT_COUNTY) ? DEFAULT_COUNTY : list[0]) : "" } };
  });
  const pickProgram = (p) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, program: p, ...(p === "USDA" ? { termYears: USDA_TERM_YEARS } : {}) } }));
  const counties = countiesFor(draft.location.state);

  // Keep the FHA annual MIP factor on the HUD table until it is typed over.
  const mipDefault = inp.program === "FHA" ? defaultFhaMip(inp, calc.results.baseLoan) : null;
  useEffect(() => {
    if (inp.program === "FHA" && !mipTouched && mipDefault !== null && mipDefault !== inp.fhaAnnualMipPct) setInput("fhaAnnualMipPct", mipDefault);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mipDefault, inp.program, mipTouched]);

  // Fees and credits.
  const setFee = (id, k, v) => setInput("fees", inp.fees.map((f) => (f.id === id ? { ...f, [k]: v } : f)));
  const setFeeAmount = (f, v) => setDraft((d) => ({
    ...d,
    feeTyped: f.auto ? { ...d.feeTyped, [f.id]: true } : d.feeTyped,
    inputs: { ...d.inputs, fees: d.inputs.fees.map((x) => (x.id === f.id ? { ...x, amount: v } : x)) },
  }));
  const resetFee = (f) => setDraft((d) => ({ ...d, feeTyped: { ...d.feeTyped, [f.id]: false } }));
  // A line number in another series moves the fee to that series.
  const setFeeLine = (f, v) => {
    const line = v.replace(/\D/g, "").slice(0, 4);
    const n = Number(line);
    const sec = FEE_SECTIONS.find((s) => n >= s.first && n <= s.last);
    setInput("fees", inp.fees.map((x) => (x.id === f.id ? { ...x, line, section: sec ? sec.id : x.section } : x)));
  };
  const addFee = (section) => {
    const s = FEE_SECTIONS.find((x) => x.id === section);
    setInput("fees", [...inp.fees, { id: newRowId("f"), line: String(s.first), name: "", section, amount: 0, sellerPaid: false, financeCharge: false }]);
  };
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
        const payload = buildTemplatePayload(templateName, eff);
        const rec = template ? await updateTemplate(template.id, payload) : await createTemplate(payload);
        onSavedTemplate(rec);
      } else {
        const rec = await createQuote(buildQuotePayload(eff, calc.results));
        onSavedQuote(rec, customer);
      }
    } catch (e) {
      setError(`Not saved, nothing printed: ${e.message || "error"}`);
      setBusy(false);
    }
  };

  const upfront = inp.program !== "Conventional" && !(inp.program === "VA" && inp.vaExempt);
  // Down payment: two linked fields. The one typed last stays fixed when the
  // price changes; the other follows (downPaymentOf).
  const dp = downPaymentOf(effIn);
  const dpPctShown = Math.round(dp.downPct * 1000) / 1000;
  const setDownPct = (v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, downPaymentMode: "pct", downPaymentPct: v } }));
  const setDownAmount = (v) => setDraft((d) => {
    const next = { ...d.inputs, downPaymentMode: "amount", downPaymentAmount: v };
    return { ...d, inputs: { ...next, downPaymentPct: Math.round(downPaymentOf(next).downPct * 1000) / 1000 } };
  });
  const vaPct = inp.program === "VA" ? vaFundingFeePct({ vaUse: inp.vaUse, vaExempt: inp.vaExempt, downPaymentPct: dp.downPct }) : null;
  const bd = BUYDOWNS[inp.buydown] || null;
  const r = calc.results;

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
          <SelectField label="Estimated closing state" value={draft.location.state} onChange={setState} options={ALL_STATES_LIST.map(([code, name]) => ({ value: code, label: name }))} />
          {counties
            ? <SelectField label="County" value={countyFor(draft.location)} onChange={(v) => setLoc("county", v)} options={counties.map((c) => ({ value: c, label: c }))} />
            : <TextField label="County" value={draft.location.county} onChange={(v) => setLoc("county", v)} />}
          {!isTemplate && <TextField label="City" value={draft.location.city} onChange={(v) => setLoc("city", v)} />}
          {!isTemplate && <TextField label="ZIP" value={draft.location.zip} maxLength={5} onChange={(v) => setLoc("zip", v.replace(/\D/g, ""))} />}
        </div>
        <div style={hintStyle}>State and county set the property tax rate, the tax reserve months, title insurance and state taxes, as in the Cash to Close tool.</div>
        {!isTemplate && (
          <div style={{ ...grid(3), marginTop: 10 }}>
            <DateField label="Quote date" value={draft.quoteDate} onChange={(v) => setTop("quoteDate", v)} />
            <DateField label="Good through" value={draft.goodThrough} onChange={(v) => setTop("goodThrough", v)} />
            <DateField label="Estimated closing date" value={draft.closingDate} onChange={(v) => setTop("closingDate", v)} />
          </div>
        )}
      </Section>

      <Section title="Loan">
        <div role="group" aria-label="Loan program" style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          {QUOTE_PROGRAMS.map((p) => (
            <button key={p} type="button" aria-pressed={inp.program === p} onClick={() => pickProgram(p)} style={programBtn(inp.program === p)}>{p}</button>
          ))}
        </div>
        <div style={grid(4)}>
          <SelectField label="Term" value={String(inp.termYears)} onChange={(v) => setInput("termYears", Number(v))} options={inp.program === "USDA" ? TERMS.filter((t) => t.value === String(USDA_TERM_YEARS)) : TERMS} />
          {!isTemplate && <NumberField label="Rate (%)" value={inp.ratePct} max={25} onChange={(v) => setInput("ratePct", v)} />}
          {!isTemplate && <NumberField label="Discount points (%)" value={inp.pointsPct} min={-10} max={10} onChange={(v) => setInput("pointsPct", v)} />}
          {!isTemplate && <MoneyField label="Sales price" cents={inp.salesPrice} onChange={(v) => setInput("salesPrice", v)} />}
          <NumberField label="Down payment (%)" value={isTemplate ? inp.downPaymentPct : dpPctShown} max={100} onChange={setDownPct} hint={`${inp.program} minimum ${MIN_DOWN_PCT[inp.program]}%`} />
          {!isTemplate && <MoneyField label="Down payment ($)" cents={dp.down} onChange={setDownAmount} hint={inp.downPaymentMode === "amount" ? "Stays fixed if the price changes" : "Follows the percent"} />}
          {inp.program === "FHA" && <NumberField label="Annual MIP (%)" value={inp.fhaAnnualMipPct} max={5} onChange={(v) => { setMipTouched(true); setInput("fhaAnnualMipPct", v); }} hint={mipTouched && mipDefault !== null && mipDefault !== inp.fhaAnnualMipPct ? `HUD table: ${mipDefault}%` : "From the HUD table"} />}
          {inp.program === "Conventional" && <NumberField label="MI factor (annual %)" value={inp.convMiFactorPct} max={5} onChange={(v) => setInput("convMiFactorPct", v)} hint="From the MI quote" />}
          {inp.program === "VA" && <SelectField label="VA use" value={inp.vaUse} onChange={(v) => setInput("vaUse", v)} options={[{ value: "first", label: "First use" }, { value: "subsequent", label: "Later use" }]} />}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10 }}>
          {inp.program === "VA" && <CheckField label="Funding fee exempt" checked={inp.vaExempt} onChange={(v) => setInput("vaExempt", v)} />}
          {upfront && <CheckField label="Finance the upfront fee" checked={inp.financeUpfront !== false} onChange={(v) => setInput("financeUpfront", v)} />}
          {vaPct !== null && <span style={hintStyle}>Funding fee {vaPct}%</span>}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
          <div role="group" aria-label="Temporary buydown" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontFamily: FF.body, fontSize: 12, fontWeight: 600, color: T.dim, marginRight: 4 }}>Temporary buydown</span>
            {[["none", "None"], ["2-1", "2-1"], ["3-2-1", "3-2-1"]].map(([v, label]) => (
              <button key={v} type="button" aria-pressed={(inp.buydown || "none") === v} onClick={() => setInput("buydown", v)} style={{ ...programBtn((inp.buydown || "none") === v), flex: "none", padding: "6px 12px", fontSize: 13 }}>{label}</button>
            ))}
          </div>
          {bd && (
            <div role="group" aria-label="Buydown paid by" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span style={{ fontFamily: FF.body, fontSize: 12, fontWeight: 600, color: T.dim, marginRight: 4 }}>Paid by</span>
              {[["seller", "Seller"], ["buyer", "Buyer"]].map(([v, label]) => (
                <button key={v} type="button" aria-pressed={(inp.buydownPaidBy || "seller") === v} onClick={() => setInput("buydownPaidBy", v)} style={{ ...programBtn((inp.buydownPaidBy || "seller") === v), flex: "none", padding: "6px 12px", fontSize: 13 }}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {bd && !isTemplate && (
          <div style={hintStyle}>
            {bd.label}: {money(r.buydownCost)} on line {r.buydownLine}.{" "}
            {(inp.buydownPaidBy || "seller") === "seller" ? "Seller-paid: added to the seller credit (line L) and counted toward the IPC limit." : "Buyer-paid: added to cash to close and counted in the APR."}
          </div>
        )}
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

      <Section title={isTemplate ? "Escrow months" : "Monthly costs, prepaids and escrow"}
        aside={isTemplate ? null : <span aria-label="Subtotal, prepaids and escrow" style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(r.prepaidsSubtotal)}</span>}>
        {!isTemplate && (
          <div style={{ ...grid(4), marginBottom: 10 }}>
            <MoneyField label="Insurance per month" cents={effIn.insuranceMonthly} onChange={(v) => setAutoInput("insuranceMonthly", v)} hint={autoHint("insuranceMonthly", "0.35% of price a year")} />
            <MoneyField label="Taxes per month" cents={effIn.taxMonthly} onChange={(v) => setAutoInput("taxMonthly", v)} hint={autoHint("taxMonthly", "County tax rate")} />
            <MoneyField label="HOA per month" cents={inp.hoaMonthly} onChange={(v) => setInput("hoaMonthly", v)} />
            <NumberField label="Days of interest" value={effIn.interestDays} integer max={366} onChange={(v) => setAutoInput("interestDays", v)} hint={autoHint("interestDays", "Closing day to month end")} />
          </div>
        )}
        <div style={grid(4)}>
          <NumberField label="Insurance premium (months)" value={inp.insurancePrepaidMonths} integer max={36} onChange={(v) => setInput("insurancePrepaidMonths", v)} />
          <NumberField label="Insurance reserve (months)" value={effIn.insuranceReserveMonths} integer max={36} onChange={(v) => setInput("insuranceReserveMonths", v)} />
          <NumberField label="Taxes prepaid (months)" value={inp.taxPrepaidMonths} integer max={36} onChange={(v) => setInput("taxPrepaidMonths", v)} />
          <NumberField label="Tax reserve (months)" value={effIn.taxReserveMonths} integer max={36} onChange={(v) => setAutoInput("taxReserveMonths", v)} hint={autoHint("taxReserveMonths", "State schedule, closing month")} />
          {!isTemplate && <MoneyField label="Aggregate adjustment" cents={inp.aggregateAdjustment} allowNegative onChange={(v) => setInput("aggregateAdjustment", v)} />}
        </div>
        {canWaiveEscrows(inp) && (
          <div style={{ marginTop: 10 }}>
            <CheckField label="Waive escrows (Conventional, 20% or more down)" checked={!!draft.waiveEscrows} onChange={(v) => setTop("waiveEscrows", v)} />
          </div>
        )}
      </Section>

      <Section title="Fees" aside={<span style={{ ...hintStyle, marginTop: 0 }}>{NO_NAMES}</span>}>
        {FEE_SECTIONS.map((s) => {
          const rows = effIn.fees.filter((f) => f.section === s.id);
          const isCollapsed = !!collapsed[s.id];
          const bodyId = `fees-${s.id}`;
          const showBuydown = s.id === "1300" && bd && !isTemplate;
          return (
            <div key={s.id} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <button type="button" aria-expanded={!isCollapsed} aria-controls={bodyId} aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${s.label}`}
                    onClick={() => setCollapsed((c) => ({ ...c, [s.id]: !c[s.id] }))} style={collapseBtn}>{isCollapsed ? "+" : "−"}</button>
                  <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream }}>{s.label}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {!isTemplate && (
                    <span aria-label={`Subtotal, ${s.label}`} style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream, fontVariantNumeric: "tabular-nums" }}>
                      {money(r.sectionSubtotals[s.id] || 0)}
                    </span>
                  )}
                  <Btn small ariaLabel={`Add fee to ${s.label}`} onClick={() => { setCollapsed((c) => ({ ...c, [s.id]: false })); addFee(s.id); }}>Add fee</Btn>
                </div>
              </div>
              <div id={bodyId} hidden={isCollapsed}>
              {(rows.length > 0 || showBuydown) && (
                <div style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr) 150px 82px 92px auto", gap: 6, alignItems: "center" }}>
                  {["Line", "Fee name", "Amount", "Seller-paid", "Finance charge", ""].map((h) => (
                    <div key={h} aria-hidden="true" style={{ fontFamily: FF.body, fontSize: 11.5, fontWeight: 600, color: T.dim }}>{h}</div>
                  ))}
                  {rows.map((f, i) => (
                    <FeeRow key={f.id} f={f} n={i + 1} section={s.label} setFee={setFee} setFeeAmount={setFeeAmount} setFeeLine={setFeeLine} removeFee={removeFee}
                      typed={!!draft.feeTyped?.[f.id]} formula={inp.fees.find((x) => x.id === f.id)?.auto} onReset={resetFee} calculated={(k) => autoFeeAmount(k, draft)} />
                  ))}
                  {showBuydown && (
                    <>
                      <div style={{ ...fieldStyle, textAlign: "center", padding: "8px 4px", color: T.dim }}>{r.buydownLine}</div>
                      <div style={{ ...fieldStyle, color: T.dim }}>Temporary buydown ({inp.buydown})</div>
                      <div style={{ ...fieldStyle, textAlign: "right", color: T.dim, fontVariantNumeric: "tabular-nums" }}>{money(r.buydownCost)}</div>
                      <div style={{ ...hintStyle, marginTop: 0, textAlign: "center" }}>{(inp.buydownPaidBy || "seller") === "seller" ? "Yes" : "No"}</div>
                      <div style={{ ...hintStyle, marginTop: 0, textAlign: "center" }}>{(inp.buydownPaidBy || "seller") === "buyer" ? "Yes" : "No"}</div>
                      <div style={{ ...hintStyle, marginTop: 0 }}>Set under Loan</div>
                    </>
                  )}
                </div>
              )}
              </div>
            </div>
          );
        })}
        {!isTemplate && (
          <div style={{ display: "flex", justifyContent: "space-between", borderTop: `1px solid ${T.line}`, paddingTop: 8, fontFamily: FF.body, fontSize: 13.5, fontWeight: 800, color: T.cream }}>
            <span>Closing costs subtotal</span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{money(r.closingCostsSubtotal)}</span>
          </div>
        )}
      </Section>

      <Section title="Credits">
        {!isTemplate && <IpcBox program={inp.program} ipc={calc.limits.ipc} sellerCredit={r.lines.L} buydown={r.buydownSellerCredit || 0} />}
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

function FeeRow({ f, n, section, setFee, setFeeAmount, setFeeLine, removeFee, typed, formula, onReset, calculated }) {
  const tag = `${section}, row ${n}`;
  return (
    <>
      <input aria-label={`Line number, ${tag}`} type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={f.line || ""} onChange={(e) => setFeeLine(f, e.target.value)} style={{ ...fieldStyle, textAlign: "center", padding: "8px 4px" }} />
      <input aria-label={`Fee name, ${tag}`} type="text" autoComplete="off" maxLength={60} value={f.name} placeholder="Fee name" onChange={(e) => setFee(f.id, "name", e.target.value)} style={fieldStyle} />
      <div>
        <MoneyCell ariaLabel={`Amount, ${tag}`} cents={f.amount} onChange={(v) => setFeeAmount(f, v)} />
        {formula && (typed
          ? <button type="button" onClick={() => onReset(f)} aria-label={`Use calculated amount, ${tag}`} style={linkBtn}>Use calculated ({moneyWhole(calculated(formula))})</button>
          : <div style={{ ...hintStyle, marginTop: 2 }}>Calculated</div>)}
      </div>
      <input aria-label={`Seller-paid, ${tag}`} type="checkbox" checked={!!f.sellerPaid} onChange={(e) => setFee(f.id, "sellerPaid", e.target.checked)} style={{ width: 16, height: 16, accentColor: T.green, justifySelf: "center" }} />
      <input aria-label={`Finance charge, ${tag}`} type="checkbox" checked={!!f.financeCharge} onChange={(e) => setFee(f.id, "financeCharge", e.target.checked)} style={{ width: 16, height: 16, accentColor: T.green, justifySelf: "center" }} />
      <Btn small kind="danger" onClick={() => removeFee(f.id)}>Remove</Btn>
    </>
  );
}

// Interested party contribution limit for the program. Editor only: it does
// not print. Over the limit blocks saving (the engine adds the error), except
// VA, whose limit is an estimate.
function IpcBox({ program, ipc, sellerCredit, buydown }) {
  const over = ipc.over;
  const tone = over ? (ipc.blocks ? T.redLiftHi : T.amber) : T.green;
  return (
    <div role="status" aria-label="IPC limit" style={{ border: `1px solid ${over ? (ipc.blocks ? T.redLiftLine : T.amber) : T.greenWashLine}`, background: over ? T.redWash : T.greenWash, borderRadius: 10, padding: "10px 12px", marginBottom: 12, fontFamily: FF.body }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.cream }}>IPC limit ({program}): {ipc.pct}% {ipc.basis}</span>
        <span style={{ fontSize: 18, fontWeight: 800, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(ipc.limit)}</span>
      </div>
      <div style={{ fontSize: 12.5, color: tone, marginTop: 4 }}>
        {over
          ? `Seller credit ${money(sellerCredit)} is ${money(sellerCredit - ipc.limit)} over the limit.${ipc.blocks ? " Save and Print are blocked." : " VA limit is an estimate: check normal closing costs."}`
          : `Seller credit ${money(sellerCredit)}. Room left: ${money(ipc.limit - sellerCredit)}.`}
        {buydown > 0 && ` Includes the ${money(buydown)} seller-paid buydown.`}
      </div>
    </div>
  );
}

const collapseBtn = {
  width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0,
  background: T.bg1, border: `1px solid ${T.line}`, borderRadius: 6, color: T.cream, fontFamily: FF.body, fontSize: 15, fontWeight: 700, cursor: "pointer",
};

const linkBtn = { background: "none", border: "none", padding: 0, marginTop: 3, color: T.green, fontFamily: FF.body, fontSize: 12, textDecoration: "underline", cursor: "pointer", textAlign: "left" };

function programBtn(active) {
  return {
    flex: 1, padding: "9px 10px", borderRadius: 8, cursor: "pointer", fontFamily: FF.body, fontSize: 14, fontWeight: 700,
    border: `1px solid ${active ? T.green : T.line}`, background: active ? T.greenWash : T.bg1, color: active ? T.cream : T.dim,
  };
}
