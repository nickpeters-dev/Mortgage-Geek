// E2: moving between pages the way a visitor does (links and buttons, then the
// browser's Back button), and what each page remembers when you come back.
//
// Every in-app link on this site is a full page load (plain <a href> or
// window.location), so Back reloads the previous page. What survives is what
// the page stores: the URL (Learning Hub keeps the topic in the #hash) and
// localStorage (the calculator's visible programs). Typed calculator inputs are
// NOT kept across Back (observed in Chromium and WebKit; reported, not asserted).
//
// Unknown URLs are not tested here: production returns a real 404, covered by
// production-routing.http.spec.ts.
import { test, expect, gotoHydrated } from "./support/test";
import { CalculatorPage } from "./support/calculator";
import type { Page } from "@playwright/test";

const hydrated = (page: Page) => expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");

// The Learning Hub sidebar is a slide-out menu on phones, opened with "☰".
async function openLearnMenu(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole("button", { name: "☰" }).click();
}

test("Learning Hub topic, then the calculator, then Back returns to the same topic", async ({ page, isMobile }) => {
  await gotoHydrated(page, "/learn");
  const topic = page.getByRole("heading", { name: "All About Closing Costs" });

  await openLearnMenu(page, isMobile);
  await page.getByRole("button", { name: /^\W*Closing Costs\W*$/ }).click();
  await page.getByRole("button", { name: "All About", exact: true }).click();
  await expect(page).toHaveURL(/\/learn#costs$/);
  await expect(topic).toBeInViewport();

  await openLearnMenu(page, isMobile);
  await page.getByRole("button", { name: "Mortgage Calculator" }).click();
  await expect(page).toHaveURL(/\/calculator$/);
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mortgage Calculator");

  // No hydration wait after Back or Forward: the URL, the heading and the
  // scroll position are all there in the served page, and nothing is typed.
  await page.goBack();
  await expect(page).toHaveURL(/\/learn#costs$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mortgages, demystified.");
  await expect(topic).toBeInViewport();

  // And Forward goes to the calculator again.
  await page.goForward();
  await expect(page).toHaveURL(/\/calculator$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mortgage Calculator");
});

test("calculator, then the Learning Hub link, then Back keeps the programs the visitor hid", async ({ page }) => {
  const calc = new CalculatorPage(page);
  await calc.open();
  await calc.programToggle("USDA").click();
  await expect(calc.card("USDA")).toHaveCount(0);

  await page.getByRole("link", { name: "Learning Hub" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mortgages, demystified.");

  // The saved selection is restored after hydration, so this one waits for it.
  await page.goBack();
  await expect(page).toHaveURL(/\/calculator$/);
  await hydrated(page);
  await expect(calc.programToggle("USDA")).toHaveAttribute("aria-pressed", "false");
  await expect(calc.card("USDA")).toHaveCount(0);
  await expect(calc.card("FHA")).toBeVisible();
});
