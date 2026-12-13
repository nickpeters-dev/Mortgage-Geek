// E3: the calculator hands saved scenarios to the Loan Comparison page
// (/compare) through localStorage ("mg_compare_scenarios").
//
// The scenario is BVA-10 from tests/e2e/fixtures/expected.json ($400,000, 10%
// down, 30 years, fixture rates, $300 taxes, $100 insurance), so every amount
// /compare shows is checked against the Python reference, not against what the
// calculator happened to display. FHA and Conventional are saved because they
// differ in every line that matters: upfront fee, financed loan, MI, total.
import { test, expect, gotoHydrated } from "./support/test";
import { CalculatorPage, type Program } from "./support/calculator";
import { readFileSync } from "node:fs";
import type { Locator } from "@playwright/test";

type Exp = { rate: string; baseLoan: string; totalLoan: string; pi: string; mi: string | null; upfront: string | null; upfrontLabel: string | null; total: string };
type Scenario = { id: string; price: number; downPct: string; term: 15 | 30; rates: Record<Program, string>; taxes: number; insurance: number; expected: Record<Program, Exp> };
const { scenarios } = JSON.parse(readFileSync(new URL("./fixtures/expected.json", import.meta.url), "utf8")) as { scenarios: Scenario[] };
const s = scenarios.find((x) => x.id === "BVA-10")!;

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

// Each row on a /compare card is a label span followed by its value span.
const row = (card: Locator, label: string) =>
  card.getByText(label, { exact: true }).locator("xpath=following-sibling::span[1]");

async function expectSavedCard(card: Locator, program: Program) {
  const e = s.expected[program];
  await expect(card).toContainText(`${program} · ${s.term}yr`);
  await expect(card).toContainText(`${e.total}/mo`);
  await expect(card).toContainText(`${money(s.price)} · ${s.downPct}% down · ${e.rate}%`);
  await expect(row(card, "Home Price")).toHaveText(money(s.price));
  await expect(row(card, "Down Payment")).toHaveText(`${money((s.price * Number(s.downPct)) / 100)} (${s.downPct}%)`);
  await expect(row(card, "Base Loan Amount")).toHaveText(e.baseLoan);
  if (e.upfront) {
    await expect(row(card, e.upfrontLabel!)).toHaveText(`+ ${e.upfront}`);
    await expect(row(card, "Total Loan (financed)")).toHaveText(e.totalLoan);
  } else {
    await expect(card.getByText("Total Loan (financed)", { exact: true })).toHaveCount(0);
  }
  await expect(row(card, "Principal & Interest")).toHaveText(`${e.pi}/mo`);
  if (e.mi) await expect(row(card, "Mortgage Insurance")).toHaveText(`${e.mi}/mo`);
  await expect(row(card, "Property Tax")).toHaveText(`${money(s.taxes)}/mo`);
  await expect(row(card, "Insurance")).toHaveText(`${money(s.insurance)}/mo`);
  await expect(row(card, "Total Payment")).toHaveText(`${e.total}/mo`);
}

test("E3: scenarios saved in the calculator appear on /compare with the saved values", async ({ page }) => {
  const calc = new CalculatorPage(page);
  await calc.open();
  await calc.set({ price: s.price, downPct: s.downPct, term: s.term, rates: s.rates, taxes: s.taxes, insurance: s.insurance });
  await expect(calc.total("FHA")).toHaveText(s.expected.FHA.total);

  await calc.saveToComparison("FHA");
  await expect(page.getByText("FHA saved! 1 of 3 in comparison.")).toBeVisible();
  // The APR has its own reference suite (cash-to-close.apr.spec.ts); here it
  // only has to arrive on /compare unchanged.
  const fhaApr = (await calc.row(await calc.breakdown("FHA"), "Est. APR").textContent())!;
  expect(fhaApr).toMatch(/^\d+\.\d{3}%$/);
  await calc.saveToComparison("Conventional");
  await expect(page.getByText("Conventional saved! 2 of 3 in comparison.")).toBeVisible();

  // In-app navigation, the way a visitor gets there.
  await page.getByRole("link", { name: /view saved scenarios/i }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByText("2 of 3 scenarios saved")).toBeVisible();

  const fha = page.getByRole("group", { name: "FHA 30-year scenario" });
  const conv = page.getByRole("group", { name: "Conventional 30-year scenario" });
  await expectSavedCard(fha, "FHA");
  await expectSavedCard(conv, "Conventional");
  await expect(fha.getByText(fhaApr, { exact: true })).toBeVisible();
  // Conventional is cheaper in this scenario ($2,756 vs $2,805).
  await expect(conv.getByText("★ Lowest Payment")).toBeVisible();
  await expect(fha.getByText("★ Lowest Payment")).toHaveCount(0);

  // Saved on the device: still there on a fresh load of /compare.
  await gotoHydrated(page, "/compare");
  await expectSavedCard(page.getByRole("group", { name: "FHA 30-year scenario" }), "FHA");
  await expect(page.getByRole("group", { name: /scenario$/ })).toHaveCount(2);
});
