import { useState, useEffect, useRef } from "react";
import { T, FF, greenFor } from "./gl2Tokens";
import { withAlpha } from "../../utils/format";

// Geek Log 2.0 primitives, ported from the CD handoff (gl2-components). The
// prototype's StatusBar and fixed-size Screen frame are intentionally dropped;
// the real page fills the viewport. The tap-pop keyframes (gl-pop) live in the
// page's <style>. No em-dashes in copy.

// ---------- Wordmark lockup ---------- (the main-site mg-lockup: MG monogram +
// stacked Mortgage / Geek. MORTGAGE = DM Sans 700, GEEK = Archivo 800 in true
// Arrow Red. `height` is the monogram height in px; the type scales from it.)
//
// The MG mark is inlined (from /assets/mg-mark-cream-truered-sm.svg) rather than
// referenced by <img> so it rasterizes reliably in the html-to-image story-card
// export on mobile WebKit. Colors come from the scoped Geek Log tokens.
export function MgMark({ height }) {
  return (
    <svg
      width={Math.round(height * (548 / 680))} height={height} viewBox="236 368 548 680"
      xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
      shapeRendering="geometricPrecision" style={{ display: "block", flexShrink: 0 }}
    >
      <path fill={T.cream} fillRule="evenodd" d="M 511 369 L 698 499 L 640 543 L 511 455 L 382 542 L 322 500 Z M 237 1047 L 312 1047 L 312 624 L 510 769 L 706 624 L 707 752 L 782 752 L 783 476 L 511 675 L 237 476 Z M 412 734 C 386 774 368 815 368 858 C 368 964 452 1046 520 1047 L 782 1047 L 782 824 L 621 824 C 608 809 589 799 569 799 C 540 799 517 823 517 856 C 517 889 543 912 573 912 C 594 912 610 902 621 886 L 650 886 L 650 907 L 677 907 L 677 886 L 706 886 L 707 969 L 541 970 C 485 970 445 920 445 857 C 445 826 456 799 473 778 L 415 735 Z M 554.4 839 C 563.2 839 570.4 846.2 570.4 855 C 570.4 863.8 563.2 871 554.4 871 C 545.6 871 538.4 863.8 538.4 855 C 538.4 846.2 545.6 839 554.4 839 Z" />
      <rect x="470" y="523" width="81" height="81" fill={T.red} />
    </svg>
  );
}

// The green Geek Log icon doubling as the Settings door - the header mark on
// Today, Week, and YTD. One component so the size and behavior cannot drift.
export function SettingsMark({ onClick, size = 28 }) {
  return (
    <button type="button" onClick={onClick} aria-label="Settings"
      style={{ flex: "0 0 auto", background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex" }}>
      <img src="/geeklog/icon-96.png" alt="" width={size} height={size} style={{ display: "block", borderRadius: 7 }} />
    </button>
  );
}

export function Wordmark({ height = 24 }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: height * 0.24 }}>
      <MgMark height={height} />
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1, transform: `translateY(${height * 0.05}px)` }}>
        <span style={{ fontFamily: FF.mark1, fontWeight: 700, fontSize: height * 0.24, letterSpacing: "0.24em", textTransform: "uppercase", color: T.cream }}>Mortgage</span>
        <span style={{ fontFamily: FF.mark2, fontWeight: 800, fontSize: height * 0.6, letterSpacing: "-0.01em", textTransform: "uppercase", color: T.red, marginTop: height * 0.05 }}>Geek</span>
      </div>
    </div>
  );
}

// ---------- Eyebrow label ----------
export function Eyebrow({ children, color = T.dim, size = 11, style }) {
  return (
    <div style={{ fontFamily: FF.body, fontWeight: 600, fontSize: size, letterSpacing: "0.16em", textTransform: "uppercase", color, ...style }}>
      {children}
    </div>
  );
}

// ---------- Card shell ----------
export function Card({ children, pad = 16, style }) {
  return (
    <div style={{ background: T.surface, borderRadius: 15, padding: pad, boxShadow: `inset 0 0 0 1px ${T.line}`, ...style }}>
      {children}
    </div>
  );
}

