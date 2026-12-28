// Page-fit rules for the printed quote. Pure functions, no React, so the node
// tests can load them.
//
// The printout is laid out for one page. Legal is the default paper, Letter
// is offered on the Print button. The page is measured on screen at print
// width before printing (see QuotePrint), then:
//   1. normal density if it fits on one page,
//   2. else compact (smaller fee rows), then tight (smaller rows throughout,
//      never under 8.5pt), whichever first fits,
//   3. otherwise tight over as many pages as it needs. The second disclosure
//      repeats in the footer of every page either way.

// CSS pixels per inch in print (Chrome lays out print at 96 px per inch).
export const PX_PER_IN = 96;

// Page margins in inches. Content width is the same on both papers.
export const PAGE_MARGIN_IN = { vertical: 0.4, horizontal: 0.5 };

export const PAPERS = {
  legal: { id: "legal", label: "Legal", widthIn: 8.5, heightIn: 14 },
  letter: { id: "letter", label: "Letter", widthIn: 8.5, heightIn: 11 },
};
export const DEFAULT_PAPER = "legal";

export const CONTENT_WIDTH_PX = Math.round((8.5 - 2 * PAGE_MARGIN_IN.horizontal) * PX_PER_IN);

// Kept free at the bottom of a page, so small differences between screen and
// print text rendering never push the last line onto a second page.
export const FIT_SAFETY_PX = 16;

export function usableHeightPx(paperId) {
  const p = PAPERS[paperId] || PAPERS[DEFAULT_PAPER];
  return Math.floor((p.heightIn - 2 * PAGE_MARGIN_IN.vertical) * PX_PER_IN) - FIT_SAFETY_PX;
}

// Densities from roomiest to tightest. QuotePrint defines the type sizes.
export const DENSITIES = ["normal", "compact", "tight"];

// heights: { normal, compact, tight } measured content heights in CSS px
// (footer included). Returns { density, pages }: the roomiest density that
// fits on one page, otherwise the tightest over as many pages as it needs.
// Before the first measurement it assumes the normal layout fits.
export function pickFit(heights, paperId) {
  const usable = usableHeightPx(paperId);
  if (!heights || !(heights.normal > 0)) return { density: "normal", pages: 1 };
  for (const d of DENSITIES) if (heights[d] > 0 && heights[d] <= usable) return { density: d, pages: 1 };
  const last = DENSITIES[DENSITIES.length - 1];
  return { density: last, pages: Math.max(2, Math.ceil(heights[last] / usable)) };
}

// Split an ordered list of blocks (each with a numeric weight) into two
// columns, keeping the order and never splitting a block: the left column
// takes the first k blocks. Picks the k that makes the taller column as short
// as possible; on a tie, the left column is the taller one.
export function splitColumns(weights) {
  const n = weights.length;
  if (n <= 1) return n;
  const total = weights.reduce((a, b) => a + b, 0);
  let best = 1, bestTall = Infinity, left = 0;
  for (let k = 1; k < n; k++) {
    left += weights[k - 1];
    const tall = Math.max(left, total - left);
    if (tall < bestTall || (tall === bestTall && left >= total - left)) { best = k; bestTall = tall; }
  }
  return best;
}

// Weight of a block in fee-row units: heading, rows, optional total row.
export function blockWeight({ rows = 0, heading = true, total = false, boxed = false }) {
  return (heading ? 1.3 : 0) + rows + (total ? 1.3 : 0) + (boxed ? 1 : 0) + 0.5;
}

// Two balanced columns for the itemized costs, where a section may continue
// from the bottom of the left column to the top of the right one. blocks:
// [{ rows, total, atomic }] in order (rows = row count; total = has a total
// row; atomic = never split, e.g. the boxed recap). A heading never sits alone
// at the bottom of a column, a total row never starts one, and a split leaves
// at least two rows of the section on each side (a section of three rows or
// fewer stays whole).
// Returns [left, right], each a list of { block, from, to, continued, total }
// (rows from..to-1 of that block; continued = the heading is a continuation).
export function splitBlocksByRow(blocks) {
  const units = [];
  blocks.forEach((b, i) => {
    if (b.atomic || b.rows <= 3) {
      units.push({ block: i, from: 0, to: b.rows, weight: blockWeight({ rows: b.rows, total: b.total, boxed: b.atomic, heading: !b.atomic }) });
      return;
    }
    // First two rows with the heading, last two rows with the total.
    units.push({ block: i, from: 0, to: 2, weight: 2 + 1.3 + 0.5 });
    for (let k = 2; k < b.rows - 2; k++) units.push({ block: i, from: k, to: k + 1, weight: 1 });
    units.push({ block: i, from: b.rows - 2, to: b.rows, weight: 2 + (b.total ? 1.3 : 0) });
  });
  const cut = splitColumns(units.map((u) => u.weight));
  const group = (list) => {
    const out = [];
    for (const u of list) {
      const prev = out[out.length - 1];
      if (prev && prev.block === u.block) prev.to = u.to;
      else out.push({ block: u.block, from: u.from, to: u.to });
    }
    return out.map((p) => ({ ...p, continued: p.from > 0, total: !!blocks[p.block].total && p.to === blocks[p.block].rows }));
  };
  return [group(units.slice(0, cut)), group(units.slice(cut))];
}
