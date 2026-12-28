// Page-fit rules for the printed quote (src/components/geeklog/quotes/printLayout.js).
// Expected values are worked by hand from the paper sizes: 96 CSS px per inch,
// 0.4in top and bottom margins, 16px kept free.
//   Legal:  (14 - 0.8) x 96 = 1267.2 -> 1267 - 16 = 1251 px
//   Letter: (11 - 0.8) x 96 = 979.2  -> 979 - 16  = 963 px
import { test } from "node:test";
import assert from "node:assert/strict";
import { usableHeightPx, pickFit, splitColumns, splitBlocksByRow, CONTENT_WIDTH_PX, DEFAULT_PAPER } from "../src/components/geeklog/quotes/printLayout.js";

test("paper sizes: Legal is the default, usable heights and content width", () => {
  assert.equal(DEFAULT_PAPER, "legal");
  assert.equal(usableHeightPx("legal"), 1251);
  assert.equal(usableHeightPx("letter"), 963);
  assert.equal(CONTENT_WIDTH_PX, 720); // 7.5in
});

test("pickFit: roomiest density that fits on one page", () => {
  assert.deepEqual(pickFit({ normal: 1251, compact: 1100, tight: 1000 }, "legal"), { density: "normal", pages: 1 });
  assert.deepEqual(pickFit({ normal: 1252, compact: 1251, tight: 1000 }, "legal"), { density: "compact", pages: 1 });
  assert.deepEqual(pickFit({ normal: 1300, compact: 1260, tight: 1251 }, "legal"), { density: "tight", pages: 1 });
  assert.deepEqual(pickFit({ normal: 1100, compact: 1000, tight: 963 }, "letter"), { density: "tight", pages: 1 });
});

test("pickFit: too long for one page flows onto more pages at the tightest density", () => {
  assert.deepEqual(pickFit({ normal: 1400, compact: 1300, tight: 1252 }, "legal"), { density: "tight", pages: 2 });
  assert.deepEqual(pickFit({ normal: 3000, compact: 2800, tight: 2600 }, "letter"), { density: "tight", pages: 3 });
});

test("pickFit: before measuring, assume one page at normal density", () => {
  assert.deepEqual(pickFit(null, "legal"), { density: "normal", pages: 1 });
  assert.deepEqual(pickFit({ normal: 0, compact: 0, tight: 0 }, "letter"), { density: "normal", pages: 1 });
});

test("splitColumns: balanced, order kept, ties make the left column taller", () => {
  assert.equal(splitColumns([]), 0);
  assert.equal(splitColumns([5]), 1);
  assert.equal(splitColumns([5, 5]), 1);
  assert.equal(splitColumns([4, 4, 4, 4]), 2);
  // [9 | 3,3,3] gives max 9; [9,3 | 3,3] gives 12. Best k = 1.
  assert.equal(splitColumns([9, 3, 3, 3]), 1);
  // 10,8 | 7,6,5 gives 18; 10 | 8,7,6,5 gives 26; 10,8,7 | 6,5 gives 25. k = 2.
  assert.equal(splitColumns([10, 8, 7, 6, 5]), 2);
  // Even split: [2,2 | 2,2].
  assert.equal(splitColumns([2, 2, 2, 2]), 2);
});

test("splitBlocksByRow: a long section continues in the right column", () => {
  // 800 with 7 rows, 1300 with 20 rows and a total, then an atomic recap.
  // Unit weights: 800 = 2.8 + 6 = 8.8; 1300 = 2.8 + 18 + 2.3 = 23.1; recap = 3 rows + 1.3 total + 1 box + 0.5 gap = 5.8.
  const [left, right] = splitBlocksByRow([{ rows: 7 }, { rows: 20, total: true }, { rows: 3, total: true, atomic: true }]);
  // Total 37.7. 800 plus the first 8 rows of 1300 on the left is 8.8 + 2.8 + 7 = 18.6 against 19.1;
  // one more row would make 19.6 against 18.1. So the cut is after row 8.
  assert.deepEqual(left, [{ block: 0, from: 0, to: 7, continued: false, total: false }, { block: 1, from: 0, to: 8, continued: false, total: false }]);
  assert.deepEqual(right, [{ block: 1, from: 8, to: 20, continued: true, total: true }, { block: 2, from: 0, to: 3, continued: false, total: true }]);
});

test("splitBlocksByRow: short sections stay whole", () => {
  const [left, right] = splitBlocksByRow([{ rows: 1 }, { rows: 1, total: true }]);
  assert.deepEqual(left, [{ block: 0, from: 0, to: 1, continued: false, total: false }]);
  assert.deepEqual(right, [{ block: 1, from: 0, to: 1, continued: false, total: true }]);
});

test("splitBlocksByRow: a split keeps at least two rows on each side", () => {
  // One section of 10 rows with a total: units 3.8 (rows 1-2 with heading), five single rows,
  // 3.3 (rows 9-10 with total); 13.1 in all. Rows 1-5 on the left is 6.8 against 6.3.
  const [left, right] = splitBlocksByRow([{ rows: 10, total: true }]);
  assert.deepEqual(left, [{ block: 0, from: 0, to: 5, continued: false, total: false }]);
  assert.deepEqual(right, [{ block: 0, from: 5, to: 10, continued: true, total: true }]);
  // Four rows a side: whole sections only (5.8 against 7.1 beats any split).
  const [l2, r2] = splitBlocksByRow([{ rows: 4 }, { rows: 4, total: true }]);
  assert.deepEqual(l2.map((p) => [p.block, p.from, p.to]), [[0, 0, 4]]);
  assert.deepEqual(r2.map((p) => [p.block, p.from, p.to]), [[1, 0, 4]]);
});