// ---------- Tap target ----------
// One tap on the body increments. The 48px column at right decrements. Both are
// >= 44px tall. Green fills in as the count climbs.
export function TapTarget({ label, count, ceiling = 8, onInc, onDec, height = 64 }) {
  const [hot, setHot] = useState(false);
  const [cold, setCold] = useState(false);
  const [pulse, setPulse] = useState(0);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  function inc() {
    onInc && onInc();
    setPulse((p) => p + 1);
    setHot(true);
    later(() => setHot(false), 300);
  }
  function dec(e) {
    e.stopPropagation();
    if (!count) return;
    onDec && onDec();
    setCold(true);
    later(() => setCold(false), 240);
  }

  const fill = greenFor(count, ceiling);
  const on = count > 0;

  return (
    <div
      onClick={inc}
      style={{
        position: "relative", height, borderRadius: 13, overflow: "hidden",
        background: cold ? T.surfaceHi : T.surface, cursor: "pointer", userSelect: "none",
        transform: hot ? "scale(0.994)" : "scale(1)",
        transition: "transform .14s cubic-bezier(.2,.8,.3,1), background .18s ease",
        boxShadow: hot
          ? `inset 0 0 0 1px ${T.green}, 0 0 26px rgba(47,191,113,.30)`
          : `inset 0 0 0 1px ${on ? "rgba(47,191,113,.26)" : T.line}`,
      }}
    >
      <div style={{ position: "absolute", inset: 0, width: `${fill * 100}%`, background: "linear-gradient(90deg, rgba(47,191,113,.26) 0%, rgba(47,191,113,.05) 100%)", transition: "width .34s cubic-bezier(.2,.8,.3,1)" }} />
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: on ? T.green : "transparent", transition: "background .2s ease" }} />

      <div style={{ position: "relative", height: "100%", display: "flex", alignItems: "center" }}>
        <div style={{ flex: 1, minWidth: 0, paddingLeft: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ fontFamily: FF.body, fontWeight: 600, fontSize: 16.5, color: T.cream, letterSpacing: "-0.005em" }}>{label}</span>
            {count >= ceiling && <span aria-hidden="true" style={{ color: T.greenBright, fontSize: 12, fontWeight: 700 }}>{"✓"}</span>}
          </div>
          {/* Tally track: one pip per ceiling slot; counts past the ceiling
              append translucent extras (capped at six) so overflow stays
              visible instead of silently maxing out. */}
          <div style={{ display: "flex", gap: 3, marginTop: 7 }}>
            {Array.from({ length: Math.min(Math.max(ceiling, count), ceiling + 6) }, (_, i) => (
              <span key={i} style={{ width: 15, height: 6, borderRadius: 3, background: i < count ? (count >= ceiling ? T.greenBright : T.green) : "rgba(255,254,251,0.10)", opacity: i >= ceiling ? 0.6 : 1, transition: "background .25s ease" }} />
            ))}
          </div>
        </div>
        <div key={pulse} style={{ fontFamily: FF.body, fontWeight: 700, fontSize: 27, lineHeight: 1, color: count >= ceiling ? T.greenBright : on ? T.cream : T.dimmer, fontVariantNumeric: "tabular-nums", paddingRight: 14, minWidth: 46, textAlign: "right", animation: pulse ? "gl-pop .3s cubic-bezier(.2,.9,.3,1)" : "none" }}>{count}</div>
        <div onClick={dec} style={{ width: 48, height: "100%", display: "flex", alignItems: "center", justifyContent: "center", borderLeft: `1px solid ${T.lineSoft}`, cursor: count ? "pointer" : "default" }}>
          <div style={{ width: 15, height: 1.5, borderRadius: 1, background: cold ? T.cream : (count ? T.dim : T.faint), transition: "background .16s ease" }} />
        </div>
      </div>
    </div>
  );
}

// ---------- Pillar section ----------
export function Pillar({ title, total, ceilingTotal = null, note, children, gap = 8 }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: note ? 4 : 9 }}>
        <Eyebrow size={11}>{title}</Eyebrow>
        <div style={{ fontFamily: FF.body, fontWeight: 700, fontSize: 15, color: total > 0 ? T.green : T.dimmer, fontVariantNumeric: "tabular-nums" }}>
          {total}{ceilingTotal != null && <span style={{ fontWeight: 500, fontSize: 12, color: "rgba(255,254,251,0.28)" }}> of {ceilingTotal}</span>}
        </div>
      </div>
      {note && (
        <div style={{ fontFamily: FF.body, fontWeight: 400, fontSize: 11.5, color: T.dimmer, marginBottom: 9, letterSpacing: "0.01em" }}>{note}</div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap }}>{children}</div>
    </div>
  );
}

