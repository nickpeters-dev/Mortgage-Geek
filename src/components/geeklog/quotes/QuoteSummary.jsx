// Live summary beside the quote editor (and read-only on a saved quote): the
// total monthly payment card (stacked parts, P&I first), cash to close, loan, prepaids, lines A-N, cash to close, APR, then the
// blocking errors and the warnings.
//
// Overrides: every calculated row has an Override button. An overridden row is
// marked "Overridden" in amber with a Reset button. The marks are screen-only;
// the printout never shows them.

import { T, FF } from "../gl2Tokens";
import { money, pct } from "./quoteFormat";
import { MoneyCell, Btn, fieldStyle } from "./QuoteFields";
import { upfrontLabel, monthlyMiLabel } from "./quoteConfig";

const LINE_LABELS = {
  A: "Sales Price", B: "Improvements and Repairs", C: "Land", D: "Refinance Payoff", E: "Debts Paid Off",
  F: "Closing Costs, Prepaids and Escrow, Upfront Fee", G: "Discount Points", H: "Total Due",
  I: "Total Loan Amount", J: "Other New Loans", K: "Total Loans", L: "Seller Credit", M: "Other Credits", N: "Total Credits",
};
const LINE_OVERRIDES = { F: "F", G: "G", H: "H", I: "totalLoan", K: "K", N: "N" };

function Row({ label, value, display, okey, overrides, onOverride, readOnly, strong, emphasis, kind = "money", sub }) {
  const isOver = okey && overrides && Object.prototype.hasOwnProperty.call(overrides, okey);
  const text = display ?? (kind === "apr" ? pct(value) : money(value));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 8, padding: "5px 0", borderTop: strong ? `1px solid ${T.line}` : "none" }}>
      <div style={{ fontFamily: FF.body, fontSize: 13, color: strong || emphasis ? T.cream : T.dim, fontWeight: strong || emphasis ? 700 : 500, minWidth: 0 }}>
        {label}
        {sub && <div style={{ fontSize: 11.5, color: T.dim, fontWeight: 500 }}>{sub}</div>}
        {isOver && !readOnly && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: T.amber }}>Overridden</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
        {isOver && !readOnly ? (
          <>
            <div style={{ width: 118 }}>
              {kind === "apr" ? (
                <input aria-label={`${label} override`} type="number" step="0.001" value={overrides[okey]} autoComplete="off"
                  onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onOverride(okey, n); }}
                  style={{ ...fieldStyle, textAlign: "right", padding: "4px 8px", borderColor: T.amber }} />
              ) : (
                <MoneyCell ariaLabel={`${label} override`} cents={overrides[okey]} allowNegative onChange={(c) => onOverride(okey, c)} />
              )}
            </div>
            <Btn small ariaLabel={`Reset ${label}`} onClick={() => onOverride(okey, undefined)}>Reset</Btn>
          </>
        ) : (
          <>
            <span style={{ fontFamily: FF.body, fontSize: strong ? 15 : 13.5, fontWeight: strong || emphasis ? 800 : 600, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{text}</span>
            {okey && !readOnly && <Btn small ariaLabel={`Override ${label}`} onClick={() => onOverride(okey, value)} title="Type your own figure">Override</Btn>}
          </>
        )}
      </div>
    </div>
  );
}

