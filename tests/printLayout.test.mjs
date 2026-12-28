// Page-fit rules for the printed quote (src/components/geeklog/quotes/printLayout.js).
// Expected values are worked by hand from the paper sizes: 96 CSS px per inch,
// 0.4in top and bottom margins, 16px kept free.
//   Legal:  (14 - 0.8) x 96 = 1267.2 -> 1267 - 16 = 1251 px
//   Letter: (11 - 0.8) x 96 = 979.2  -> 979 - 16  = 963 px
import { test } from "node:test";
import assert from "node:assert/strict";
import { usableHeightPx, pickFit, splitColumns, CONTENT_WIDTH_PX, DEFAULT_PAPER } from "../src/components/geeklog/quotes/printLayout.js";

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
