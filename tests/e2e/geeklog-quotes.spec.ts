// Geek Log Quotes tab, end to end, desktop Chrome only (the tab is desktop
// only and the printout targets desktop Chrome).
//
// The API is mocked with an in-memory store that validates every write with
// the REAL server allow-list (api/geeklog/_quoteSchema.js) and records every
// request. That lets the privacy test prove the customer name and street never
// leave the page: not in a URL, a body, browser storage, or the document title.
//
// Fixture 1 is entered through the UI and checked against the owner's
// worksheet figures. The printout is rendered to a PDF with Chrome's print
// pipeline (page.pdf with print media) and saved as a test artifact.
import { test, expect } from "./support/test";
import type { Page } from "@playwright/test";
import { validate, QUOTE_SCHEMA, TEMPLATE_SCHEMA, quoteNumber } from "../../api/geeklog/_quoteSchema.js";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || !!isMobile, "Quotes tab is desktop Chrome only");

const NAME = "ZZTEST";
const STREET = "999 Test Street";

type Seen = { method: string; url: string; body: string };

async function mockGeekLog(page: Page) {
  const seen: Seen[] = [];
  let seq = 0;
  const quotes: Record<string, any> = {};
  const templates: Record<string, any> = {};
  let tick = 1_800_000_000_000;

  page.on("request", (req) => seen.push({ method: req.method(), url: req.url(), body: req.postData() || "" }));

  // Gl2App's own reads on load: answer empty, they are not under test here.
  await page.route("**/api/geeklog/**", (route) => route.fulfill({ status: 200, json: {} }));
  await page.route("**/api/prospects/membership", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/geeklog/quotes**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      const newest = (a: any, b: any) => b.createdAt - a.createdAt;
      return route.fulfill({ status: 200, json: { quotes: Object.values(quotes).sort(newest), templates: Object.values(templates).sort(newest) } });
    }
    const body = req.postDataJSON();
    const bad = (e: string) => route.fulfill({ status: 400, json: { error: e } });
    switch (body.kind) {
      case "quote.create": {
        const e = validate(body.quote, QUOTE_SCHEMA, "quote");
        if (e) return bad(e);
        const rec = { ...body.quote, number: quoteNumber(++seq), createdAt: tick++ };
        quotes[rec.number] = rec;
        return route.fulfill({ status: 200, json: rec });
      }
      case "quote.delete":
        delete quotes[body.number];
        return route.fulfill({ status: 200, json: { ok: true } });
      case "template.create": {
        const e = validate(body.template, TEMPLATE_SCHEMA, "template");
        if (e) return bad(e);
        const rec = { ...body.template, id: `T-${String(tick).padStart(16, "0").slice(-16)}`, createdAt: tick, updatedAt: tick++ };
        templates[rec.id] = rec;
        return route.fulfill({ status: 200, json: rec });
      }
      case "template.update": {
        const e = validate(body.template, TEMPLATE_SCHEMA, "template");
        if (e) return bad(e);
        templates[body.id] = { ...templates[body.id], ...body.template, updatedAt: tick++ };
        return route.fulfill({ status: 200, json: templates[body.id] });
      }
      case "template.rename":
        templates[body.id] = { ...templates[body.id], name: body.name, updatedAt: tick++ };
        return route.fulfill({ status: 200, json: templates[body.id] });
      case "template.delete":
        delete templates[body.id];
        return route.fulfill({ status: 200, json: { ok: true } });
      default:
        return bad("Unknown kind");
    }
  });

  // Replace the print dialog with a recorder: a real dialog would block the
  // test. It records the suggested file name (the document title) at print time.
  await page.addInitScript(() => {
    (window as any).__prints = [];
    window.print = () => { (window as any).__prints.push(document.title); };
  });
  return { seen, quotes, templates };
}

async function openQuotes(page: Page) {
  await page.goto("/geek-log");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Quotes" }).click();
  await expect(page.getByRole("heading", { name: "Previous Quotes" })).toBeVisible();
}

const SECTION = { lender: "Lender fees", services: "Appraisal, inspections and reports", title: "Title and settlement", government: "Recording and transfer taxes", other: "Other costs" } as const;
const FX1_FEES: [string, keyof typeof SECTION, string, boolean, boolean][] = [
  ["Processing", "lender", "250", true, true],
  ["Origination charge", "lender", "995", true, true],
  ["Appraisal", "services", "550", false, false],
  ["Pest", "services", "35", false, false],
  ["Electronic recording service", "title", "14", false, true],
  ["Title exam", "title", "125", false, false],
  ["CPL", "title", "50", false, true],
  ["Settlement or closing", "title", "395", false, true],
  ["Owner's title", "title", "219.46", false, false],
  ["Lender's title", "title", "1294.24", false, false],
  ["Recording", "government", "166", false, false],
  ["State tax/stamps", "government", "2004.12", false, false],
  ["HOA one month", "other", "35", false, false],
  ["HOA working capital", "other", "500", false, false],
  ["HOA transfer", "other", "250", false, false],
];

