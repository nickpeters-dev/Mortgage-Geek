// F1: no sideways scrolling. On a phone, a page wider than the screen scrolls
// sideways and hides content off the edge; most visitors are on phones.
//
// The rule (document width <= window width) holds at any width, so it runs in
// both browser projects: mobile-webkit (iPhone 13, the plan's target) and
// desktop-chromium (a cheap extra check of the 1280px layout).
//
// The route list is read from react-router.config.js, as in smoke.spec.ts, so a
// new public route is covered automatically.
//
// expect.poll, not a one-off read: right after hydration some pages are briefly
// wider than the screen (under 50 ms, observed on /deep-dives) while the page's
// own CSS takes over. What a visitor scrolls is the settled layout; a page that
// stays too wide still fails after the poll's timeout.
import { test, expect, gotoHydrated } from "./support/test";
import { CalculatorPage } from "./support/calculator";
import routerConfig from "../../react-router.config.js";
import type { Page } from "@playwright/test";

const PUBLIC_ROUTES: string[] = routerConfig.prerender;

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const path of PUBLIC_ROUTES) {
  test(`${path}: no sideways scrolling`, async ({ page }) => {
    await gotoHydrated(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect.poll(() => overflow(page), "document wider than the window by (px)").toBeLessThanOrEqual(0);
  });
}

// The calculator's <body> clips sideways overflow (overflow-x: hidden), so the
// document width alone would miss a card pushed past the screen edge: it would
// be cut off, not scrollable. So this also checks that every result card and
// every input sits inside the window.
async function offscreen(page: Page) {
  return page.evaluate(() => {
    const w = window.innerWidth;
    const els = [
      ...document.querySelectorAll('[role="group"][aria-label="Monthly payment by loan program"] > *'),
      ...document.querySelectorAll("main input, main select"),
    ];
    return els
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.left < -0.5 || r.right > w + 0.5))
      .map(({ el, r }) => `${el.tagName} ${el.getAttribute("aria-label") ?? el.id} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
  });
}

test("calculator with very long values typed in stays within the screen", async ({ page }) => {
  const calc = new CalculatorPage(page);
  await calc.open();
  // The longest values the fields accept: an 8-digit price, 6- and 5-digit
  // escrow, a high rate. Conventional, FHA and VA go over the loan limit (long
  // dollar amounts in the warning); USDA shows a 7-digit monthly total.
  await calc.set({ price: 99999999, downPct: 20, rates: { USDA: "19.875" }, insurance: 999999, hoa: 99999 });
  await expect(calc.total("USDA")).toHaveText(/^\$\d,\d{3},\d{3}$/);
  await expect(calc.card("VA")).toContainText("$79,999,999");

  // The layout under test: phone cards are plain groups; the desktop cockpit
  // has a "Loan results" region with button cards.
  if (calc.isDesktop) {
    await expect(page.getByRole("region", { name: "Loan results" })).toBeVisible();
  } else {
    await expect(page.getByRole("region", { name: "Loan results" })).toHaveCount(0);
    await expect(calc.results.getByRole("group", { name: "USDA", exact: true })).toBeVisible();
  }

  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await expect.poll(() => offscreen(page)).toEqual([]);

  // Payment mode with an out-of-range target (the note replaces the price box).
  await calc.setMode("Payment");
  await calc.setTargetPayment(99999999);
  await expect(page.getByText("That payment is above the range this tool covers. Try a lower amount.")).toBeVisible();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await expect.poll(() => offscreen(page)).toEqual([]);
  await calc.expectNoBrokenNumbers();
});
