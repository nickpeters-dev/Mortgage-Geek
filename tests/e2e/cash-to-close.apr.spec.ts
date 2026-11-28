// Cash to Close: estimated APR against an independent reference
// (tests/reference/cash_to_close_apr.py -> fixtures/apr_expected.json).
//
// D-9: the page kept its own copy of the program rules, so the D-5/D-6 FHA MIP fix
// never reached its APR. The FHA scenarios below failed on that copy; the controls
// (cases the old rule already got right) prove the test is not simply "anything
// different from before".
//
// CONCEPT: controlling time. The page's default closing date is today + 30 days,
// and prepaid interest (a finance charge) depends on how many days are left in
// that month. page.clock fixes "today" so the APR is the same on every run.
import { readFileSync } from "node:fs";
import { test, expect } from "./support/test";
import { gotoHydrated } from "./support/test";

const data = JSON.parse(
  readFileSync(new URL("./fixtures/apr_expected.json", import.meta.url), "utf8"),
);

test.describe("Cash to Close estimated APR (Reg Z actuarial method; D-9 regression)", () => {
  for (const s of data.scenarios) {
    test(`${s.id}: ${s.title}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(data.fixedToday));
      await gotoHydrated(page, s.url);
      const apr = page
        .getByText("Estimated APR", { exact: true })
        .locator("xpath=following-sibling::span[1]");
      await expect(apr).toHaveText(s.expected.apr);
    });
  }
});
