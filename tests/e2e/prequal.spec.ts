// PreQual: DTI limits and purchasing power against an independent reference
// (tests/reference/prequal_expected.py -> fixtures/prequal_expected.json).
//
// CONCEPT: an oracle with a stated tolerance. The exact maximum price is a
// fraction of a dollar (payment / payment-per-dollar); the page shows whole
// dollars from an iterative solver. "Within $2 of the exact answer" is the
// specification, not slack: a wrong MI tier, fee or DTI limit moves the answer
// by hundreds or thousands of dollars. Amounts that follow exact integer rules
// (the DTI payment limits) are asserted exactly.
import { readFileSync } from "node:fs";
import { test, expect } from "./support/test";
import { PreQualPage, readAmounts, PROGRAMS, type Program } from "./support/prequal";
import { CalculatorPage } from "./support/calculator";

const data = JSON.parse(readFileSync(new URL("./fixtures/prequal_expected.json", import.meta.url), "utf8"));
const ROUNDING = 2; // dollars, see above

for (const s of data.scenarios) {
  test.describe(`${s.id}: ${s.title}`, () => {
    for (const program of PROGRAMS as readonly Program[]) {
      const e = s.expected[program];
      if (!e) {
        test.skip(`${program}: ${s.notAsserted[program]}`, () => {});
        continue;
      }
      test(`${program}${e.eligible ? "" : `: ${e.reason}`}`, async ({ page }, info) => {
        const pq = new PreQualPage(page);
        await pq.open(`income=${s.income}&debts=${s.debts}&down=${s.downPct}&term=${s.term}`, s.areaLabel);

        if (!e.eligible) {
          await expect(pq.ineligibleNotice(program, e.reason)).toBeVisible();
          return;
        }
        const a = await readAmounts(await pq.details(program));
        const near = (actual: number | null, exact: string, what: string) =>
          expect(Math.abs(actual! - Number(exact)), `${what}: shown ${actual}, exact ${exact}`).toBeLessThanOrEqual(ROUNDING);

        // Exact integer rules: the DTI payment limits.
        expect(a.maxHousing, "max housing payment").toBe(e.maxHousing);
        // The mobile layout leaves out "Housing + Debts" when there are no debts.
        if (s.debts > 0 || a.housingPlusDebts !== null) expect(a.housingPlusDebts, "housing + debts").toBe(e.housingPlusDebts);
        if (e.loanLimit) expect(a.loanLimit, "loan limit (FHFA / HUD 2026)").toBe(e.loanLimit);
        expect(a.text).toContain(e.rate);
        // Which limit binds: "FRONT-END DTI ← BINDING" (desktop), "Back-End DTI ← binding" (mobile).
        // Loan limit: "Capped by Conventional loan limit" (desktop), "capped at loan limit" (mobile).
        if (e.binding === "loan-limit") expect(a.text).toMatch(new RegExp(`capped (at|by ${program}) loan limit`, "i"));
        else expect(a.text).toMatch(new RegExp(`${e.binding} DTI ← binding`, "i"));

        // Purchasing power and what follows from it.
        near(a.maxPrice, e.maxPrice, "max purchase price");
        near(a.loanAmount, e.loanAmount, "loan amount");
        near(a.downPayment, e.downPayment, "down payment");
        if (e.financedFee) near(a.financedFee, e.financedFee, "financed fee");
        if (e.miMonthly) expect(a.text).toContain(e.miLabel); // nothing is shown when there is no MI
        if (e.miMonthly) {
          const label = e.miLabel.replace(/[()+.]/g, "\\$&");
          const mi = Number(a.text.match(new RegExp(`${label}\\s*\\$([\\d,]+)/mo`))![1].replace(/,/g, ""));
          near(mi, e.miMonthly, "monthly MI");
        }

        // The comfortable range (75% of each DTI limit) is shown on desktop only.
        if (e.comfortablePrice && (await pq.isDesktop())) {
          expect(a.comfortablePayment, "comfortable payment").toBe(e.comfortablePayment);
          near(a.comfortablePrice, e.comfortablePrice, "comfortable price");
        } else if (e.comfortablePrice) {
          info.annotations.push({ type: "layout", description: "comfortable range not shown on the mobile layout" });
        }
      });
    }
  });
}

test.describe("PreQual hand-off to the calculator", () => {
  // A borrower who runs their PreQual result in the calculator should see the
  // same monthly payment. Two tools, one answer: if they disagree, one is wrong.
  test("the calculator shows PreQual's maximum housing payment for the same home", async ({ page }) => {
    const pq = new PreQualPage(page);
    await pq.open("income=8000&debts=1500&down=5&term=30", "Nashville/Davidson (0.95%)");
    const desktop = await pq.isDesktop();
    const fha = await readAmounts(await pq.details("FHA"));
    if (!desktop) {
      // Mobile: the link is on the selected card; select FHA's block first.
      await page.locator("div").filter({ hasText: /^FHA · Max Purchase/ }).filter({ hasText: "Loan Amount" }).last().click();
    }
    // A plain link: a full page load. Wait for the new page to load and hydrate
    // before asserting, or a slow load eats the assertion timeout (T-3).
    await page.getByRole("link", { name: /Run this scenario in Calculator/ }).first().click();
    await page.waitForURL(new RegExp(`/calculator\\?price=${fha.maxPrice}&down=5&term=30&program=FHA`));
    await expect(page.locator("html[data-hydrated=\"true\"]")).toBeAttached({ timeout: 15_000 });
    await expect(page.getByText(/Live( rates loaded)? · /)).toBeVisible();
    const total = Number((await new CalculatorPage(page).total("FHA").innerText()).replace(/[$,]/g, ""));
    // PreQual's solver stops within $5 of its target; both pages round to dollars.
    expect(Math.abs(total - fha.maxHousing!), `calculator $${total} vs PreQual $${fha.maxHousing}`).toBeLessThanOrEqual(6);
  });
});

test.describe("known defects (characterization)", () => {
  test("D-8 still present: the default tax area is Anderson County, not Nashville/Davidson", async ({ page }) => {
    const pq = new PreQualPage(page);
    await pq.open("income=6500&debts=450");
    // When D-8 is fixed this fails: change it to expect Nashville/Davidson (0.95%).
    await expect(pq.area.locator("option:checked")).toHaveText("Anderson County (0.7%)");
  });
});