const tileLabel = { fontFamily: FF.body, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: T.dim };
const tileNum = { fontFamily: FF.serif, fontSize: 30, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" };

function Block({ title, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <h4 style={{ margin: "0 0 4px", fontFamily: FF.body, fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: T.dim }}>{title}</h4>
      {children}
    </div>
  );
}

export function QuoteSummary({ program, ratePct, results: r, checks, overrides = {}, onOverride = () => {}, readOnly = false }) {
  const p = { overrides, onOverride, readOnly };
  const up = upfrontLabel(program);
  const mi = monthlyMiLabel(program);
  const cashLabel = r.cashToClose < 0 ? "Cash to Borrower" : "Cash to Close";
  return (
    <div>
      {/* Rate and APR first, APR in its own aqua tile so the eye finds it (owner, 2026-12-31). */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: 8, marginBottom: 10 }}>
        <div data-testid="rate-tile" style={{ background: T.bg1, border: `1px solid ${T.line}`, borderRadius: 10, padding: "8px 12px" }}>
          <div style={tileLabel}>Interest Rate</div>
          <div style={{ ...tileNum, color: T.cream }}>{Number.isFinite(Number(ratePct)) ? pct(Number(ratePct)) : ""}</div>
        </div>
        <div role="group" aria-label="APR" data-testid="apr-tile" style={{ background: T.whaleWash, border: `1.5px solid ${T.whaleWashLine}`, borderRadius: 10, padding: "8px 12px" }}>
          <div style={{ ...tileLabel, color: T.whale }}>APR{Object.prototype.hasOwnProperty.call(overrides || {}, "apr") ? " (Overridden)" : ""}</div>
          <div style={{ ...tileNum, color: T.cream }}>{pct(r.apr)}</div>
        </div>
      </div>
      <section aria-label="Total Monthly Payment" style={{ background: T.greenWash, border: `1.5px solid ${T.greenWashLine}`, borderRadius: 12, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ fontFamily: FF.body, fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: T.dim }}>Total Monthly Payment</div>
        <div style={{ fontFamily: FF.serif, fontSize: 34, color: T.cream, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, marginBottom: 6 }}>{money(r.monthlyPayment)}</div>
        <Row label="Principal and Interest" value={r.pi} okey="pi" {...p} emphasis />
        {mi && <Row label={mi} value={r.monthlyMi} okey="monthlyMi" {...p} sub={r.miMonths ? `Year 1. Charged ${r.miMonths} months${r.miByYear && r.miByYear[1] && r.miByYear[1] !== r.monthlyMi ? `, year 2 ${money(r.miByYear[1])}` : ""}` : null} />}
        <Row label="Homeowners Insurance" value={r.insuranceMonthly} {...p} />
        <Row label="Property Taxes" value={r.taxMonthly} {...p} />
        {r.hoaMonthly > 0 && <Row label="HOA Dues" value={r.hoaMonthly} {...p} />}
        <Row label="Total Monthly Payment" value={r.monthlyPayment} okey="monthlyPayment" {...p} strong />
        {r.buydownSchedule && r.buydownSchedule.length > 0 && (
          <div style={{ marginTop: 6, borderTop: `1px solid ${T.greenWashLine}`, paddingTop: 4 }}>
            <div style={{ fontFamily: FF.body, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: T.dim, marginTop: 4 }}>With the Buydown</div>
            {r.buydownSchedule.map((y, i) => (
              <Row key={y.year} label={i === r.buydownSchedule.length - 1 ? `Year ${y.year} and After (${pct(y.ratePct)})` : `Year ${y.year} (${pct(y.ratePct)})`} value={y.monthlyPayment} {...p}
                sub={`Principal and interest ${money(y.pi)}`} />
            ))}
          </div>
        )}
      </section>

      <div style={{ background: T.bg1, border: `1px solid ${T.line}`, borderRadius: 10, padding: "10px 12px", marginBottom: 14 }}>
        <div style={{ fontFamily: FF.body, fontSize: 12, color: T.dim, fontWeight: 600 }}>{cashLabel}</div>
        <div style={{ fontFamily: FF.serif, fontSize: 28, color: T.cream, fontVariantNumeric: "tabular-nums" }}>{money(Math.abs(r.cashToClose))}</div>
      </div>

      <Block title="Loan">
        <Row label="Base Loan" value={r.baseLoan} okey="baseLoan" {...p} />
        {up && <Row label={up} value={r.upfrontMi} okey="upfrontMi" {...p} sub={`${r.upfrontPct}% of the base loan`} />}
        {up && <Row label="Financed into the Loan" value={r.upfrontMiFinanced} okey="upfrontMiFinanced" {...p} sub={r.upfrontMiCash ? `${money(r.upfrontMiCash)} paid in cash` : null} />}
        <Row label="Total Loan Amount" value={r.totalLoan} okey="totalLoan" {...p} strong />
        <Row label="APR" value={r.apr} okey="apr" kind="apr" {...p} strong />
      </Block>

      <Block title="Prepaids and Escrow">
        <Row label="Daily Interest" value={r.perDiem} okey="perDiem" {...p} />
        <Row label={`Prepaid Interest, ${r.interestDays} Days`} value={r.prepaidInterest} okey="prepaidInterest" {...p} />
        <Row label="Insurance Premium" value={r.insurancePrepaid} okey="insurancePrepaid" {...p} />
        <Row label="Insurance Reserve" value={r.insuranceReserve} okey="insuranceReserve" {...p} />
        <Row label="Property Taxes Prepaid" value={r.taxPrepaid} okey="taxPrepaid" {...p} />
        <Row label="Property Tax Reserve" value={r.taxReserve} okey="taxReserve" {...p} />
        {r.aggregateAdjustment !== 0 && <Row label="Aggregate Adjustment" value={r.aggregateAdjustment} {...p} />}
        <Row label="Prepaids and Escrow Subtotal" value={r.prepaidsSubtotal} okey="prepaidsSubtotal" {...p} strong />
        {r.buydownCost > 0 && <Row label="Temporary Buydown" value={r.buydownCost} okey="buydownCost" {...p} sub={`Line ${r.buydownLine}, ${r.buydownSellerCredit > 0 ? "seller-paid (in line L)" : "buyer-paid"}`} />}
        <Row label="Closing Costs Subtotal" value={r.closingCostsSubtotal} okey="closingCostsSubtotal" {...p} strong />
      </Block>

      <Block title="Transaction Summary">
        {"ABCDEFGHIJKLMN".split("").filter((k) => k !== "D" || r.lines.D !== 0).map((k) => (
          <Row key={k} label={`${k}. ${LINE_LABELS[k]}`} value={r.lines[k]} okey={LINE_OVERRIDES[k]} {...p} strong={["H", "K", "N"].includes(k)} />
        ))}
        <Row label={cashLabel} value={r.cashToClose} display={money(Math.abs(r.cashToClose))} okey="cashToClose" {...p} strong />
      </Block>

      {checks && (checks.errors.length > 0 || checks.warnings.length > 0) && (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {checks.errors.map((e) => (
            <div key={e} style={{ fontFamily: FF.body, fontSize: 13, color: T.redLiftHi, border: `1px solid ${T.redLiftLine}`, borderRadius: 8, padding: "6px 10px" }}>Blocks saving: {e}</div>
          ))}
          {checks.warnings.map((w) => (
            <div key={w} style={{ fontFamily: FF.body, fontSize: 13, color: T.amber, border: `1px solid ${T.amber}`, borderRadius: 8, padding: "6px 10px" }}>Check: {w}</div>
          ))}
        </div>
      )}
    </div>
  );
}
