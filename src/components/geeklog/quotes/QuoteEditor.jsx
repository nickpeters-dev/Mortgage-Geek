// Quote editor: inputs on the left, the live summary on the right.
//
// mode "quote":    Save and Print saves the quote (the server assigns its
//                  number), then the parent opens the saved record and prints
//                  it from the stored results. A failed save shows the error
//                  and nothing prints.
// mode "template": only the fields a template keeps are shown and saved.
//
// Customer Name and street address are held in their own state here, never in
// the draft, and are handed to the parent only in memory for printing.
//
// Cash to Close defaults (quoteDefaults.js): the summary and the save both use
// applyAutoDefaults(draft), so a value marked auto (fees on a formula,
// insurance, taxes, interest days, tax reserve months) follows the price,
// state, county and closing date until it is typed over. "Use calculated"
// puts it back on auto.

import { useState, useMemo, useEffect, useRef } from "react";
import { T, FF } from "../gl2Tokens";
import { computeQuote } from "./quoteEngine";
import { QUOTE_PROGRAMS, PROGRAM_RATES, FEE_SECTIONS, MIN_DOWN_PCT, USDA_TERM_YEARS, BUYDOWNS, PREPAID_LINES as PL, upfrontLabel, upfrontLine, monthlyMiLabel, vaFundingFeePct } from "./quoteConfig";
import { downPaymentOf } from "./quoteMath";
import { applyAutoDefaults, autoFeeAmount, countiesFor, countyFor, canWaiveEscrows, DEFAULT_COUNTY } from "./quoteDefaults";
import { ALL_STATES_LIST } from "../../../data/taxRates";
import { moneyWhole, money, pct } from "./quoteFormat";
import { buildQuotePayload, buildTemplatePayload, newRowId, defaultFhaMip } from "./quoteRecord";
import { createQuote, createTemplate, updateTemplate } from "../../../utils/geeklogApi";
import { QuoteSummary } from "./QuoteSummary";
import { applySubdivision, subdivisionTaxOf } from "./subdivisions";
import { TextField, DateField, SelectField, MoneyField, MoneyCell, NumberField, NumberCell, CheckField, Btn, Section, grid, hintStyle, fieldStyle } from "./QuoteFields";

const NO_NAMES = "Do not enter customer names.";
const AUTO_LABELS = { insuranceMonthly: "insurance per month", taxMonthly: "taxes per month", interestDays: "days of interest", taxReserveMonths: "tax reserve months" };
// Fee sections in worksheet order; 900 and 1000 are the calculated prepaids.
const SECTION_ORDER = ["800", "900", "1000", "1100", "1200", "1300"];
const PREPAID_TITLES = { 900: "900. Items Required by Lender to Be Paid in Advance", 1000: "1000. Reserves Deposited with Lender" };
const TERMS = [30, 25, 20, 15, 10].map((y) => ({ value: String(y), label: `${y} years` }));

