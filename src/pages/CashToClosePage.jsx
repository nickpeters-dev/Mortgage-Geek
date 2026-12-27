import { useState, useEffect, useMemo, useId } from "react";
import { useSearchParams } from "react-router";
import { P, F, PROGRAM_COLORS, globalCSS } from "../theme";
import { ContactCard } from "../components/homepage/ContactCard";
import { CASH_STATE_METROS, ALL_STATES_LIST } from "../data/taxRates";
import { fmt, withAlpha } from "../utils/format";
import {
  UNVERIFIED_RESERVES_STATES, taxReserveMonthsFor, usesMetroReserveSchedule, DEFAULT_LENDER_FEES, DEFAULT_TITLE_FEES,
  insuranceAnnualFor, propertyTaxRateFor, prepaidInterestDaysFor, calcLendersTitle, calcOwnersTitle, transferTaxesFor,
} from "../data/closingCosts";
import { calculateAPR } from "../utils/math";
import { resolveProgram, vaFeeRate } from "../utils/mortgageMath";
import { CashToCloseIcon } from "../components/icons";
import { ToolLockup } from "../components/ToolLockup";
import { MobileToolbar } from "../components/MobileToolbar";
import { CalcInput } from "../components/CalcInput";
import { RateInput } from "../components/RateInput";
import { webApplicationSchema } from "../utils/schema";