// ---------- Week progress ----------
export function WeekBar({ value, target, thickness = 8, showCaption = true, big = false, pulse = 0 }) {
  const pct = Math.min(1, value / target);
  const over = value >= target;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: big ? 14 : 8 }}>
        <Eyebrow size={big ? 12 : 10.5}>Conversations this week</Eyebrow>
        <div style={{ fontFamily: FF.body, fontVariantNumeric: "tabular-nums" }}>
          <span style={{ fontWeight: 700, fontSize: big ? 20 : 14, color: over ? T.greenBright : T.cream }}>{value}</span>
          <span style={{ fontWeight: 500, fontSize: big ? 16 : 13, color: T.dimmer }}> / {target}</span>
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <div style={{ height: thickness, borderRadius: thickness / 2, background: "rgba(255,254,251,0.08)", overflow: "hidden", boxShadow: `inset 0 0 0 1px ${T.lineSoft}` }}>
          <div style={{ height: "100%", width: `${pct * 100}%`, borderRadius: thickness / 2, background: `linear-gradient(90deg, ${T.greenDeep} 0%, ${T.green} 62%, ${T.greenBright} 100%)`, boxShadow: "0 0 18px rgba(47,191,113,.42)", transition: "width .4s cubic-bezier(.2,.8,.3,1)" }} />
        </div>
        {pulse ? <div key={pulse} aria-hidden="true" style={{ position: "absolute", inset: -3, borderRadius: thickness, boxShadow: `0 0 26px 6px ${T.greenBright}`, animation: "gl-barpulse .6s ease both", pointerEvents: "none" }} /> : null}
      </div>
      {showCaption && (
        <div style={{ marginTop: big ? 12 : 7, fontFamily: FF.body, fontWeight: 500, fontSize: big ? 13.5 : 11.5, color: T.dim, letterSpacing: "0.01em" }}>
          {over ? `Target cleared. ${value - target} over.` : `${target - value} to go.`}
        </div>
      )}
    </div>
  );
}

