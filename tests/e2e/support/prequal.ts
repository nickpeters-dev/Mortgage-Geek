// Page object for /prequal. Specs say what they want ("FHA's loan amount"); this
// file knows where it is in each layout:
//
//   desktop (>= 1100px)  a "Loan results" region with one button per program;
//                        clicking one opens "<Program> pre-qualification details".
//   mobile               every program's details are already on the page as a
//                        text block starting "<Program> · Max Purchase". It has no
//                        heading, button or region (O-6), so it is found by text.
//
// Amounts are read from the block's text by label ("Loan Amount $391,080"), the
// same words a borrower reads, so a relabelled field fails loudly.
import { expect, type Locator, type Page } from "@playwright/test";
import { gotoHydrated } from "./test";

export const PROGRAMS = ["Conventional", "FHA", "VA", "USDA"] as const;
export type Program = (typeof PROGRAMS)[number];

export class PreQualPage {
  constructor(readonly page: Page) {}

  get results() {
    return this.page.getByRole("region", { name: "Loan results" });
  }

  async isDesktop() {
    return (await this.results.count()) > 0;
  }

  // Waits for hydration and the rates response (a late response replaces rates).
  async open(query: string, areaLabel?: string) {
    await gotoHydrated(this.page, `/prequal?${query}`);
    await expect(this.page.getByText(/Live( rates loaded)? · /)).toBeVisible();
    if (areaLabel) await this.area.selectOption({ label: areaLabel });
  }

  get area() {
    return this.page.getByRole("combobox", { name: "County or metro tax area" });
  }

  // The block holding one program's numbers (eligible programs only).
  async details(program: Program): Promise<Locator> {
    if (await this.isDesktop()) {
      await this.results.getByRole("button", { name: new RegExp(`^(✓ Selected )?(★ Most Power )?${program} `) }).click();
      return this.page.getByRole("region", { name: `${program} pre-qualification details` });
    }
    // The block may start with the "★ Most Power" badge.
    return this.page.locator("div").filter({ hasText: new RegExp(`^(★ Most Power\\s*)?${program} · Max Purchase`, "i") }).filter({ hasText: "Loan Amount" }).last();
  }

  // The smallest element that names the program and says why it is not shown.
  ineligibleNotice(program: Program, reason: string): Locator {
    const scope = this.page.getByRole("main");
    return scope.locator("div").filter({ hasText: new RegExp(`^(✓ Selected\\s*)?(★ Most Power\\s*)?${program}`, "i") }).filter({ hasText: reason }).last();
  }
}

// Reads labelled amounts out of a details block.
export async function readAmounts(block: Locator) {
  await expect(block).toContainText("Loan Amount");
  const text = (await block.innerText()).replace(/\s+/g, " ");
  const money = (label: string) => {
    const m = text.match(new RegExp(`${label.replace(/[()+.]/g, "\\$&")}\\s*\\$([\\d,]+)`));
    return m ? Number(m[1].replace(/,/g, "")) : null;
  };
  return {
    text,
    maxPrice: Number(text.match(/\$([\d,]+)/)![1].replace(/,/g, "")), // first amount in the block
    maxHousing: money("Max Housing Payment"),
    housingPlusDebts: money("Housing + Debts"),
    loanAmount: money("Loan Amount"),
    loanLimit: money("Loan Limit"),
    downPayment: money("Down Payment"),
    financedFee: (() => { const m = text.match(/Financed Fee \([\d.]+%\)\s*\$([\d,]+)/); return m ? Number(m[1].replace(/,/g, "")) : null; })(),
    comfortablePrice: (() => { const m = text.match(/COMFORTABLE RANGE Purchase Price \$([\d,]+)/i); return m ? Number(m[1].replace(/,/g, "")) : null; })(),
    comfortablePayment: (() => { const m = text.match(/Housing Payment \$([\d,]+)\/mo/); return m ? Number(m[1].replace(/,/g, "")) : null; })(),
  };
}