export function CashToClosePage() {

  // URL params via React Router (SSR-safe; no window access during render).
  const [params] = useSearchParams();
  const paramProgram = params.get("program");
  const paramRate = parseFloat(params.get("rate"));
  const [program, setProgram] = useState(["Conventional", "FHA", "VA", "USDA"].includes(paramProgram) ? paramProgram : "Conventional");
  const [homePrice, setHomePrice] = useState(() => { const v = parseFloat(params.get("price")); return v > 0 ? v : 350000; });
  const [downPct, setDownPct] = useState(() => { const v = parseFloat(params.get("down")); return v >= 0 && v <= 100 ? v : 5; });
  const [convRate, setConvRate] = useState(paramProgram === "Conventional" && paramRate > 0 ? paramRate : 6.75);
  const [fhaRate, setFhaRate] = useState(paramProgram === "FHA" && paramRate > 0 ? paramRate : 6.25);
  const [vaRate, setVaRate] = useState(paramProgram === "VA" && paramRate > 0 ? paramRate : 6.25);
  const [usdaRate, setUsdaRate] = useState(paramProgram === "USDA" && paramRate > 0 ? paramRate : 6.25);
  // Per-program market baselines, same contract as the calculator: fixed to the
  // auto-populated MND rate so the slider keeps a stable window that does not
  // drift as the user drags. Updated only when fresh API data lands.
  const [convRateApi, setConvRateApi] = useState(6.75);
  const [fhaRateApi, setFhaRateApi] = useState(6.25);
  const [vaRateApi, setVaRateApi] = useState(6.25);
  const [usdaRateApi, setUsdaRateApi] = useState(6.25);
  const [ratesLoaded, setRatesLoaded] = useState(false);
  const [rateSource, setRateSource] = useState(null);
  const [rateLoading, setRateLoading] = useState(true);
  const [term, setTerm] = useState(() => { const v = parseInt(params.get("term")); return v === 15 ? 15 : 30; });
  const [closeDate, setCloseDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const closeDateId = useId();
  const termSelectId = useId();
  const stateSelectId = useId();
  const metroSelectId = useId();
  const vaUsageSelectId = useId();
  const waiveEscrowsSelectId = useId();
  const paramState = params.get("state");
  const paramMetro = params.get("metro");
  const [stateCode, setStateCode] = useState(paramState || "TN");
  const [taxMetro, setTaxMetro] = useState(paramMetro || "All other counties");
  const [totalCredits, setTotalCredits] = useState(0);
  const [waiveEscrows, setWaiveEscrows] = useState(false);
  const paramVaUsage = params.get("vaUsage");
  const [vaUsage, setVaUsage] = useState(["first", "subsequent", "exempt"].includes(paramVaUsage) ? paramVaUsage : "first");
  // Editable lender fees — same defaults across all loan programs
  const [feeUnderwriting, setFeeUnderwriting] = useState(DEFAULT_LENDER_FEES.underwriting);
  const [feeProcessing, setFeeProcessing] = useState(DEFAULT_LENDER_FEES.processing);
  const [feeAppraisal, setFeeAppraisal] = useState(DEFAULT_LENDER_FEES.appraisal);
  const [feeVerification, setFeeVerification] = useState(DEFAULT_LENDER_FEES.verification);
  const [feeCreditReport, setFeeCreditReport] = useState(DEFAULT_LENDER_FEES.creditReport);
  const [feeFloodCert, setFeeFloodCert] = useState(DEFAULT_LENDER_FEES.floodCert);
  const [feeTaxService, setFeeTaxService] = useState(DEFAULT_LENDER_FEES.taxService);
  // Discount points — synced dollar/pct fields
  const [discountPointsPct, setDiscountPointsPct] = useState(0);
  const [discountPointsDollar, setDiscountPointsDollar] = useState(0);
  const [showPointsInfo, setShowPointsInfo] = useState(false);

  // Active rate switches with selected program
  const rate =
    program === "Conventional" ? convRate :
    program === "FHA"          ? fhaRate  :
    program === "USDA"         ? usdaRate :
                                 vaRate;
  const marketRate =
    program === "Conventional" ? convRateApi :
    program === "FHA"          ? fhaRateApi  :
    program === "USDA"         ? usdaRateApi :
                                 vaRateApi;
  const setRate = (v) => {
    if      (program === "Conventional") setConvRate(v);
    else if (program === "FHA")          setFhaRate(v);
    else if (program === "USDA")         setUsdaRate(v);
    else                                 setVaRate(v);
  };

  // Round to nearest 0.125%, then add a 0.125% buffer so the starting
  // auto-populated rate runs conservative (above true market). Users
  // can drag the slider down to match their actual quote.
  const roundRate = (r) => Math.round(r / 0.125) * 0.125 + 0.125;

  // Fetch live MND rates on mount. Sets rateLoading=true during fetch,
  // rateLoading=false + ratesLoaded=true + rateSource=date when complete.
  useEffect(() => {
    (async () => {
      setRateLoading(true);
      try {
        const res = await fetch("/api/rates");
        const data = await res.json();
        if (data.success && data.rates) {
          const find = (label) => data.rates.find((r) => r.label.toLowerCase().includes(label));
          const conv30 = find("30-year fixed");
          const fha = find("fha");
          const va = find("va");
          if (conv30) {
            const conv30Parsed = roundRate(parseFloat(conv30.rate));
            setConvRateApi(conv30Parsed);
            if (!(paramProgram === "Conventional" && paramRate > 0)) setConvRate(conv30Parsed);
          }
          if (fha) {
            const fhaParsed = roundRate(parseFloat(fha.rate));
            setFhaRateApi(fhaParsed);
            setUsdaRateApi(fhaParsed);
            if (!(paramProgram === "FHA" && paramRate > 0)) setFhaRate(fhaParsed);
            // USDA tracks FHA from MND (MND doesn't publish a separate USDA rate)
            if (!(paramProgram === "USDA" && paramRate > 0)) setUsdaRate(fhaParsed);
          }
          if (va) {
            const vaParsed = roundRate(parseFloat(va.rate));
            setVaRateApi(vaParsed);
            if (!(paramProgram === "VA" && paramRate > 0)) setVaRate(vaParsed);
          }
          setRateSource(data.date || "today");
          setRatesLoaded(true);
        }
      } catch (e) { /* fail silently, use defaults */ }
      setRateLoading(false);
    })();
  }, []);

  // Eligibility check: per-program guardrails. Each rule populates ineligibleReason
  // with the {title, body} the result panel renders when the user trips it.
  const minDown =
    program === "Conventional" ? 3   :
    program === "FHA"          ? 3.5 :
                                 0;     // VA and USDA both 0
  const downEligible = downPct >= minDown;
  const termEligible = program !== "USDA" || term === 30;
  const isEligible = downEligible && termEligible;

  const ineligibleReason = !downEligible
    ? {
        title: `Minimum ${minDown}% Down Required`,
        body: `${program} loans require a minimum down payment of ${minDown}% (${fmt(homePrice * (minDown / 100))} on a ${fmt(homePrice)} home). Increase your down payment or pick a different loan program above to see your cash to close estimate.`,
      }
    : !termEligible
    ? {
        title: "USDA 30-Year Only",
        body: "USDA loans are only available as 30-year fixed-rate mortgages. Switch the loan term to 30 years or pick a different loan program above to see your cash to close estimate.",
      }
    : null;

  // Auto-HOI from price × 0.35% (matches calculator)
  const insuranceAnnual = insuranceAnnualFor(homePrice);

  // Auto-update tax rate when state/metro changes
  const hasMetros = !!CASH_STATE_METROS[stateCode];
  const taxRate = propertyTaxRateFor(stateCode, taxMetro);
  const taxAnnual = Math.round(homePrice * taxRate);

  // Reset metro to default when state changes
  useEffect(() => { setTaxMetro("All other counties"); }, [stateCode]);

  const downAmt = homePrice * (downPct / 100);
  const baseLoan = Math.max(homePrice - downAmt, 0);

  const handlePointsPctChange = (v) => { setDiscountPointsPct(v); setDiscountPointsDollar(Math.round(baseLoan * (v / 100))); };
  const handlePointsDollarChange = (v) => { setDiscountPointsDollar(v); setDiscountPointsPct(baseLoan > 0 ? Math.round((v / baseLoan) * 100000) / 1000 : 0); };

  // Program rules (upfront fee, annual MI rate) come from the shared module, the
  // same one the calculator, PreQual and Rent vs Own use. A separate copy here
  // missed the FHA MIP fix once (QA_DEFECT_LOG.md D-9). Labels stay page-specific.
  const programRules = resolveProgram({ program, price: homePrice, downPct, downAmt, vaUsage, term });
  const upfrontFee = programRules.upfront;
  const upfrontLabel =
    program === "FHA" ? "UFMIP (1.75%)" :
    program === "VA" && upfrontFee > 0 ? `VA Funding Fee (${vaFeeRate(vaUsage, downPct)}%)` :
    program === "USDA" ? "USDA Guarantee Fee (1.00%)" :
    "";
  const totalLoan = baseLoan + upfrontFee;

  // Lender fees (editable)
  const underwriting = feeUnderwriting, processing = feeProcessing;
  const appraisal = feeAppraisal, verification = feeVerification;
  const creditReport = feeCreditReport, floodCert = feeFloodCert, taxService = feeTaxService;
  const lenderTotal = underwriting + processing + appraisal + verification + creditReport + floodCert + taxService + discountPointsDollar;

  const lendersTitle = calcLendersTitle(baseLoan);
  const ownersTitle = calcOwnersTitle(homePrice);
  const { settlementFee, titleSearch, recordingFee, wireNotary } = DEFAULT_TITLE_FEES;
  const titleTotal = lendersTitle + ownersTitle + settlementFee + titleSearch + recordingFee + wireNotary;

  const { transferTax, transferTaxNote, mortgageTax } = transferTaxesFor({ stateCode, taxMetro, homePrice, baseLoan });

  // Prepaids
  const insurancePrepaid = insuranceAnnual; // 12 months upfront
  // Daily interest from close date to end of month
  const closeDateObj = new Date(closeDate + "T00:00:00");
  const daysRemaining = prepaidInterestDaysFor(closeDate);
  const dailyInterest = (totalLoan * (rate / 100)) / 365;
  const prepaidInterest = dailyInterest * daysRemaining;
  const prepaidsTotal = insurancePrepaid + prepaidInterest;

  // Reserves (escrow setup)
  // Tax reserves: based on state-specific schedule by closing month
  const closingMonth = closeDateObj.getMonth() + 1; // 1-12
  // Tax reserve lookup: metro override first, then state default, then fallback
  const taxReserveMonths = taxReserveMonthsFor(stateCode, taxMetro, closingMonth);
  const usingMetroSchedule = usesMetroReserveSchedule(stateCode, taxMetro);
  const rawTaxReserves = (taxAnnual / 12) * taxReserveMonths;
  const rawInsuranceReserves = (insuranceAnnual / 12) * 3;
  // Escrow waiver eligibility: Conventional with 20%+ down
  const canWaiveEscrows = program === "Conventional" && downPct >= 20;
  const escrowsWaived = canWaiveEscrows && waiveEscrows;
  const taxReserves = escrowsWaived ? 0 : rawTaxReserves;
  const insuranceReserves = escrowsWaived ? 0 : rawInsuranceReserves;
  const reservesTotal = taxReserves + insuranceReserves;

  // Totals
  const closingCostsExFee = lenderTotal + titleTotal + transferTax + mortgageTax + prepaidsTotal + reservesTotal;
  const closingCostsIncFee = closingCostsExFee + upfrontFee;
  const cashToClose = downAmt + closingCostsExFee - totalCredits;

  // APR calculation per Reg Z §1026.22 (actuarial method) and §1026.4(b)(5).
  // Prepaid finance charges (paid at closing or financed):
  //   - Lender fees (origination, underwriting, processing, credit, flood, tax service, appraisal)
  //   - Upfront MI (UFMIP for FHA, VA Funding Fee — these ARE finance charges)
  //   - Prepaid interest from closing date to month end
  // NOT included: title fees (borrower can shop), recording, transfer taxes,
  //   homeowner's insurance, tax/insurance escrows. Per Reg Z Appendix J.
  const aprFinanceCharges = lenderTotal + upfrontFee + prepaidInterest;

  // Monthly MI is also a finance charge for the period it is required (Reg Z §1026.4(b)(5)).
  // FHA <10% down: MI for life of loan (all 360 months on a 30-year)
  // FHA 10%+ down: MI for 11 years (132 months)
  // Conv with PMI: MI until 78% LTV reached. Estimate ~120 months conservatively for APR purposes.
  //   (Actual cancellation depends on amortization and is borrower-requested at 80% LTV.)
  // VA: no monthly MI ever.
  let aprMonthlyMI = 0;
  let aprMiMonths = 0;
  // The annual rate comes from programRules (HUD ML 2023-05 table for FHA: term,
  // LTV and base loan). Only the duration is decided here.
  if (programRules.miRate > 0) {
    aprMonthlyMI = (baseLoan * (programRules.miRate / 100)) / 12;
    aprMiMonths =
      program === "FHA" ? (downPct < 10 ? term * 12 : 132) : // life of loan vs 11 years
      program === "USDA" ? term * 12 :                       // life of loan, always
      120;                                                   // Conventional: ~10 years to 78% LTV
  }
  // VA: aprMonthlyMI stays 0

  const estimatedAPR = calculateAPR(totalLoan, aprFinanceCharges, rate, term, aprMonthlyMI, aprMiMonths);

  const PROG_COLOR = {
    Conventional: PROGRAM_COLORS.Conventional,
    FHA:          PROGRAM_COLORS.FHA,
    VA:           PROGRAM_COLORS.VA,
    USDA:         PROGRAM_COLORS.USDA,
  }[program];
  // Section header color: gold for Conv/VA (adds contrast against navy/sage subtotal pills),
  // navy for FHA/USDA (gold/sienna subtotal pills are warm, so navy headers stay clean)
  const headerColor = (program === "FHA" || program === "USDA") ? P.navy : P.gold;

  const Row = ({ label, val, sub, bold, color, italic, subtotal }) => (
    <div style={{
      display: "flex", justifyContent: "space-between",
      padding: subtotal ? "10px 14px" : "7px 0",
      fontSize: sub ? 12 : subtotal ? 14 : 13,
      borderBottom: subtotal ? "none" : `1px solid ${P.cream}`,
      background: subtotal ? PROG_COLOR : "transparent",
      borderRadius: subtotal ? 6 : 0,
      marginTop: subtotal ? 6 : 0,
      marginBottom: subtotal ? 4 : 0,
    }}>
      <span style={{ color: subtotal ? "rgba(255,255,255,0.85)" : P.warmGray, fontStyle: italic ? "italic" : "normal", paddingLeft: sub ? 12 : 0, fontWeight: subtotal ? 700 : 400, textTransform: subtotal ? "uppercase" : "none", letterSpacing: subtotal ? 0.5 : 0, fontSize: subtotal ? 11 : "inherit" }}>{label}</span>
      <span style={{ fontWeight: bold || subtotal ? 700 : 600, color: subtotal ? "#fff" : (color || P.text), fontSize: subtotal ? 16 : "inherit" }}>{val}</span>
    </div>
  );

  return (
    <main style={{ fontFamily: F.body, color: P.text, background: P.cream, minHeight: "100dvh" }}>
      <style>{globalCSS}{`
        .ctc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
        @media (max-width: 600px) { .ctc-grid { grid-template-columns: 1fr; } }
        .ctc-loc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: stretch; margin-bottom: 12px; }
        .ctc-loc-grid > .ctc-date-cell { display: flex; flex-direction: column; }
        .ctc-loc-grid > .ctc-date-cell input { flex: 1; }
        .ctc-loc-grid > .ctc-location-stack { display: flex; flex-direction: column; gap: 12px; }
        @media (max-width: 600px) { .ctc-loc-grid { grid-template-columns: 1fr; } }
        .ctc-program-grid { display: flex; gap: 6px; }
        .ctc-program-grid > button { flex: 1; }
        @media (max-width: 480px) {
          .ctc-program-grid { flex-wrap: wrap; }
          .ctc-program-grid > button { flex: 1 1 calc(50% - 3px); }
        }
      `}</style>
      <div className="pwa-safe-top" style={{ background: "#FFFFFF", borderBottom: `1px solid ${P.creamDark}`, padding: "20px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, maxWidth: 1100, margin: "0 auto" }}>
          <a href="/" style={{ display: "flex", alignItems: "center", textDecoration: "none" }}>
            <span className="cobrand-rate" style={{ display: "inline-flex", alignItems: "center" }}><img src="/rate-2color-black-tight.svg" alt="Rate" width={63} height={26} style={{ display: "block", flexShrink: 0 }} /><span aria-hidden="true" style={{ width: 1, height: 26, background: P.creamDark, flexShrink: 0, margin: "0 14px" }} /></span><span className="mg-lockup mg--light" style={{ "--mg-h": "28px" }}><img className="mg-lockup__mark" src="/assets/mg-mark-sm.svg" alt="" aria-hidden="true" />
            <span className="mg-lockup__words"><span className="mg-lockup__top">Mortgage</span><span className="mg-lockup__geek">Geek</span></span></span>
          </a>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ContactCard iconOnly ariaLabel="Contact Nick" />
            <a href="/learn" style={{ fontSize: 13, color: P.textLight, textDecoration: "none", fontWeight: 500, marginLeft: 8, display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden="true">←</span><img src="/assets/learning-hub-mark-sm.svg" alt="" width={20} height={16} style={{ display: "block" }} />Learning Hub</a>
          </div>
        </div>
      </div>

      <div className="tool-page-content" style={{ padding: "40px 24px 64px", maxWidth: 760, margin: "0 auto" }}>
        <div style={{ maxWidth: 720, margin: "0 auto 32px" }}>
          <ToolLockup Icon={CashToCloseIcon} title="Cash to" accent="Close" descriptor="Upfront Costs" variant="light" style={{ marginBottom: 20 }} />
          <p style={{ fontSize: 15, color: P.warmGray, lineHeight: 1.65, margin: 0 }}>Estimate exactly how much money you'll need at the closing table: down payment, closing costs, prepaids, reserves, and credits.</p>
        </div>

        {/* Inputs */}
        <div className="content-card" style={{ padding: 24, marginBottom: 16 }}>
          {/* Program selector */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 6 }}>Loan Program</label>
            <div className="ctc-program-grid">
              {["Conventional", "FHA", "VA", "USDA"].map(p => (
                <button key={p} onClick={() => setProgram(p)} style={{
                  padding: "11px 4px", borderRadius: 8, border: "none",
                  background: program === p ? PROGRAM_COLORS[p] : P.creamDark,
                  color: program === p ? "#fff" : P.warmGray,
                  fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: F.body, transition: "all 0.15s",
                }}>{p}</button>
              ))}
            </div>
            {program === "USDA" && (
              <p style={{ fontSize: 11, color: P.warmGrayLight, marginTop: 6, fontStyle: "italic", lineHeight: 1.5 }}>
                USDA loans require the property to be in a USDA-eligible rural area and household income to be within program limits. Verify both before relying on this estimate.
              </p>
            )}
          </div>

          {/* Tier 2 — Term + Home Price */}
          <div className="ctc-grid">
            <div>
              <label htmlFor={termSelectId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>Loan Term</label>
              <select id={termSelectId} value={term} onChange={(e) => setTerm(parseInt(e.target.value))} style={{ width: "100%", border: `1px solid ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "11px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.text, outline: "none", cursor: "pointer", appearance: "none" }}>
                <option value={30}>30 years</option>
                <option value={15}>15 years</option>
              </select>
            </div>
            <CalcInput label="Home Price" value={homePrice} onChange={setHomePrice} prefix="$" step={5000} comma />
          </div>

          {/* Tier 3 — Down Payment + Live Rate */}
          <div className="ctc-grid">
            <CalcInput label="Down Payment %" value={downPct} onChange={setDownPct} suffix="%" step={0.5} min={0} max={100} />
            <div style={{
              border: `1.5px solid ${P.gold}`,
              borderRadius: 8,
              background: "linear-gradient(135deg, rgba(207, 51, 56, 0.04) 0%, rgba(207, 51, 56, 0.06) 100%)",
              padding: "8px 12px 10px",
              position: "relative",
            }}>
              {!rateLoading && ratesLoaded && (
                <span style={{
                  position: "absolute",
                  top: -7,
                  right: 10,
                  background: P.gold,
                  color: "#fff",
                  fontSize: 9,
                  fontWeight: 700,
                  letterSpacing: 1,
                  padding: "2px 7px",
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}>
                  <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#fff", display: "inline-block" }} />
                  LIVE
                </span>
              )}
              <RateInput label={`${program} Rate`} rate={rate} setRate={setRate} color={PROG_COLOR} marketRate={marketRate} />
              {rateLoading && (
                <p style={{ fontSize: 10, color: P.warmGrayLight, marginTop: 2, fontWeight: 500, fontStyle: "italic" }}>
                  <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: P.warmGrayLight, marginRight: 6, verticalAlign: "middle", animation: "rate-pulse 1.2s ease-in-out infinite" }} />
                  Loading today's rates...
                </p>
              )}
              {!rateLoading && ratesLoaded && rateSource && (
                <p style={{ fontSize: 10, color: P.warmGray, marginTop: 2, fontWeight: 500, fontStyle: "italic" }}>
                  {rateSource}
                </p>
              )}
            </div>
          </div>

          {/* Tier 4 — Close Date (left) + State/County stack (right) */}
          <div className="ctc-loc-grid">
            <div className="ctc-date-cell">
              <label htmlFor={closeDateId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>Estimated Close Date</label>
              <input id={closeDateId} type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "11px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.text, outline: "none", minWidth: 0, WebkitAppearance: "none" }} />
            </div>
            <div className="ctc-location-stack">
              <div>
                <label htmlFor={stateSelectId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>State</label>
                <select id={stateSelectId} value={stateCode} onChange={(e) => setStateCode(e.target.value)} style={{ width: "100%", border: `1px solid ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "11px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.text, outline: "none", cursor: "pointer", appearance: "none" }}>
                  {ALL_STATES_LIST.map(([code, name]) => (
                    <option key={code} value={code}>{name}</option>
                  ))}
                </select>
              </div>
              {hasMetros ? (
                <div>
                  <label htmlFor={metroSelectId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>County / Metro Area</label>
                  <select id={metroSelectId} value={taxMetro} onChange={(e) => setTaxMetro(e.target.value)} style={{ width: "100%", border: `1px solid ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "11px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.text, outline: "none", cursor: "pointer", appearance: "none" }}>
                    {Object.entries(CASH_STATE_METROS[stateCode]?.metros || {}).map(([name, r]) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>Property Tax Rate</label>
                  <div style={{ width: "100%", border: `1px dashed ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "11px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.warmGray }}>
                    Statewide avg ({(taxRate * 100).toFixed(2)}%)
                  </div>
                </div>
              )}
            </div>
          </div>
          <p style={{ fontSize: 11, color: P.warmGrayLight, marginTop: 4, fontStyle: "italic" }}>
            Auto-calculated: HOI {fmt(insuranceAnnual)}/yr (0.35% of price) · Property tax {fmt(taxAnnual)}/yr ({(taxRate * 100).toFixed(2)}%)
          </p>

          {program === "VA" && (
            <div style={{ marginTop: 12 }}>
              <label htmlFor={vaUsageSelectId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 5 }}>VA Eligibility</label>
              <select id={vaUsageSelectId} value={vaUsage} onChange={(e) => setVaUsage(e.target.value)} style={{ width: "100%", border: `1px solid ${P.creamDark}`, borderRadius: 8, background: P.cream, padding: "10px 12px", fontSize: 14, fontFamily: F.body, fontWeight: 600, color: P.text, outline: "none", cursor: "pointer", appearance: "none" }}>
                <option value="first">First-Time Use</option>
                <option value="subsequent">Subsequent Use</option>
                <option value="exempt">Exempt (Disability)</option>
              </select>
            </div>
          )}
        </div>

        {/* Results */}
        {!isEligible ? (
          <div className="content-card" style={{ padding: "40px 32px", textAlign: "center", marginBottom: 16, overflow: "hidden" }}>
            <div style={{ background: P.warmGrayLight, margin: "-40px -32px 24px", padding: "24px", textAlign: "center" }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.7)", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>{program}</span>
              <span style={{ fontFamily: F.display, fontSize: 30, color: "#fff" }}>Ineligible</span>
            </div>
            <div style={{ width: 56, height: 56, borderRadius: "50%", background: P.creamDark, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <span style={{ fontSize: 28 }}>⚠️</span>
            </div>
            <h3 style={{ fontFamily: F.display, fontSize: 22, color: P.navy, marginBottom: 8 }}>{ineligibleReason.title}</h3>
            <p style={{ fontSize: 14, color: P.warmGray, lineHeight: 1.6, maxWidth: 420, margin: "0 auto" }}>
              {ineligibleReason.body}
            </p>
          </div>
        ) : (
        <div className="content-card" style={{ overflow: "hidden", marginBottom: 16 }}>
          <div style={{ background: PROG_COLOR, padding: "24px 20px", textAlign: "center" }}>
            <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.6)", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.8 }}>{program} · Estimated Cash to Close</span>
            <span style={{ fontFamily: F.display, fontSize: 44, color: "#fff" }}>{fmt(cashToClose)}</span>
            <span style={{ display: "block", fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 4 }}>Closing on {new Date(closeDate + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span>
          </div>

          <div style={{ padding: "20px 24px" }}>
            <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 4 }}>Loan Amount</h3>
            <Row label="Base Loan Amount" val={fmt(baseLoan)} />
            {upfrontFee > 0 && <Row label={`+ ${upfrontLabel}`} val={fmt(upfrontFee)} sub italic />}
            <Row label="Total Loan (financed)" val={fmt(totalLoan)} bold color={PROG_COLOR} />

            <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 20 }}>Lender Fees <span style={{ fontSize: 10, fontWeight: 400, color: P.warmGrayLight }}>(editable)</span></h3>
            <CalcInput label="Underwriting" value={feeUnderwriting} onChange={setFeeUnderwriting} prefix="$" step={50} comma />
            <CalcInput label="Processing" value={feeProcessing} onChange={setFeeProcessing} prefix="$" step={50} comma />
            <CalcInput label="Appraisal" value={feeAppraisal} onChange={setFeeAppraisal} prefix="$" step={25} comma />
            <CalcInput label="Verification Fees" value={feeVerification} onChange={setFeeVerification} prefix="$" step={50} comma />
            <CalcInput label="Credit Report" value={feeCreditReport} onChange={setFeeCreditReport} prefix="$" step={25} comma />
            <CalcInput label="Flood Certification" value={feeFloodCert} onChange={setFeeFloodCert} prefix="$" step={5} />
            <CalcInput label="Tax Service" value={feeTaxService} onChange={setFeeTaxService} prefix="$" step={10} />

            {/* Discount Points */}
            <div style={{ marginTop: 10, padding: "12px 14px", background: P.cream, borderRadius: 8, border: `1px solid ${P.creamDark}` }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: P.text }}>Discount Points</span>
                <button onClick={() => setShowPointsInfo(!showPointsInfo)} style={{ background: "none", border: "none", fontSize: 11, color: P.sageDark, fontWeight: 600, cursor: "pointer", fontFamily: F.body, textDecoration: "underline" }}>{showPointsInfo ? "Hide info ↑" : "What are points? ↓"}</button>
              </div>
              {showPointsInfo && (
                <div style={{ marginBottom: 12, padding: "12px", background: P.white, borderRadius: 8, border: `1px solid ${P.creamDark}` }}>
                  <p style={{ fontSize: 12, lineHeight: 1.65, color: P.warmGray, marginBottom: 8 }}>
                    <strong style={{ color: P.navy }}>Discount points</strong> are upfront fees paid to the lender at closing to "buy down" your interest rate. Each point costs <strong>1% of the loan amount</strong> (e.g., 1 point on a $300,000 loan = $3,000).
                  </p>
                  <p style={{ fontSize: 12, lineHeight: 1.65, color: P.warmGray, marginBottom: 8 }}>
                    Points are a trade-off: <strong>more cash upfront = lower monthly payment</strong>. Whether points make sense depends on how long you keep the loan. The "break-even" point is typically 4–7 years — if you sell or refinance before then, you may not recoup the upfront cost.
                  </p>
                  <p style={{ fontSize: 12, lineHeight: 1.65, color: P.warmGray }}>
                    Common increments: 0.125, 0.250, 0.375, 0.500, 0.750, 1.000. Your Loan Estimate will show exactly how many points (if any) your rate includes. Points are a <strong>Reg Z finance charge</strong> and are factored into your APR.
                  </p>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <CalcInput label="Points (%)" value={discountPointsPct} onChange={handlePointsPctChange} suffix="%" step={0.125} min={0} max={5} />
                <CalcInput label="Points ($)" value={discountPointsDollar} onChange={handlePointsDollarChange} prefix="$" step={100} comma />
              </div>
              {discountPointsDollar > 0 && (
                <p style={{ fontSize: 10, color: P.warmGrayLight, marginTop: 4, textAlign: "center" }}>{discountPointsPct.toFixed(3)}% of {fmt(baseLoan)} loan = {fmt(discountPointsDollar)}</p>
              )}
            </div>

            <div style={{ marginTop: 10 }}><Row label="Lender Fees + Points Subtotal" val={fmt(lenderTotal)} subtotal /></div>

            <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 20 }}>Title & Escrow</h3>
            <Row label="Lender's Title Insurance" val={fmt(lendersTitle)} />
            <Row label="Owner's Title Insurance" val={fmt(ownersTitle)} />
            <Row label="Settlement / Closing Fee" val={fmt(settlementFee)} />
            <Row label="Title Search & Exam" val={fmt(titleSearch)} />
            <Row label="Recording Fee" val={fmt(recordingFee)} />
            <Row label="Wire & Notary" val={fmt(wireNotary)} />
            <Row label="Title & Escrow Subtotal" val={fmt(titleTotal)} subtotal />

            <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 20 }}>Government & Recording</h3>
            <Row label="Transfer Tax" val={fmt(transferTax)} />
            {mortgageTax > 0 && <Row label="Mortgage Recording Tax (TN)" val={fmt(mortgageTax)} />}
            <Row label="Government & Recording Subtotal" val={fmt(transferTax + mortgageTax)} subtotal />
            <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: 6 }}>{transferTaxNote}</p>

            <div style={{ marginTop: 20, padding: "16px 18px", background: "rgba(207,51,56,0.06)", borderRadius: 10, border: `1px solid rgba(207,51,56,0.15)` }}>
              <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 0 }}>Prepaid Items</h3>
              <Row label="12 Months Homeowner's Insurance" val={fmt(insurancePrepaid)} />
              <Row label={`Daily Interest (${daysRemaining} days × ${fmt(dailyInterest)})`} val={fmt(prepaidInterest)} />
              <Row label="Prepaids Subtotal" val={fmt(prepaidsTotal)} subtotal />
            </div>

            <div style={{ marginTop: 14, padding: "16px 18px", background: withAlpha(P.success, 0.07), borderRadius: 10, border: `1px solid ${withAlpha(P.success, 0.18)}` }}>
              <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 0 }}>Escrow Reserves</h3>

              {/* Escrow Waiver — Conv only. FHA/VA always require escrows. */}
              {program === "Conventional" ? (
                <div style={{ marginBottom: 12, padding: "10px 12px", background: P.white, borderRadius: 8, border: `1px solid ${P.creamDark}`, opacity: canWaiveEscrows ? 1 : 0.5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <label htmlFor={waiveEscrowsSelectId} style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: P.warmGrayLight }}>Waive Escrows?</label>
                    <select
                      id={waiveEscrowsSelectId}
                      value={waiveEscrows ? "yes" : "no"}
                      onChange={(e) => setWaiveEscrows(e.target.value === "yes")}
                      disabled={!canWaiveEscrows}
                      style={{ border: `1px solid ${P.creamDark}`, borderRadius: 6, background: P.cream, padding: "6px 28px 6px 10px", fontSize: 12, fontFamily: F.body, fontWeight: 700, color: P.text, outline: "none", cursor: canWaiveEscrows ? "pointer" : "not-allowed", appearance: "none", backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 12 12'%3E%3Cpath fill='%236F6860' d='M6 8L1 3h10z'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center" }}>
                      <option value="no">No — Standard Escrow</option>
                      <option value="yes">Yes — Waive Escrows</option>
                    </select>
                  </div>
                  <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: 6, lineHeight: 1.5 }}>
                    {canWaiveEscrows
                      ? "20%+ down required · You'll pay taxes and insurance directly when due (not collected at closing or monthly)"
                      : "Escrow waiver requires 20% or more down payment"}
                  </p>
                </div>
              ) : (
                <div style={{ marginBottom: 12, padding: "10px 12px", background: P.white, borderRadius: 8, border: `1px solid ${P.creamDark}` }}>
                  <p style={{ fontSize: 11, color: P.warmGray, lineHeight: 1.5, margin: 0 }}>
                    <strong style={{ color: P.navy }}>🔒 Escrows required.</strong> {program} loans require an escrow account for property taxes and homeowner's insurance for the life of the loan — escrow waiver is not permitted.
                  </p>
                </div>
              )}

              {escrowsWaived ? (
                <>
                  <p style={{ fontSize: 12, color: P.success, fontWeight: 600, textAlign: "center", padding: "12px 0" }}>✓ Escrows waived — no reserves collected at closing</p>
                  <Row label="Reserves Subtotal" val={fmt(0)} subtotal />
                </>
              ) : (
                <>
                  <Row label={`${taxReserveMonths} Months Property Tax`} val={fmt(taxReserves)} />
                  <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: -2, marginBottom: 4, paddingLeft: 0 }}>{usingMetroSchedule ? `${taxMetro} schedule` : UNVERIFIED_RESERVES_STATES.has(stateCode) ? `Approximate schedule (${stateCode})` : `${stateCode} schedule`} · closing in {closeDateObj.toLocaleString("en-US", { month: "long" })}</p>
                  <Row label="3 Months Insurance" val={fmt(insuranceReserves)} />
                  <Row label="Reserves Subtotal" val={fmt(reservesTotal)} subtotal />
                  <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: 6 }}>{UNVERIFIED_RESERVES_STATES.has(stateCode) ? `${stateCode} uses an approximate national reserve pattern — a precise impound matrix isn't yet available for this state. Reserve amounts may differ from your actual Loan Estimate. Confirm exact reserve requirements with your closing agent.` : `Tax reserve months follow the ${stateCode} prepaid schedule based on your closing month. This varies by state and protects the lender from a tax lien gap.`}</p>
                </>
              )}
            </div>

            <h3 style={{ fontFamily: F.display, fontSize: 18, color: headerColor, marginBottom: 12, marginTop: 24, textAlign: "center" }}>Total Closing Costs</h3>
            <div style={{ padding: "18px 20px", background: P.cream, borderRadius: 12, border: `2px solid ${PROG_COLOR}` }}>
              {/* Stack of subtotals */}
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, borderBottom: `1px solid ${P.creamDark}` }}>
                <span style={{ color: P.warmGray, fontWeight: 600 }}>Lender Fees</span>
                <span style={{ fontWeight: 700, color: P.text }}>{fmt(lenderTotal)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, borderBottom: `1px solid ${P.creamDark}` }}>
                <span style={{ color: P.warmGray, fontWeight: 600 }}>Title & Escrow</span>
                <span style={{ fontWeight: 700, color: P.text }}>{fmt(titleTotal)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, borderBottom: `1px solid ${P.creamDark}` }}>
                <span style={{ color: P.warmGray, fontWeight: 600 }}>Government & Recording</span>
                <span style={{ fontWeight: 700, color: P.text }}>{fmt(transferTax + mortgageTax)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, borderBottom: `1px solid ${P.creamDark}` }}>
                <span style={{ color: P.warmGray, fontWeight: 600 }}>Prepaid Items</span>
                <span style={{ fontWeight: 700, color: P.text }}>{fmt(prepaidsTotal)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, borderBottom: `2px solid ${P.warmGrayLight}` }}>
                <span style={{ color: P.warmGray, fontWeight: 600 }}>Escrow Reserves</span>
                <span style={{ fontWeight: 700, color: P.text }}>{fmt(reservesTotal)}</span>
              </div>

              {/* Grand total (excl. financed fee) */}
              <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0 6px", fontSize: 15 }}>
                <span style={{ color: P.navy, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, fontSize: 12 }}>Total Closing Costs</span>
                <span style={{ fontWeight: 700, color: PROG_COLOR, fontSize: 18, fontFamily: F.display }}>{fmt(closingCostsExFee)}</span>
              </div>

              {/* Financed fee section — FHA/VA only */}
              {upfrontFee > 0 && (
                <>
                  <div style={{ marginTop: 8, paddingTop: 12, borderTop: `1px dashed ${P.creamDark}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 12 }}>
                      <span style={{ color: P.warmGrayLight, fontStyle: "italic" }}>+ {upfrontLabel} (financed)</span>
                      <span style={{ fontWeight: 600, color: P.warmGrayLight, fontStyle: "italic" }}>{fmt(upfrontFee)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0 0", fontSize: 14 }}>
                      <span style={{ color: P.navy, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, fontSize: 11 }}>With Financed Fee</span>
                      <span style={{ fontWeight: 700, color: PROG_COLOR, fontSize: 16, fontFamily: F.display }}>{fmt(closingCostsIncFee)}</span>
                    </div>
                    <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: 6, lineHeight: 1.5 }}>The {upfrontLabel} is rolled into your loan — not paid in cash at closing.</p>
                  </div>
                </>
              )}
            </div>

            <h3 style={{ fontFamily: F.display, fontSize: 16, color: headerColor, marginBottom: 8, marginTop: 24 }}>Cash to Close Calculation</h3>
            <Row label="Down Payment" val={fmt(downAmt)} />
            <Row label="+ Total Closing Costs" val={fmt(closingCostsExFee)} />
            <div style={{ marginTop: 12, marginBottom: 4 }}>
              <CalcInput label="− Total Credits" value={totalCredits} onChange={setTotalCredits} prefix="$" step={500} comma />
              <p style={{ fontSize: 10, color: P.warmGrayLight, fontStyle: "italic", marginTop: 4, lineHeight: 1.5 }}>Combine earnest money already paid, <a href="/deep-dives/seller-concessions" style={{ color: P.warmGray, fontWeight: 600, textDecoration: "underline" }}>seller concessions</a>, lender credits, and any other credits into one total here.</p>
            </div>

            <div style={{ marginTop: 16, padding: "16px 18px", background: PROG_COLOR, borderRadius: 10, textAlign: "center" }}>
              <span style={{ display: "block", fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.6)", textTransform: "uppercase", letterSpacing: 0.8 }}>Total Cash Needed at Closing</span>
              <span style={{ fontFamily: F.display, fontSize: 36, color: "#fff" }}>{fmt(cashToClose)}</span>
            </div>

            {/* APR disclosure — Reg Z compliance for borrower comparison */}
            <div style={{ marginTop: 14, padding: "16px 18px", background: P.cream, borderRadius: 10, border: `1px solid ${P.creamDark}`, textAlign: "center" }}>
              <div style={{ marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, textTransform: "uppercase", color: P.warmGrayLight, display: "block", marginBottom: 4 }}>Estimated APR</span>
                <span style={{ fontFamily: F.display, fontSize: 30, color: PROG_COLOR, fontWeight: 600, display: "block" }}>{estimatedAPR.toFixed(3)}%</span>
                <span style={{ fontSize: 10, color: P.warmGrayLight, display: "block", marginTop: 4 }}>Note rate {Number(rate).toFixed(3)}% · {term}-year term</span>
              </div>
              <p style={{ fontSize: 11, lineHeight: 1.6, color: P.warmGray, marginTop: 8, paddingTop: 10, borderTop: `1px solid ${P.creamDark}`, textAlign: "left" }}>
                <strong style={{ color: P.navy }}>What is APR?</strong> The Annual Percentage Rate reflects your note rate plus lender fees, prepaid interest, upfront mortgage insurance, and monthly mortgage insurance premiums for the period required — expressed as an annual rate. APR is typically 0.10–0.75% higher than your note rate for Conventional loans and 0.40–1.00% higher for FHA/VA/USDA loans (due to upfront and monthly MI), and is the standard apples-to-apples comparison number across lenders. This estimate includes lender fees ({fmt(lenderTotal)}){upfrontFee > 0 ? `, upfront ${program === "FHA" ? "MIP" : program === "USDA" ? "USDA Guarantee Fee" : "VA funding fee"} (${fmt(upfrontFee)})` : ""}, prepaid interest ({fmt(prepaidInterest)}){aprMonthlyMI > 0 ? `, and monthly MI of ${fmt(aprMonthlyMI)} for ${aprMiMonths} months` : ""}. Title fees, taxes, and insurance are excluded per Reg Z Appendix J. <strong>Estimated APR is for educational purposes only — your actual APR will be disclosed on your Loan Estimate.</strong>
              </p>
            </div>
          </div>
        </div>
        )}

        <p style={{ fontSize: 11, color: P.warmGrayLight, textAlign: "center", marginTop: 24, lineHeight: 1.6 }}>
          {ratesLoaded ? `Rates auto-populated from Mortgage News Daily, rounded to the nearest 0.125% and bumped up 0.125% so the starting estimate stays conservative. ` : ""}APR estimate calculated per Reg Z Appendix J methodology — actual APR may vary based on final loan terms, points, and lender-specific fee structure. Estimates based on national averages and state-specific transfer tax conventions. Title fees vary by underwriter and county. Actual costs depend on lender, title company, and specific transaction. <strong>This is not a Loan Estimate or commitment to lend.</strong> NMLS #1119524.
        </p>
      </div>
      <MobileToolbar />
    </main>
  );
}
