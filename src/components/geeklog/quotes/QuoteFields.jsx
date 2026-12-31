// Input primitives for the Quotes tab, in Geek Log's own dark system
// (gl2Tokens, Figtree). Every field renders a visible <label>.
//
// None of these sit inside a <form> or carry a name attribute, and text fields
// set autoComplete="off": there is no form submission for the browser to
// offer to remember, which matters for the customer name and street fields.

import { useState, useEffect, useId } from "react";
import { T, FF } from "../gl2Tokens";
import { centsToInput, inputToCents } from "./quoteFormat";

export const fieldStyle = {
  boxSizing: "border-box", width: "100%", background: T.bg1, color: T.cream,
  border: `1px solid ${T.line}`, borderRadius: 8, padding: "8px 10px",
  fontFamily: FF.body, fontSize: 14, outline: "none",
};
const labelStyle = { display: "block", fontFamily: FF.body, fontSize: 12, fontWeight: 600, color: T.dim, marginBottom: 4 };
export const hintStyle = { fontFamily: FF.body, fontSize: 12, color: T.dim, marginTop: 4 };

export function Field({ label, hint, children, id, style }) {
  return (
    <div style={{ minWidth: 0, ...style }}>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      {children}
      {hint && <div style={hintStyle}>{hint}</div>}
    </div>
  );
}

export function TextField({ label, value, onChange, hint, maxLength = 60, placeholder, style }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} id={id} style={style}>
      <input id={id} type="text" autoComplete="off" spellCheck={false} maxLength={maxLength} placeholder={placeholder}
        value={value} onChange={(e) => onChange(e.target.value)} style={fieldStyle} />
    </Field>
  );
}

export function DateField({ label, value, onChange, style }) {
  const id = useId();
  return (
    <Field label={label} id={id} style={style}>
      <input id={id} type="date" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} style={{ ...fieldStyle, colorScheme: "dark" }} />
    </Field>
  );
}

export function SelectField({ label, value, onChange, options, style }) {
  const id = useId();
  return (
    <Field label={label} id={id} style={style}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} style={{ ...fieldStyle, colorScheme: "dark" }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

// Numeric text input that keeps what you type while focused and normalizes on
// blur. `parse` turns text into the stored value (null = invalid, ignored).
function NumericInput({ id, value, format, parse, onChange, ariaLabel, style }) {
  const [text, setText] = useState(format(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(format(value)); }, [value, focused, format]);
  return (
    <input id={id} aria-label={ariaLabel} type="text" inputMode="decimal" autoComplete="off" value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => { setText(e.target.value); const v = parse(e.target.value); if (v !== null) onChange(v); }}
      onBlur={() => { setFocused(false); setText(format(value)); }}
      style={{ ...fieldStyle, textAlign: "right", fontVariantNumeric: "tabular-nums", ...style }} />
  );
}

export function MoneyField({ label, cents, onChange, hint, style, allowNegative = false }) {
  const id = useId();
  const parse = (t) => { const c = inputToCents(t); return c === null || (!allowNegative && c < 0) ? null : c; };
  return (
    <Field label={label} hint={hint} id={id} style={style}>
      <NumericInput id={id} value={cents} format={centsToInput} parse={parse} onChange={onChange} />
    </Field>
  );
}

// Bare money input for table rows, labelled by aria-label.
export function MoneyCell({ ariaLabel, cents, onChange, allowNegative = false }) {
  const parse = (t) => { const c = inputToCents(t); return c === null || (!allowNegative && c < 0) ? null : c; };
  return <NumericInput ariaLabel={ariaLabel} value={cents} format={centsToInput} parse={parse} onChange={onChange} />;
}

const numFormat = (v) => (v === 0 || v ? String(v) : "");
// With `decimals`, the field always shows that many places once you leave it
// (a rate as 6.500, a down payment as 3.50), with commas past 999.
const fixedFormats = {};
const fixedFormat = (decimals) => {
  if (!fixedFormats[decimals]) {
    const f = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    fixedFormats[decimals] = (v) => (v === 0 || v ? f.format(Number(v)) : "");
  }
  return fixedFormats[decimals];
};
export function NumberField({ label, value, onChange, hint, style, min = 0, max = 1e9, integer = false, decimals = null }) {
  const id = useId();
  const parse = (t) => {
    if (String(t).trim() === "") return 0;
    const n = Number(String(t).replace(/[%,\s]/g, ""));
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return integer ? Math.round(n) : n;
  };
  return (
    <Field label={label} hint={hint} id={id} style={style}>
      <NumericInput id={id} value={value} format={decimals === null ? numFormat : fixedFormat(decimals)} parse={parse} onChange={onChange} />
    </Field>
  );
}

// Bare number input for table rows (months, days, percents), labelled by aria-label.
export function NumberCell({ ariaLabel, value, onChange, min = 0, max = 1e9, integer = false, style, decimals = null }) {
  const parse = (t) => {
    if (String(t).trim() === "") return 0;
    const n = Number(String(t).replace(/[%,\s]/g, ""));
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return integer ? Math.round(n) : n;
  };
  return <NumericInput ariaLabel={ariaLabel} value={value} format={decimals === null ? numFormat : fixedFormat(decimals)} parse={parse} onChange={onChange} style={style} />;
}

export function CheckField({ label, checked, onChange }) {
  const id = useId();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <input id={id} type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 16, height: 16, accentColor: T.green, margin: 0 }} />
      <label htmlFor={id} style={{ fontFamily: FF.body, fontSize: 13, color: T.cream }}>{label}</label>
    </div>
  );
}

export function Btn({ children, onClick, kind = "ghost", disabled, title, small, type = "button", style, ariaLabel }) {
  const base = {
    fontFamily: FF.body, fontWeight: 700, fontSize: small ? 12 : 13.5, borderRadius: 8,
    padding: small ? "5px 10px" : "9px 16px", cursor: disabled ? "default" : "pointer", whiteSpace: "nowrap",
    border: `1px solid ${T.line}`, background: "none", color: T.cream,
  };
  const kinds = {
    primary: { background: disabled ? T.surface : T.greenDeep, borderColor: disabled ? T.line : T.green, color: disabled ? T.dim : T.cream },
    danger: { borderColor: T.redLiftLine, color: T.redLiftHi },
    ghost: {},
  };
  return <button type={type} onClick={onClick} disabled={disabled} title={title} aria-label={ariaLabel} style={{ ...base, ...kinds[kind], ...style }}>{children}</button>;
}

export function Section({ title, children, aside }) {
  return (
    <section style={{ background: T.surface, border: `1px solid ${T.line}`, borderRadius: 12, padding: 14, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
        <h3 style={{ margin: 0, fontFamily: FF.body, fontSize: 14, fontWeight: 800, color: T.cream }}>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const grid = (cols) => ({ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 10 });