export function QuoteEditor({ initialDraft, mode = "quote", template = null, keepFactors = false, subdivisions = [], heading, onCancel, onSavedQuote, onSavedTemplate }) {
  const isTemplate = mode === "template";
  const [draft, setDraft] = useState(initialDraft);
  const [customer, setCustomer] = useState({ name: "", street: "" });
  const [templateName, setTemplateName] = useState(template?.name || "");
  // A duplicated quote or a template keeps the factor it was saved with.
  const [miTouched, setMiTouched] = useState(keepFactors);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Collapsed fee sections. Screen only: nothing collapsed by default, never saved.
  const [collapsed, setCollapsed] = useState({});
  // Seller-paid items (fees, buydown, points) already taken off the seller
  // credit lump. Set when the editor opens and on each Max seller credit
  // click; a change since then lights the button. Screen only, never saved.
  const [sellerPaidApplied, setSellerPaidApplied] = useState(null);

  const inp = draft.inputs;
  const setInput = (k, v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, [k]: v } }));
  const setLoc = (k, v) => setDraft((d) => ({ ...d, location: { ...d.location, [k]: v } }));
  const setTop = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  // A new closing date recalculates the values that depend on it (days of
  // interest, tax reserve months), even if they were typed over or the quote
  // was duplicated (owner, 2026-12-31).
  const setClosingDate = (v) => setDraft((d) => ({ ...d, closingDate: v, auto: { ...d.auto, interestDays: true, taxReserveMonths: true } }));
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
    : <button type="button" onClick={() => resetAuto(k)} aria-label={`Use calculated ${AUTO_LABELS[k]}`} style={linkBtn}>Use Calculated</button>);
  const setState = (v) => setDraft((d) => {
    const list = countiesFor(v);
    return { ...d, location: { ...d.location, state: v, county: list ? (list.includes(DEFAULT_COUNTY) ? DEFAULT_COUNTY : list[0]) : "" } };
  });
  const pickProgram = (p) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, program: p, ...(p === "USDA" ? { termYears: USDA_TERM_YEARS } : {}) } }));
  const counties = countiesFor(draft.location.state);
  // Subdivision: picking one fills the location, HOA dues and the HOA rows in
  // 1300; picking another, or None, replaces them (subdivisions.js).
  const subName = draft.location.subdivision || "";
  const subOptions = [{ value: "", label: "None" }, ...subdivisions.map((x) => ({ value: x.id, label: x.name }))];
  const subMatch = subdivisions.find((x) => x.name === subName);
  const subValue = subMatch ? subMatch.id : subName ? "__saved" : "";
  // A saved quote reopened with its subdivision picks up the subdivision's
  // tax rate again (it is editor state, not saved).
  useEffect(() => {
    if (subMatch && draft.subdivisionTax === undefined) setDraft((d) => ({ ...d, subdivisionTax: subdivisionTaxOf(subMatch) }));
  }, [subMatch, draft.subdivisionTax]);
  const pickSubdivision = (id) => { if (id !== "__saved") setDraft((d) => applySubdivision(d, subdivisions.find((x) => x.id === id) || null, newRowId)); };

  // Mortgage insurance factor, from the public calculator's tables (FHA: the
  // HUD table by term, loan and down payment; Conventional: the PMI tiers by
  // down payment), until it is typed over. A new program, term or down
  // payment puts it back on the table, even on a duplicated quote (owner,
  // 2026-12-31). USDA's annual fee is fixed; VA has none.
  const miKey = inp.program === "FHA" ? "fhaAnnualMipPct" : inp.program === "Conventional" ? "convMiFactorPct" : null;
  const dpForMi = Math.round(downPaymentOf(effIn).downPct * 1000) / 1000;
  const miDefault = inp.program === "FHA" ? defaultFhaMip(inp, calc.results.baseLoan)
    : inp.program === "Conventional" ? PROGRAM_RATES.Conventional.miFactorPct({ downPaymentPct: dpForMi }) : null;
  const miRearm = `${inp.program}|${inp.termYears}|${dpForMi}`;
  const lastRearm = useRef(miRearm);
  useEffect(() => {
    if (lastRearm.current !== miRearm) { lastRearm.current = miRearm; setMiTouched(false); }
  }, [miRearm]);
  useEffect(() => {
    if (miKey && !miTouched && miDefault !== null && miDefault !== inp[miKey]) setInput(miKey, miDefault);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [miDefault, miKey, miTouched]);
  const st = draft.subdivisionTax;
  const taxBasis = st && st.taxRatePct > 0
    ? `${subName}: ${st.assessmentRatioPct}% assessed x ${st.taxRatePct.toFixed(6)}%, 1/12 a month`
    : "County tax rate, 1/12 a month";
  const setMiFactor = (v) => { if (miKey) { setMiTouched(true); setInput(miKey, v); } };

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
  const addCredit = () => setInput("customCredits", [...inp.customCredits, { id: newRowId("c"), name: "", amount: 0, kind: "lender" }]);
  const removeCredit = (id) => setInput("customCredits", inp.customCredits.filter((c) => c.id !== id));

  const unnamedFee = inp.fees.some((f) => !f.name.trim()) || inp.customCredits.some((c) => !c.name.trim());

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
  const toggle = (id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));
  // Max seller credit (one button, two jobs): take seller-paid items marked
  // since the last click off the lump, so the seller's total stays the same,
  // and hold the lump to the most the costs and the IPC limit allow.
  const sellerPaidNow = (r.sellerPaidFees || 0) + (r.sellerPaidPoints || 0);
  useEffect(() => { if (sellerPaidApplied === null) setSellerPaidApplied(sellerPaidNow); }, [sellerPaidApplied, sellerPaidNow]);
  const paidDelta = sellerPaidApplied === null ? 0 : sellerPaidNow - sellerPaidApplied;
  const lump = int0(inp.sellerCredit);
  // Seller credit on the purchase agreement (owner, 2026-12-31): when set, it
  // caps all seller money (line L), so the lump can be at most the contract
  // amount less the seller-paid items. The engine's caps (closing costs and
  // the IPC limit) still apply. Editor only: saved, never printed.
  const contract = int0(inp.contractSellerCredit);
  const contractRoom = contract > 0 ? contract - sellerPaidNow : Infinity;
  const maxAllowed = Math.max(0, Math.min(r.maxSellerCredit, contractRoom));
  const overContract = contract > 0 && r.lines.L > contract;
  const overMax = lump > maxAllowed;
  const maxNeeded = overMax || (paidDelta > 0 && lump > 0) || paidDelta < 0;
  const maxTarget = Math.max(0, Math.min(lump - paidDelta, maxAllowed));
  // A lit Max seller credit button blocks Save and Print: click it first (owner, 2026-12-31).
  const canSave = isTemplate ? !!templateName.trim() && !unnamedFee : calc.checks.canSave && !unnamedFee && !maxNeeded;
  const applyMaxSellerCredit = () => {
    setInput("sellerCredit", maxNeeded ? maxTarget : maxAllowed);
    setSellerPaidApplied(sellerPaidNow);
  };
  // A seller credit typed by hand is the lump after the seller-paid items
  // marked so far: only items marked after it light the button.
  const typeSellerCredit = (v) => { setInput("sellerCredit", v); setSellerPaidApplied(sellerPaidNow); };
  const maxWhy = paidDelta > 0 && lump > 0
    ? `Seller-paid items changed by ${money(paidDelta)}. Click Max Seller Credit to take them off the seller credit (${money(maxTarget)}), so the seller's total stays the same.`
    : paidDelta < 0
      ? `Seller-paid items went down by ${money(-paidDelta)}. Click Max Seller Credit to put them back on the seller credit (${money(maxTarget)}).`
      : overMax
        ? contract > 0 && contractRoom <= r.maxSellerCredit
          ? `Over the purchase agreement: the seller pays ${money(contract)} in all, so the seller credit can be at most ${money(maxAllowed)} after ${money(sellerPaidNow)} of seller-paid items. Click Max Seller Credit.`
          : `Too much credit: the most the seller credit can be is ${money(maxAllowed)} (closing costs, prepaids and points the credits can pay, and the IPC limit). Click Max Seller Credit.`
        : `Most allowed: ${money(maxAllowed)}${contract > 0 ? " (purchase agreement, closing costs and IPC limit)" : ""}. The button sets the seller credit to it. Line L adds seller-paid fees, buydown and points to the seller credit.`;
  // Lender credit (802b): two linked fields, as the down payment.
  const lcPctShown = Math.round((r.lenderCreditPct || 0) * 1000) / 1000;
  const setLenderCreditPct = (v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, lenderCreditMode: "pct", lenderCreditPct: v } }));
  const setLenderCreditAmount = (v) => setDraft((d) => ({ ...d, inputs: { ...d.inputs, lenderCreditMode: "amount", lenderCredit: v } }));
  // Section subtotals for 900 (with the upfront fee, as Encompass) and 1000.
  const upfrontAmountShown = r.upfrontMi > 0;
  const s900 = r.prepaidInterest + r.insurancePrepaid + r.taxPrepaid + r.upfrontMi;
  const s1000 = r.insuranceReserve + r.taxReserve + r.aggregateAdjustment;

  const left = (
    <div>
      {isTemplate && (
        <Section title="Template">
          <TextField label="Template Name" value={templateName} onChange={setTemplateName} hint={NO_NAMES} />
          <div style={hintStyle}>A template keeps state and county, the program setup, down payment, fees, escrow months and credits. It never keeps a price, rate, points, dates or results.</div>
        </Section>
      )}

      {!isTemplate && (
        <Section title="Subdivision">
          <div style={grid(2)}>
            <SelectField label="New Construction Subdivision" value={subValue} onChange={pickSubdivision}
              options={subName && !subMatch ? [...subOptions, { value: "__saved", label: `${subName} (saved name)` }] : subOptions} />
            <div style={{ ...hintStyle, alignSelf: "center" }}>
              {subName
                ? `Filled in: the city, state, county and ZIP, HOA dues of ${money(inp.hoaMonthly)} a month, and the HOA charges in section 1300. Any of them can still be changed.`
                : subdivisions.length ? "Fills in the location, the HOA dues and the HOA charges at closing. Set them up on the Subdivisions tab." : "Set up subdivisions on the Subdivisions tab."}
            </div>
          </div>
        </Section>
      )}

      {!isTemplate && (
        <Section title="Customer">
          <div style={grid(2)}>
            <TextField label="Customer Name" value={customer.name} onChange={(v) => setCustomer((c) => ({ ...c, name: v }))} hint="Prints on the PDF. Not saved." maxLength={80} />
            <TextField label="Street Address" value={customer.street} onChange={(v) => setCustomer((c) => ({ ...c, street: v }))} hint="Prints on the PDF. Not saved." maxLength={100} />
          </div>
        </Section>
      )}

      <Section title={isTemplate ? "Location" : "Property and Dates"}>
        <div style={grid(4)}>
          <SelectField label="Estimated Closing State" value={draft.location.state} onChange={setState} options={ALL_STATES_LIST.map(([code, name]) => ({ value: code, label: name }))} />
          {counties
            ? <SelectField label="County" value={countyFor(draft.location)} onChange={(v) => setLoc("county", v)} options={counties.map((c) => ({ value: c, label: c }))} />
            : <TextField label="County" value={draft.location.county} onChange={(v) => setLoc("county", v)} />}
          {!isTemplate && <TextField label="City" value={draft.location.city} onChange={(v) => setLoc("city", v)} />}
          {!isTemplate && <TextField label="ZIP" value={draft.location.zip} maxLength={5} onChange={(v) => setLoc("zip", v.replace(/\D/g, ""))} />}
        </div>
        <div style={hintStyle}>State and county set the property tax rate, the tax reserve months, title insurance and state taxes, as in the Cash to Close tool.</div>
        {!isTemplate && (
          <div style={{ ...grid(3), marginTop: 10 }}>
            <DateField label="Quote Date" value={draft.quoteDate} onChange={(v) => setTop("quoteDate", v)} />
            <DateField label="Good Through" value={draft.goodThrough} onChange={(v) => setTop("goodThrough", v)} />
            <DateField label="Estimated Closing Date" value={draft.closingDate} onChange={setClosingDate} />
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
          {!isTemplate && <NumberField label="Rate (%)" value={inp.ratePct} max={25} decimals={3} onChange={(v) => setInput("ratePct", v)} />}
          {!isTemplate && <MoneyField label="Sales Price" cents={inp.salesPrice} onChange={(v) => setInput("salesPrice", v)} />}
          <NumberField label="Down Payment (%)" value={isTemplate ? inp.downPaymentPct : dpPctShown} max={100} decimals={2} onChange={setDownPct} hint={`${inp.program} minimum ${MIN_DOWN_PCT[inp.program]}%`} />
          {!isTemplate && <MoneyField label="Down Payment ($)" cents={dp.down} onChange={setDownAmount} hint={inp.downPaymentMode === "amount" ? "Stays fixed if the price changes" : "Follows the percent"} />}
          {inp.program === "VA" && <SelectField label="VA Use" value={inp.vaUse} onChange={(v) => setInput("vaUse", v)} options={[{ value: "first", label: "First Use" }, { value: "subsequent", label: "Later Use" }]} />}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10 }}>
          {inp.program === "VA" && <CheckField label="Funding Fee Exempt" checked={inp.vaExempt} onChange={(v) => setInput("vaExempt", v)} />}
          {upfront && <CheckField label="Finance the Upfront Fee" checked={inp.financeUpfront !== false} onChange={(v) => setInput("financeUpfront", v)} />}
          {vaPct !== null && <span style={hintStyle}>Funding fee {vaPct}%</span>}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
          <div role="group" aria-label="Temporary Buydown" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontFamily: FF.body, fontSize: 12, fontWeight: 600, color: T.dim, marginRight: 4 }}>Temporary Buydown</span>
            {[["none", "None"], ["2-1", "2-1"], ["3-2-1", "3-2-1"]].map(([v, label]) => (
              <button key={v} type="button" aria-pressed={(inp.buydown || "none") === v} onClick={() => setInput("buydown", v)} style={{ ...programBtn((inp.buydown || "none") === v), flex: "none", padding: "6px 12px", fontSize: 13 }}>{label}</button>
            ))}
          </div>
          {bd && (
            <div role="group" aria-label="Buydown Paid By" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span style={{ fontFamily: FF.body, fontSize: 12, fontWeight: 600, color: T.dim, marginRight: 4 }}>Paid By</span>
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

      <Section title="Monthly Payment">
        <div role="group" aria-label="Monthly payment" style={payGrid}>
          {!isTemplate && <PayRow label="First Mortgage (P&I)" amount={r.pi} input={<span style={readOnlyRate}>{pct(Number(inp.ratePct) || 0)}, {inp.termYears} years</span>} />}
          {!isTemplate && <PayRow label="Homeowners Insurance" amount={null}
            input={<MoneyCell ariaLabel="Insurance per month" cents={effIn.insuranceMonthly} onChange={(v) => setAutoInput("insuranceMonthly", v)} />}
            hint={autoHint("insuranceMonthly", "0.35% of the price a year")} />}
          {!isTemplate && <PayRow label="Property Taxes" amount={null}
            input={<MoneyCell ariaLabel="Taxes per month" cents={effIn.taxMonthly} onChange={(v) => setAutoInput("taxMonthly", v)} />}
            hint={autoHint("taxMonthly", taxBasis)} />}
          {(miKey || inp.program === "USDA") && (
            <PayRow label={monthlyMiLabel(inp.program)} amount={isTemplate ? null : r.monthlyMi}
              input={<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {miKey
                  ? <NumberCell ariaLabel="Mortgage insurance (annual %)" value={inp[miKey]} max={5} decimals={2} onChange={setMiFactor} style={{ width: 80 }} />
                  : <span style={readOnlyRate}>{PROGRAM_RATES.USDA.annualFeePct.toFixed(2)}</span>}
                <span style={atStyle}>% a year</span>
              </div>}
              hint={!miKey ? "Fixed annual fee" : miTouched && miDefault !== null && miDefault !== inp[miKey]
                ? <button type="button" onClick={() => setMiTouched(false)} aria-label="Use calculated mortgage insurance" style={linkBtn}>Use Calculated ({miDefault}%)</button>
                : inp.program === "FHA" ? "HUD table: term, loan and down payment" : "By down payment; type the MI quote's factor"} />
          )}
          {!isTemplate && <PayRow label="HOA Dues" amount={null} input={<MoneyCell ariaLabel="HOA Dues per Month" cents={inp.hoaMonthly} onChange={(v) => setInput("hoaMonthly", v)} />} />}
          {!isTemplate && <PayRow label="Total" amount={r.monthlyPayment} strong />}
        </div>
      </Section>

      {!isTemplate && (
        <Section title="Other Amounts">
          <div style={grid(4)}>
            <MoneyField label="B. Improvements and Repairs" cents={inp.improvements} onChange={(v) => setInput("improvements", v)} />
            <MoneyField label="C. Land" cents={inp.land} onChange={(v) => setInput("land", v)} />
            <MoneyField label="E. Debts Paid Off" cents={inp.debtsPaidOff} onChange={(v) => setInput("debtsPaidOff", v)} />
            <MoneyField label="J. Other New Loans" cents={inp.otherNewLoans} onChange={(v) => setInput("otherNewLoans", v)} />
          </div>
        </Section>
      )}

      <Section title="Fees" aside={<span style={{ ...hintStyle, marginTop: 0 }}>{NO_NAMES}</span>}>
        {SECTION_ORDER.map((id) => {
          if (id === "900" || id === "1000") {
            const label = id === "900" ? PREPAID_TITLES["900"] : PREPAID_TITLES["1000"];
            const subtotal = id === "900" ? s900 : s1000;
            return (
              <FeeSection key={id} id={id} label={label} subtotal={isTemplate ? null : subtotal} collapsed={!!collapsed[id]} onToggle={() => toggle(id)}>
                <div style={prepaidGrid}>
                  {id === "900" ? (
                    <>
                      {!isTemplate && (
                        <PrepaidRow line={PL.perDiem} label="Daily Interest Charges" amount={r.prepaidInterest}
                          qty={<><NumberCell ariaLabel="Days of interest" value={effIn.interestDays} integer max={366} onChange={(v) => setAutoInput("interestDays", v)} style={qtyStyle} /><span style={atStyle}>days @</span><span style={readOnlyRate}>{money(r.perDiem)}</span></>}
                          hint={autoHint("interestDays", "Closing day to month end")} />
                      )}
                      {!isTemplate && upfrontAmountShown && (
                        <PrepaidRow line={upfrontLine(inp.program)} label={upfrontLabel(inp.program)} amount={r.upfrontMi}
                          qty={<span style={atStyle}>{r.upfrontPct}% of the base loan</span>}
                          hint={r.upfrontMiFinanced > 0 ? `${money(r.upfrontMiFinanced)} financed into the loan${r.upfrontMiCash > 0 ? `, ${money(r.upfrontMiCash)} paid at closing` : ""}` : "Paid at Closing"} />
                      )}
                      <PrepaidRow line={PL.insurancePrepaid} label="Homeowners Insurance" amount={isTemplate ? null : r.insurancePrepaid}
                        qty={<><NumberCell ariaLabel="Insurance premium months" value={inp.insurancePrepaidMonths} integer max={36} onChange={(v) => setInput("insurancePrepaidMonths", v)} style={qtyStyle} /><span style={atStyle}>mths{isTemplate ? "" : " @"}</span>
                          {!isTemplate && <span style={readOnlyRate}>{money(effIn.insuranceMonthly)}</span>}</>} />
                      <PrepaidRow line={PL.taxPrepaid} label="Property Taxes" amount={isTemplate ? null : r.taxPrepaid}
                        qty={<><NumberCell ariaLabel="Taxes prepaid months" value={inp.taxPrepaidMonths} integer max={36} onChange={(v) => setInput("taxPrepaidMonths", v)} style={qtyStyle} /><span style={atStyle}>mths{isTemplate ? "" : " @"}</span>
                          {!isTemplate && <span style={readOnlyRate}>{money(effIn.taxMonthly)}</span>}</>} />
                    </>
                  ) : (
                    <>
                      <PrepaidRow line={PL.insuranceReserve} label="Homeowners Insurance" amount={isTemplate ? null : r.insuranceReserve}
                        qty={<><NumberCell ariaLabel="Insurance reserve months" value={effIn.insuranceReserveMonths} integer max={36} onChange={(v) => setInput("insuranceReserveMonths", v)} style={qtyStyle} /><span style={atStyle}>mths{isTemplate ? "" : " @"}</span>{!isTemplate && <span style={readOnlyRate}>{money(effIn.insuranceMonthly)}</span>}</>} />
                      <PrepaidRow line={PL.taxReserve} label="Property Taxes" amount={isTemplate ? null : r.taxReserve}
                        qty={<><NumberCell ariaLabel="Tax reserve months" value={effIn.taxReserveMonths} integer max={36} onChange={(v) => setAutoInput("taxReserveMonths", v)} style={qtyStyle} /><span style={atStyle}>mths{isTemplate ? "" : " @"}</span>{!isTemplate && <span style={readOnlyRate}>{money(effIn.taxMonthly)}</span>}</>}
                        hint={autoHint("taxReserveMonths", "State schedule, closing month")} />
                      {!isTemplate && (
                        <PrepaidRow line={PL.aggregateAdjustment} label="Aggregate Adjustment" amount={null}
                          qty={<div style={{ width: 150 }}><MoneyCell ariaLabel="Aggregate adjustment" cents={inp.aggregateAdjustment} allowNegative onChange={(v) => setInput("aggregateAdjustment", v)} /></div>} />
                      )}
                    </>
                  )}
                </div>
                {id === "1000" && canWaiveEscrows(inp) && (
                  <div style={{ marginTop: 8 }}>
                    <CheckField label="Waive Escrows (Conventional, 20% or More Down)" checked={!!draft.waiveEscrows} onChange={(v) => setTop("waiveEscrows", v)} />
                  </div>
                )}
                {id === "1000" && !isTemplate && <div style={hintStyle}>Monthly insurance and taxes are set under Monthly Payment.</div>}
              </FeeSection>
            );
          }
          const s = FEE_SECTIONS.find((x) => x.id === id);
          const rows = effIn.fees.filter((f) => f.section === s.id);
          const showBuydown = s.id === "1300" && bd && !isTemplate;
          return (
            <FeeSection key={s.id} id={s.id} label={s.label} subtotal={isTemplate ? null : r.sectionSubtotals[s.id] || 0} collapsed={!!collapsed[s.id]} onToggle={() => toggle(s.id)}
              action={<Btn small ariaLabel={`Add fee to ${s.label}`} onClick={() => { setCollapsed((c) => ({ ...c, [s.id]: false })); addFee(s.id); }}>Add Fee</Btn>}>
              {s.id === "800" && (
                <div role="group" aria-label="802. Your Credit or Points" style={pointsBox}>
                  <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 800, color: T.cream, marginBottom: 8 }}>802. Your Credit or Points</div>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 110px 150px 82px", gap: 6, alignItems: "center" }}>
                    <div aria-hidden="true" />
                    <div aria-hidden="true" style={pointsHead}>Percent</div>
                    <div aria-hidden="true" style={pointsHead}>Amount</div>
                    <div aria-hidden="true" style={{ ...pointsHead, textAlign: "center" }}>{isTemplate ? "" : "Seller-Paid"}</div>
                    <div style={pointsLabel}>(b) Origination Credit</div>
                    <NumberCell ariaLabel="Lender credit (%)" value={lcPctShown} max={10} onChange={setLenderCreditPct} />
                    <MoneyCell ariaLabel="Lender credit ($)" cents={r.lenderCredit} onChange={setLenderCreditAmount} />
                    <div aria-hidden="true" />
                    {!isTemplate && (
                      <>
                        <div style={pointsLabel}>(e) Discount Points</div>
                        <NumberCell ariaLabel="Discount points (%)" value={inp.pointsPct} min={-10} max={10} onChange={(v) => setInput("pointsPct", v)} />
                        <div aria-label="Discount points ($)" style={{ ...fieldStyle, textAlign: "right", color: T.dim, fontVariantNumeric: "tabular-nums" }}>{money(r.lines.G)}</div>
                        <input aria-label="Discount points seller-paid" type="checkbox" checked={!!inp.pointsSellerPaid} onChange={(e) => setInput("pointsSellerPaid", e.target.checked)}
                          style={{ width: 16, height: 16, accentColor: T.green, justifySelf: "center" }} />
                      </>
                    )}
                  </div>
                  <div style={hintStyle}>
                    Percent of the loan amount. Type either box; the {inp.lenderCreditMode === "pct" ? "percent" : "dollar amount"} you typed stays fixed.
                    {!isTemplate && " The credit goes on line M and the points on line G, not in this section's subtotal. Seller-paid points also go in line L and are left out of the APR."}
                  </div>
                </div>
              )}
              {(rows.length > 0 || showBuydown) && (
                <div style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr) 150px 82px 92px auto", gap: 6, alignItems: "center" }}>
                  {["Line", "Fee Name", "Amount", "Seller-Paid", "Finance Charge", ""].map((h) => (
                    <div key={h} aria-hidden="true" style={{ fontFamily: FF.body, fontSize: 11.5, fontWeight: 600, color: T.dim }}>{h}</div>
                  ))}
                  {rows.map((f, i) => (
                    <FeeRow key={f.id} f={f} n={i + 1} section={s.label} setFee={setFee} setFeeAmount={setFeeAmount} setFeeLine={setFeeLine} removeFee={removeFee}
                      typed={!!draft.feeTyped?.[f.id]} formula={inp.fees.find((x) => x.id === f.id)?.auto} onReset={resetFee} calculated={(k) => autoFeeAmount(k, draft)} />
                  ))}
                  {showBuydown && (
                    <>
                      <div style={{ ...fieldStyle, textAlign: "center", padding: "8px 4px", color: T.dim }}>{r.buydownLine}</div>
                      <div style={{ ...fieldStyle, color: T.dim }}>Temporary Buydown ({inp.buydown})</div>
                      <div style={{ ...fieldStyle, textAlign: "right", color: T.dim, fontVariantNumeric: "tabular-nums" }}>{money(r.buydownCost)}</div>
                      <div style={{ ...hintStyle, marginTop: 0, textAlign: "center" }}>{(inp.buydownPaidBy || "seller") === "seller" ? "Yes" : "No"}</div>
                      <div style={{ ...hintStyle, marginTop: 0, textAlign: "center" }}>{(inp.buydownPaidBy || "seller") === "buyer" ? "Yes" : "No"}</div>
                      <div style={{ ...hintStyle, marginTop: 0 }}>Set under Loan</div>
                    </>
                  )}
                </div>
              )}
            </FeeSection>
          );
        })}
        {!isTemplate && (
          <div style={{ borderTop: `1px solid ${T.line}`, paddingTop: 8, fontFamily: FF.body, fontSize: 13, color: T.dim }}>
            <TotalLine label="Fees (800, 1100 to 1300)" value={r.closingCostsSubtotal} />
            <TotalLine label="Prepaids and Escrow (900, 1000)" value={s900 + s1000} />
            <TotalLine label="Line F, Total Closing Costs" value={r.lines.F} strong />
          </div>
        )}
      </Section>

      <Section title="Credits">
        {!isTemplate && <IpcBox program={inp.program} ipc={calc.limits.ipc} sellerCredit={r.lines.L} buydown={r.buydownSellerCredit || 0} />}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", gap: 10, alignItems: "start" }}>
          <MoneyField label="Seller Credit (Other Costs)" cents={inp.sellerCredit} onChange={typeSellerCredit} />
          {!isTemplate && (
            <div style={{ paddingTop: 20 }}>
              <button type="button" onClick={applyMaxSellerCredit} aria-describedby="max-credit-why" data-attention={maxNeeded ? "true" : "false"} style={maxBtn(maxNeeded)}>Max Seller Credit</button>
            </div>
          )}
          <MoneyField label="Earnest Money" cents={inp.earnestMoney} onChange={(v) => setInput("earnestMoney", v)} />
        </div>
        {!isTemplate && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", gap: 10, alignItems: "start", marginTop: 10 }}>
            <MoneyField label="Seller Credit on Purchase Agreement" cents={inp.contractSellerCredit} onChange={(v) => setInput("contractSellerCredit", v)}
              hint={contract > 0 ? (overContract ? `Line L is ${money(r.lines.L - contract)} over the agreement.` : `Room left under the agreement: ${money(contract - r.lines.L)}.`) : "For this editor only: caps all seller money. Does not print."} />
          </div>
        )}
        {!isTemplate && (
          <div id="max-credit-why" style={{ ...hintStyle, ...(maxNeeded ? { color: T.amber, fontWeight: 700 } : {}) }}>{maxWhy}</div>
        )}
        {!isTemplate && (
          <div aria-label="Line L" style={{ ...hintStyle, color: T.cream }}>
            Line L {money(r.lines.L)} = seller credit {money(inp.sellerCredit)}
            {r.sellerPaidFees - (r.buydownSellerCredit || 0) > 0 && ` + seller-paid fees ${money(r.sellerPaidFees - (r.buydownSellerCredit || 0))}`}
            {(r.buydownSellerCredit || 0) > 0 && ` + buydown ${money(r.buydownSellerCredit)}`}
            {r.sellerPaidPoints > 0 && ` + seller-paid points ${money(r.sellerPaidPoints)}`}
          </div>
        )}
        <div style={hintStyle}>The lender credit is entered on line 802 (b){isTemplate ? "" : `: ${money(r.lenderCredit)}, in line M`}.</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "12px 0 6px" }}>
          <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream }}>Other Credits <span style={{ ...hintStyle, marginLeft: 8 }}>{NO_NAMES}</span></div>
          <Btn small onClick={addCredit}>Add Credit</Btn>
        </div>
        {inp.customCredits.map((c, i) => (
          <div key={c.id} style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr) 140px auto", gap: 6, marginBottom: 6 }}>
            <select aria-label={`Credit type, row ${i + 1}`} value={c.kind === "earnest" ? "earnest" : "lender"} onChange={(e) => setCredit(c.id, "kind", e.target.value)} style={{ ...fieldStyle, colorScheme: "dark" }}>
              <option value="lender">Lender Credit</option>
              <option value="earnest">Earnest Money</option>
            </select>
            <input aria-label={`Credit name, row ${i + 1}`} type="text" autoComplete="off" maxLength={60} value={c.name} placeholder="Credit Name" onChange={(e) => setCredit(c.id, "name", e.target.value)} style={fieldStyle} />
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
          <Btn kind="primary" disabled={!canSave || busy} onClick={save}>{busy ? "Saving…" : isTemplate ? "Save Template" : "Save and Print"}</Btn>
        </div>
      </div>
      {error && <div role="alert" style={{ fontFamily: FF.body, fontSize: 13.5, color: T.redLiftHi, border: `1px solid ${T.redLiftLine}`, borderRadius: 8, padding: "8px 12px", marginBottom: 12 }}>{error}</div>}
      {!isTemplate && maxNeeded && <div role="status" style={{ ...hintStyle, color: T.amber, fontWeight: 700, marginBottom: 10 }}>Click Max Seller Credit (under Credits) before saving.</div>}
      {unnamedFee && <div style={{ ...hintStyle, color: T.amber, marginBottom: 10 }}>Every fee and credit needs a name before saving.</div>}
      {isTemplate ? (
        <div style={{ maxWidth: 900 }}>{left}</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(360px, 1fr)", gap: 20, alignItems: "start" }}>
          {left}
          <aside aria-label="Live summary" style={{ position: "sticky", top: 12, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 12, padding: 14, maxHeight: "calc(100vh - 24px)", overflowY: "auto" }}>
            <QuoteSummary program={inp.program} ratePct={inp.ratePct} results={calc.results} checks={calc.checks} overrides={draft.overrides} onOverride={setOverride} />
          </aside>
        </div>
      )}
    </div>
  );
}