async function enterFixture1(page: Page) {
  const f = (label: string) => page.getByLabel(label, { exact: true });
  await f("Customer name").fill(NAME);
  await f("Street address").fill(STREET);
  await f("City").fill("Franklin");
  await f("ZIP").fill("37064");
  await f("County").fill("Williamson");
  await f("Rate (%)").fill("5.5");
  await f("Sales price").fill("415000");
  await f("Down payment (%)").fill("3.5");
  await expect(f("Annual MIP (%)")).toHaveValue("0.55");
  await f("Insurance per month").fill("80");
  await f("Taxes per month").fill("250.01");
  await f("HOA per month").fill("35");
  await f("Days of interest").fill("31");
  await f("Insurance premium (months)").fill("12");
  await f("Insurance reserve (months)").fill("3");
  await f("Taxes prepaid (months)").fill("0");
  await f("Tax reserve (months)").fill("8");
  const counts: Record<string, number> = {};
  for (const [name, sec, amt, sp, fc] of FX1_FEES) {
    const label = SECTION[sec];
    counts[sec] = (counts[sec] || 0) + 1;
    const tag = `${label}, row ${counts[sec]}`;
    await page.getByRole("button", { name: `Add fee to ${label}` }).click();
    await f(`Fee name, ${tag}`).fill(name);
    await f(`Amount, ${tag}`).fill(amt);
    if (sp) await f(`Seller-paid, ${tag}`).check();
    if (fc) await f(`Finance charge, ${tag}`).check();
  }
  await f("L. Seller credit (one total)").fill("5000");
  await f("Earnest money").click(); // blur the last field
}