// ---------- Seven day strip ---------- (values = conversations per day)
export function DayStrip({ days, todayIndex, size = 34 }) {
  const letters = ["S", "M", "T", "W", "T", "F", "S"];
  const peak = Math.max(...days, 1);
  return (
    <div style={{ display: "flex", gap: 7, justifyContent: "space-between" }}>
      {days.map((n, i) => {
        const isToday = i === todayIndex;
        const future = i > todayIndex;
        const intensity = n ? 0.22 + 0.78 * (n / peak) : 0;
        return (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <div style={{
              width: "100%", height: size, borderRadius: 9,
              background: n ? `rgba(47,191,113,${intensity * 0.85})` : (future ? "transparent" : "rgba(255,254,251,0.05)"),
              boxShadow: isToday ? `inset 0 0 0 1.5px ${T.greenBright}` : `inset 0 0 0 1px ${future ? T.lineSoft : T.line}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: FF.body, fontWeight: 700, fontSize: 13, color: n ? T.cream : T.faint, fontVariantNumeric: "tabular-nums",
            }}>{n || ""}</div>
            <div style={{ fontFamily: FF.body, fontWeight: 600, fontSize: 10, letterSpacing: "0.08em", color: isToday ? T.greenBright : T.dimmer }}>{letters[i]}</div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Bottom tab bar ---------- (safe-area padding for the home indicator)
//
// Icon-based bar (design handoff, option 1c "active tab expands to icon + label"):
// every tab shows its glyph; the active tab expands into a pill with its label on
// an accent tint. Inactive tabs share the width (flex-grow 1); the active pill is
// content-sized (flex-grow 0). The pill's width + background animate 180ms on tab
// change (flex-grow, padding, and the label's max-width); the glyphs never scale.
// Colors from the Geek Log tokens: active = greenBright, inactive = dimmer.

// The five nav glyphs, 24-viewBox rendered at 22px, stroke:currentColor so they
// take the tab's color. Recreated from the supplied SVG assets.
// Week / Year toggle inside the Stats tab (the Week and YTD tabs folded into
// one). Same pill treatment as the active TabBar tab.
export function StatsToggle({ view, onChange }) {
  const opts = [{ id: "week", label: "This Week" }, { id: "year", label: "This Year" }];
  return (
    <div role="tablist" aria-label="Stats range" style={{ display: "flex", justifyContent: "center", padding: "0 20px 12px" }}>
      <div style={{ display: "flex", gap: 4, padding: 4, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 999 }}>
        {opts.map((o) => {
          const on = view === o.id;
          return (
            <button key={o.id} type="button" role="tab" aria-selected={on} onClick={() => onChange(o.id)}
              style={{ border: "none", borderRadius: 999, padding: "7px 16px", fontFamily: FF.body, fontSize: 12.5, fontWeight: 700, cursor: "pointer", background: on ? withAlpha(T.greenBright, 0.15) : "none", color: on ? T.greenBright : T.dim, transition: "background 180ms ease-out, color 180ms ease-out" }}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TabGlyph({ id, size = 22 }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, style: { display: "block", flex: "none" } };
  switch (id) {
    case "today":
      return (<svg {...common}><rect x="3.25" y="4.75" width="17.5" height="16" rx="3.2" /><path d="M3.25 9.6h17.5M8.2 3.1v3.4M15.8 3.1v3.4" /><circle cx="12" cy="15.1" r="1.85" fill="currentColor" stroke="none" /></svg>);
    case "prospecting":
      return (<svg {...common}><circle cx="9.4" cy="8.6" r="3.3" /><path d="M3.6 19.9c0-3.25 2.6-5.4 5.8-5.4s5.8 2.15 5.8 5.4" /><path d="M18.6 7.1v5M16.1 9.6h5" /></svg>);
    case "leads":
      return (<svg {...common}><path d="M3.4 4.4h17.2l-6.7 7.7v6.1l-3.8 2v-8.1L3.4 4.4Z" /></svg>);
    case "stats":
    case "ytd":
      return (<svg {...common}><path d="M3.6 16.9 9.2 11.3l3.4 3.4 7.8-7.8" /><path d="M15.4 6.9h5v5" /><path d="M3.6 20.6h17" /></svg>);
    case "quotes":
      return (<svg {...common}><path d="M6.2 2.9h8.2l4.4 4.4v12.4a1.4 1.4 0 0 1-1.4 1.4H6.2a1.4 1.4 0 0 1-1.4-1.4V4.3a1.4 1.4 0 0 1 1.4-1.4Z" /><path d="M14.2 3.1v4.4h4.4M8.4 12.2h7.2M8.4 16h4.6" /></svg>);
    case "followups":
      return (<svg {...common}><path d="M12 3.4a5.9 5.9 0 0 0-5.9 5.9c0 4.4-1.55 5.7-1.55 5.7h14.9s-1.55-1.3-1.55-5.7A5.9 5.9 0 0 0 12 3.4Z" /><path d="M9.9 18.1a2.25 2.25 0 0 0 4.2 0" /></svg>);
    default:
      return null;
  }
}

export function TabBar({ active, onChange }) {
  const tabs = [
    { id: "today", label: "Today" },
    { id: "prospecting", label: "Prospects" },
    { id: "leads", label: "Leads" },
    { id: "stats", label: "Stats" },
    { id: "followups", label: "Pipeline" },
  ];
  const tint = withAlpha(T.greenBright, 0.15);
  const EASE = "180ms ease-out";
  return (
    <div style={{ flex: "0 0 auto", borderTop: `1px solid ${T.line}`, background: T.bg1, paddingBottom: "max(8px, calc(env(safe-area-inset-bottom, 0px) - 12px))" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 12px 0" }}>
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange && onChange(t.id)}
              aria-label={t.label}
              aria-current={on ? "page" : undefined}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center",
                minHeight: 44, border: "none", borderRadius: 22, cursor: "pointer",
                background: on ? tint : "transparent",
                color: on ? T.greenBright : T.dimmer,
                flexGrow: on ? 0 : 1, flexShrink: on ? 0 : 1, flexBasis: "auto",
                padding: on ? "0 14px" : "0 6px",
                transition: `flex-grow ${EASE}, background-color ${EASE}, padding ${EASE}, color ${EASE}`,
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <TabGlyph id={t.id} />
              <span
                aria-hidden="true"
                style={{
                  overflow: "hidden", whiteSpace: "nowrap",
                  maxWidth: on ? 130 : 0, opacity: on ? 1 : 0, marginLeft: on ? 8 : 0,
                  fontFamily: FF.body, fontWeight: 600, fontSize: 13, color: "inherit",
                  transition: `max-width ${EASE}, opacity ${EASE}, margin-left ${EASE}`,
                }}
              >
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
