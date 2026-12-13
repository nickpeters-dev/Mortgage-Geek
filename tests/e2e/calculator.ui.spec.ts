// Calculator features beyond the payment math: "Start with a payment" mode,
// the show/hide program toggles (saved on the device), and the loan-limit
// warning.
//
// Expected values come from tests/e2e/fixtures/expected.json, written by the
// Python reference (tests/reference/e2e_expected.py):
//   paymentMode  an independent price solver (bisection in exact decimals) with
//                its tolerance stated; a program whose price lands on a $500
//                rounding edge is recorded as null and not asserted.
//   loanLimits   read from the FHFA 2026 and HUD CY2026 extracts in scripts/data.
import { test, expect } from "./support/test";
import { CalculatorPage, PROGRAMS, type Program } from "./support/calculator";
import { readFileSync } from "node:fs";

type Solved = { price: number | null; priceText?: string; total?: string; ambiguous: boolean };
type PaymentMode = {
  target: number;
  primary: Program;
  programs: Record<Program, Solved>;
  afterSwitchBack: { homePrice: string; taxes: string; insurance: string; totals: Record<Program, string> };
};
type LimitExp = { over: boolean; limit: string; loan: string; neededDown?: string };
type LimitCase = { id: string; title: string; metro: string; price: number; downAmt: number; expected: Record<"Conventional" | "FHA", LimitExp> };
const fixture = JSON.parse(readFileSync(new URL("./fixtures/expected.json", import.meta.url), "utf8")) as {
  paymentMode: Record<string, PaymentMode>;
  loanLimits: { cases: LimitCase[] };
};
const limitCase = (id: string) => fixture.loanLimits.cases.find((c) => c.id === id)!;

const fmtTarget = (n: number) => n.toLocaleString("en-US");

// A3. Each card shows its own solved price; the price box under the target
// shows the selected ("primary") program's price and its payment at that price.
async function expectPaymentMode(calc: CalculatorPage, pm: PaymentMode) {
  await expect(calc.page.getByLabel("Target Monthly Payment", { exact: true })).toHaveValue(fmtTarget(pm.target));
  for (const program of PROGRAMS) {
    const e = pm.programs[program];
    if (e.ambiguous) continue; // on a $500 rounding edge: see e2e_expected.py
    await expect(calc.solvedPrice(program), `${program} solved price`).toHaveText(`~${e.priceText}`);
    await expect(calc.total(program), `${program} payment at its solved price`).toHaveText(e.total!);
  }
  const primary = pm.programs[pm.primary];
  await expect(calc.estimatedPrice).toHaveText(primary.priceText!);
  await expect(calc.estimatedPriceNote).toHaveText(`at about ${primary.total}/mo`);
}