test("Fixture 1 through the UI, save and print, reopen, duplicate, templates, privacy", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const { seen, templates } = await mockGeekLog(page);
  await openQuotes(page);

  // New quote, blank.
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start blank" }).click();
  await enterFixture1(page);

  // Live summary matches the owner's worksheet.
  const summary = page.getByRole("complementary", { name: "Live summary" });
  for (const v of ["$2,861.08", "$21,511.61", "$2,313.64", "$182.43", "$7,008.31", "$7,008.00", "$407,483.00", "$61.40", "$1,903.40", "$6,882.82", "$5,103.48", "$18,994.61", "$433,994.61", "$5,000.00", "6.262%"]) {
    await expect(summary.getByText(v, { exact: true }).first(), v).toBeVisible();
  }
  await expect(summary.getByText(/year 2 \$179\.89/)).toBeVisible();

  // A forced A-N mismatch blocks Save and Print; Reset clears it.
  await summary.getByRole("button", { name: "Override H. Total due" }).click();
  await summary.getByLabel("H. Total due override").fill("433995.61");
  await summary.getByLabel("H. Total due override").blur();
  await expect(summary.getByText(/Blocks saving: Line H/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeDisabled();
  await summary.getByRole("button", { name: "Reset H. Total due" }).click();
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeEnabled();

  // Save and Print: server number, print fired with a name-free file name.
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__prints)).toEqual(["Quote-Q-0001-FHA"]);
  await expect(page).toHaveTitle("Geek Log");

  // The printout: render the PDF with Chrome's print pipeline and keep it.
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  await expect(printRoot).toBeVisible();
  await expect(printRoot.getByText("YOUR ACTUAL RATE, PAYMENT, AND COSTS COULD BE HIGHER. GET AN OFFICIAL LOAN ESTIMATE BEFORE CHOOSING A LOAN.", { exact: true })).toBeVisible();
  await expect(printRoot.getByText(NAME)).toBeVisible();
  await expect(printRoot.getByText(STREET)).toBeVisible();
  const disclosure1Size = await printRoot.getByText(/^YOUR ACTUAL RATE/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(disclosure1Size).toBeGreaterThanOrEqual(16); // 12pt = 16px
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  const pdf = await page.pdf({ format: "Letter", preferCSSPageSize: true, printBackground: true });
  await testInfo.attach("Quote-Q-0001-FHA.pdf", { body: pdf, contentType: "application/pdf" });
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT, pdf);
  await page.emulateMedia({ media: "screen" });
  // Regression: print media must not unmount the quote (width queries flip).
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await expect(page.getByLabel("Customer name", { exact: true })).toHaveValue(NAME);

  // Reopen from the list: name and street are blank.
  await page.getByRole("button", { name: "Back to quotes" }).click();
  await page.getByRole("button", { name: /Open quote Q-0001/ }).click();
  await expect(page.getByLabel("Customer name", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Street address", { exact: true })).toHaveValue("");

  // Duplicate as New Quote: values carry over, new number on save.
  await page.getByRole("button", { name: "Duplicate as New Quote" }).click();
  await expect(page.getByLabel("Sales price", { exact: true })).toHaveValue("415000.00");
  await expect(page.getByLabel("Fee name, Other costs, row 3")).toHaveValue("HOA transfer");
  await page.getByLabel("Customer name", { exact: true }).fill(NAME);
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0002/ })).toBeVisible();

  // Save as Template, from Q-0002.
  await page.getByRole("button", { name: "Save as Template" }).click();
  await page.getByLabel("Template name", { exact: true }).fill("FHA 3.5 Williamson");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText('Saved template "FHA 3.5 Williamson".')).toBeVisible();

  // Both lists newest first.
  await page.getByRole("button", { name: "Back to quotes" }).click();
  const rows = page.getByRole("button", { name: /Open quote Q-/ });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName(/Q-0002/);
  await expect(rows.nth(1)).toHaveAccessibleName(/Q-0001/);

  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "New template" }).click();
  await page.getByLabel("Template name", { exact: true }).fill("VA zero down");
  await page.getByLabel("Program", { exact: true }).selectOption("VA");
  await page.getByRole("button", { name: "Save template" }).click();
  const tRows = page.getByRole("button", { name: /Start a new quote from template/ });
  await expect(tRows).toHaveCount(2);
  await expect(tRows.nth(0)).toHaveAccessibleName(/VA zero down/);
  await expect(tRows.nth(1)).toHaveAccessibleName(/FHA 3.5 Williamson/);
  for (const t of Object.values(templates)) expect(Object.keys(t.location).sort()).toEqual(["county", "state"]);

  // Rename, then start a new quote from the FHA template.
  const fhaRow = page.locator("div", { has: page.getByRole("button", { name: /template FHA 3.5 Williamson/ }) }).last();
  await fhaRow.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel(/Template name\. Do not enter customer names/).fill("FHA 3.5 TN");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: /template FHA 3.5 TN/ }).click();
  await expect(page.getByRole("heading", { name: 'New quote from "FHA 3.5 TN"' })).toBeVisible();
  await expect(page.getByLabel("Program", { exact: true })).toHaveValue("FHA");
  await expect(page.getByLabel("Down payment (%)", { exact: true })).toHaveValue("3.5");
  await expect(page.getByLabel("Fee name, Lender fees, row 2")).toHaveValue("Origination charge");
  await expect(page.getByLabel("Sales price", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Rate (%)", { exact: true })).toHaveValue("0");
  await expect(page.getByLabel("County", { exact: true })).toHaveValue("Williamson");
  await expect(page.getByLabel("City", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: "Cancel" }).click();

  // Delete a template and a quote, each behind a confirmation.
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  const vaRow = page.locator("div", { has: page.getByRole("button", { name: /template VA zero down/ }) }).last();
  await vaRow.getByRole("button", { name: "Delete" }).click();
  await vaRow.getByRole("button", { name: "Delete template" }).click();
  await expect(page.getByRole("button", { name: /Start a new quote from template/ })).toHaveCount(1);
  await page.locator("button[aria-pressed]", { hasText: "Quotes" }).click();
  await page.getByRole("button", { name: /Open quote Q-0001/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete quote" }).click();
  await expect(page.getByRole("button", { name: /Open quote Q-/ })).toHaveCount(1);

  // Privacy: the name and street appear in no request, no storage, no title.
  const quoteCalls = seen.filter((s) => s.url.includes("/api/"));
  expect(quoteCalls.filter((s) => s.method === "POST").length).toBeGreaterThanOrEqual(5);
  for (const s of quoteCalls) {
    for (const secret of [NAME, STREET, "999"]) {
      expect(s.url, `URL of ${s.method} ${s.url}`).not.toContain(secret);
      expect(s.body, `body of ${s.method} ${s.url}`).not.toContain(secret);
    }
  }
  const storage = await page.evaluate(async () => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join("\n");
    const dbs = (await (indexedDB as any).databases?.()) || [];
    return { local: dump(localStorage), session: dump(sessionStorage), dbs: JSON.stringify(dbs), cookie: document.cookie, url: location.href, title: document.title };
  });
  for (const [where, text] of Object.entries(storage)) {
    expect(text, where).not.toContain(NAME);
    expect(text, where).not.toContain(STREET);
  }
});