// One fee section. The collapse button stays at the top; the section total
// sits at the bottom, in a green box, while the section is open, and moves up
// beside the title when it is collapsed (owner, 2026-12-31).
function FeeSection({ id, label, subtotal, collapsed, onToggle, action, children }) {
  const bodyId = `fees-${id}`;
  const hasTotal = subtotal !== null && subtotal !== undefined;
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <button type="button" aria-expanded={!collapsed} aria-controls={bodyId} aria-label={`${collapsed ? "Expand" : "Collapse"} ${label}`}
            onClick={onToggle} style={collapseBtn}>{collapsed ? "+" : "\u2212"}</button>
          <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream }}>{label}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {hasTotal && collapsed && (
            <span aria-label={`Subtotal, ${label}`} style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(subtotal)}</span>
          )}
          {action}
        </div>
      </div>
      <div id={bodyId} hidden={collapsed}>
        {children}
        {hasTotal && !collapsed && (
          <div data-testid={`total-${id}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, padding: "7px 12px", border: `1.5px solid ${T.greenWashLine}`, background: T.greenWash, borderRadius: 8 }}>
            <span style={{ fontFamily: FF.body, fontSize: 12.5, fontWeight: 700, color: T.cream }}>Total, {label.replace(/^\d+\.\s*/, "")}</span>
            <span aria-label={`Subtotal, ${label}`} style={{ fontFamily: FF.body, fontSize: 14, fontWeight: 800, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(subtotal)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// One calculated prepaid or reserve line, laid out as Encompass: line, name,
// "months @ $ per month", amount.
function PrepaidRow({ line, label, qty, amount, hint }) {
  return (
    <>
      <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: 700, color: T.dim, fontVariantNumeric: "tabular-nums" }}>{line}</div>
      <div style={{ fontFamily: FF.body, fontSize: 13, color: T.cream, minWidth: 0 }}>
        {label}
        {hint && <div style={{ ...hintStyle, marginTop: 1 }}>{hint}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>{qty}</div>
      <div style={{ fontFamily: FF.body, fontSize: 13.5, fontWeight: 700, color: T.cream, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{amount === null ? "" : money(amount)}</div>
    </>
  );
}

// One row of the Monthly Payment section, stacked as Encompass: label, the
// input (or a read-only figure), and the monthly amount.
function PayRow({ label, input, amount, hint, strong }) {
  return (
    <>
      <div style={{ fontFamily: FF.body, fontSize: 13, fontWeight: strong ? 800 : 600, color: T.cream, minWidth: 0, ...(strong ? { borderTop: `1px solid ${T.line}`, paddingTop: 8 } : {}) }}>
        {label}
        {hint && <div style={{ ...hintStyle, marginTop: 1, fontWeight: 500 }}>{hint}</div>}
      </div>
      <div style={strong ? { borderTop: `1px solid ${T.line}`, paddingTop: 8, alignSelf: "stretch" } : {}}>{input}</div>
      <div style={{ fontFamily: FF.body, fontSize: strong ? 15 : 13.5, fontWeight: 800, color: T.cream, textAlign: "right", fontVariantNumeric: "tabular-nums", ...(strong ? { borderTop: `1px solid ${T.line}`, paddingTop: 8, alignSelf: "stretch" } : {}) }}>
        {amount === null || amount === undefined ? "" : money(amount)}
      </div>
    </>
  );
}

function TotalLine({ label, value, strong }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", ...(strong ? { fontSize: 13.5, fontWeight: 800, color: T.cream, borderTop: `1px solid ${T.line}`, marginTop: 4, paddingTop: 6 } : {}) }}>
      <span>{label}</span>
      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: strong ? 800 : 600, color: T.cream }}>{money(value)}</span>
    </div>
  );
}

const payGrid = { display: "grid", gridTemplateColumns: "minmax(0,1fr) 170px 110px", gap: "8px 10px", alignItems: "center", maxWidth: 560 };
const prepaidGrid = { display: "grid", gridTemplateColumns: "48px minmax(0,1fr) minmax(0,1.25fr) 110px", gap: "8px 8px", alignItems: "center" };
const qtyStyle = { width: 56, padding: "6px 8px" };
const atStyle = { fontFamily: FF.body, fontSize: 12.5, color: T.dim };
const readOnlyRate = { fontFamily: FF.body, fontSize: 13, color: T.dim, fontVariantNumeric: "tabular-nums" };
const pointsBox = { border: `1.5px solid ${T.greenWashLine}`, background: T.greenWash, borderRadius: 10, padding: "10px 12px", marginBottom: 10 };
const pointsHead = { fontFamily: FF.body, fontSize: 11.5, fontWeight: 600, color: T.dim, textAlign: "right" };
const pointsLabel = { fontFamily: FF.body, fontSize: 13, color: T.cream };

function FeeRow({ f, n, section, setFee, setFeeAmount, setFeeLine, removeFee, typed, formula, onReset, calculated }) {
  const tag = `${section}, row ${n}`;
  return (
    <>
      <input aria-label={`Line number, ${tag}`} type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={f.line || ""} onChange={(e) => setFeeLine(f, e.target.value)} style={{ ...fieldStyle, textAlign: "center", padding: "8px 4px" }} />
      <input aria-label={`Fee name, ${tag}`} type="text" autoComplete="off" maxLength={60} value={f.name} placeholder="Fee Name" onChange={(e) => setFee(f.id, "name", e.target.value)} style={fieldStyle} />
      <div>
        <MoneyCell ariaLabel={`Amount, ${tag}`} cents={f.amount} onChange={(v) => setFeeAmount(f, v)} />
        {formula && (typed
          ? <button type="button" onClick={() => onReset(f)} aria-label={`Use calculated amount, ${tag}`} style={linkBtn}>Use Calculated ({moneyWhole(calculated(formula))})</button>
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
  const used = ipc.used ?? sellerCredit;
  const lenderPart = ipc.lenderCredits || 0;
  const tone = over ? (ipc.blocks ? T.redLiftHi : T.amber) : T.green;
  const what = lenderPart > 0 ? `Line L (all seller money) ${money(sellerCredit)} + lender credits ${money(lenderPart)} = ${money(used)}` : `Line L (all seller money) ${money(sellerCredit)}`;
  return (
    <div role="status" aria-label="IPC limit" style={{ border: `1px solid ${over ? (ipc.blocks ? T.redLiftLine : T.amber) : T.greenWashLine}`, background: over ? T.redWash : T.greenWash, borderRadius: 10, padding: "10px 12px", marginBottom: 12, fontFamily: FF.body }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.cream }}>IPC Limit ({program}): {ipc.pct}% {ipc.basis}</span>
        <span style={{ fontSize: 18, fontWeight: 800, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(ipc.limit)}</span>
      </div>
      <div style={{ fontSize: 12.5, color: tone, marginTop: 4 }}>
        {over
          ? `${what} is ${money(used - ipc.limit)} over the limit.${ipc.blocks ? " Save and Print are blocked." : " VA limit is an estimate: check normal closing costs."}`
          : `${what}. Room left: ${money(ipc.limit - used)}.`}
        {buydown > 0 && ` Includes the ${money(buydown)} seller-paid buydown.`}
        {" Earnest money and the line 802 lender credit do not count."}
      </div>
    </div>
  );
}

const int0 = (v) => Math.round(Number(v) || 0);

function maxBtn(on) {
  return {
    fontFamily: FF.body, fontSize: 13, fontWeight: on ? 800 : 700, borderRadius: 8, padding: "8px 12px", cursor: "pointer", whiteSpace: "nowrap",
    border: `1.5px solid ${on ? T.amber : T.line}`, background: on ? T.amber : "none", color: on ? T.bg1 : T.cream,
  };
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