test.describe("A3: payment mode (start with a target monthly payment)", () => {
  test("a $2,500 target shows the solved price, and switching back to price mode keeps it", async ({ page }) => {
    const pm = fixture.paymentMode["2500"];
    const calc = new CalculatorPage(page);
    await calc.open();
    // The page solves the shared price for the selected program, so select it
    // first (desktop would otherwise pick the cheapest card, mobile Conventional).
    await calc.select(pm.primary);
    await calc.setMode("Payment");
    await calc.setTargetPayment(pm.target);
    await expectPaymentMode(calc, pm);

    await calc.setMode("Price");
    const back = pm.afterSwitchBack;
    // The primary program's solved price is now the home price, and escrow
    // follows it.
    await expect(page.getByLabel("Home Price", { exact: true })).toHaveValue(back.homePrice);
    await expect(page.getByLabel("Monthly Amount", { exact: true })).toHaveValue(back.taxes);
    await expect(page.getByLabel("Homeowners Ins. (est.)", { exact: true })).toHaveValue(back.insurance);
    for (const program of PROGRAMS) {
      await expect(calc.total(program), `${program} at the home price`).toHaveText(back.totals[program]);
    }
    // Payment-mode boxes are gone.
    await expect(calc.results.getByText("Purchase price", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Estimated purchase price", { exact: true })).toBeHidden();
    await calc.expectNoBrokenNumbers();
  });

  test("typing a new target re-solves every program's price", async ({ page }) => {
    const pm = fixture.paymentMode["3050"];
    const calc = new CalculatorPage(page);
    await calc.open();
    await calc.select(pm.primary);
    await calc.setMode("Payment");
    await calc.setTargetPayment(pm.target);
    await expectPaymentMode(calc, pm);
    await calc.setMode("Price");
    await expect(page.getByLabel("Home Price", { exact: true })).toHaveValue(pm.afterSwitchBack.homePrice);
    for (const program of PROGRAMS) await expect(calc.total(program)).toHaveText(pm.afterSwitchBack.totals[program]);
  });
});

test.describe("B5: hidden programs stay hidden on this device", () => {
  const STORAGE_KEY = "mg_calc_visible_programs";
  const saved = (page: import("@playwright/test").Page) =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), STORAGE_KEY);

  test("hide FHA, reload, FHA is still hidden", async ({ page }) => {
    const calc = new CalculatorPage(page);
    await calc.open();
    const toggle = calc.programToggle("FHA");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toHaveAccessibleName("FHA — hidden, click to show");
    await expect(calc.card("FHA")).toHaveCount(0);
    await expect.poll(() => saved(page)).toEqual(["Conventional", "VA", "USDA"]);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(calc.card("FHA")).toHaveCount(0);
    for (const program of ["Conventional", "VA", "USDA"] as const) {
      await expect(calc.card(program)).toBeVisible();
      await expect(calc.programToggle(program)).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("the last visible program cannot be hidden", async ({ page }) => {
    const calc = new CalculatorPage(page);
    await calc.open();
    for (const program of ["Conventional", "VA", "USDA"] as const) {
      await calc.programToggle(program).click();
      await expect(calc.programToggle(program)).toHaveAttribute("aria-pressed", "false");
    }
    // The last one is disabled, so a tap cannot empty the results.
    const last = calc.programToggle("FHA");
    await expect(last).toBeDisabled();
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(calc.card("FHA")).toBeVisible();
    await expect(calc.results.getByTestId("monthly-total")).toHaveCount(1);
    await expect.poll(() => saved(page)).toEqual(["FHA"]);

    // A saved selection of one program is restored as is.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
    await expect(calc.card("FHA")).toBeVisible();
    await expect(calc.card("Conventional")).toHaveCount(0);
    await expect(last).toBeDisabled();

    // Showing a second program makes FHA hideable again.
    await calc.programToggle("VA").click();
    await expect(last).toBeEnabled();
    await expect.poll(() => saved(page)).toEqual(["FHA", "VA"]);
  });
});

test.describe("B6: loan-limit warning (Tennessee; FHFA 2026 and HUD CY2026)", () => {
  // VA is not asserted: VA has had no county loan limit for borrowers with full
  // entitlement since 2020 (O-5, under review), yet the page shows VA "Over Loan
  // Limit" at the same limit as Conventional. USDA has no loan limit.
  async function expectLimits(calc: CalculatorPage, c: LimitCase) {
    for (const program of ["Conventional", "FHA"] as const) {
      const e = c.expected[program];
      const card = calc.card(program);
      if (e.over) {
        await expect(card, `${program} over the limit`).toContainText("Over Loan Limit");
        await expect(card).toContainText(`Exceeds ${c.metro} ${program} Limit`);
        await expect(card).toContainText(`The ${program} loan limit for this area is ${e.limit}. Your current loan amount of ${e.loan} exceeds it.`);
        await expect(card).toContainText(`Increase down payment to at least ${e.neededDown}`);
        await expect(card.getByTestId("monthly-total")).toHaveCount(0);
      } else {
        await expect(calc.total(program), `${program} within the limit shows a payment`).toHaveText(/^\$[\d,]+$/);
        await expect(card).not.toContainText("Over Loan Limit");
      }
    }
    await expect(calc.total("USDA")).toHaveText(/^\$[\d,]+$/);
  }

  for (const id of ["davidson-at-limit", "davidson-over-by-1", "knox-fha-over"]) {
    test(`${id}: ${limitCase(id).title}`, async ({ page }) => {
      const c = limitCase(id);
      const calc = new CalculatorPage(page);
      await calc.open();
      await calc.set({ price: c.price, metro: c.metro, downAmt: c.downAmt });
      await expect(page.getByLabel("Down Payment $", { exact: true })).toHaveValue(c.downAmt.toLocaleString("en-US"));
      await expectLimits(calc, c);
      await calc.expectNoBrokenNumbers();
    });
  }

  // Suspected defect (reported 2026-11-28, not yet logged): Maury and Robertson
  // counties are in the Nashville MSA (CBSA 34980) in both the FHFA 2026 and HUD
  // CY2026 files ($1,029,250), but src/data/taxRates.js gives them no limits, so
  // the page applies the national defaults ($832,750 conforming, $541,287 FHA)
  // and shows "Over Loan Limit" for a $900,000 loan.
  for (const id of ["maury-nashville-msa", "robertson-nashville-msa"]) {
    test.fixme(`${id}: ${limitCase(id).title}`, async ({ page }) => {
      const c = limitCase(id);
      const calc = new CalculatorPage(page);
      await calc.open();
      await calc.set({ price: c.price, metro: c.metro, downAmt: c.downAmt });
      await expectLimits(calc, c);
    });
  }
});
