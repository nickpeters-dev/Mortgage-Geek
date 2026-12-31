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
import { validate, QUOTE_SCHEMA, TEMPLATE_SCHEMA, SUBDIVISION_SCHEMA, quoteNumber } from "../../api/geeklog/_quoteSchema.js";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || !!isMobile, "Quotes tab is desktop Chrome only");

const NAME = "ZZTEST";
const STREET = "999 Test Street";

type Seen = { method: string; url: string; body: string };

async function mockGeekLog(page: Page) {
  const seen: Seen[] = [];
  let seq = 0;
  const quotes: Record<string, any> = {};
  const templates: Record<string, any> = {};
  // The server seeds these on the first read; the mock starts with them.
  const subdivisions: Record<string, any> = {
    "S-0000000000000001": { id: "S-0000000000000001", name: "Test Subdivision 1", city: "Murfreesboro", state: "TN", county: "Rutherford County", zip: "37128", hoaMonthly: 15000, duesMonthsAtClosing: 3, workingCapital: 100000, transferFee: 50000 },
    "S-0000000000000002": { id: "S-0000000000000002", name: "Test Subdivision 2", city: "Spring Hill", state: "TN", county: "Maury County", zip: "37174", hoaMonthly: 8500, duesMonthsAtClosing: 2, workingCapital: 50000, transferFee: 25000 },
  };
  let tick = 1_800_000_000_000;

  page.on("request", (req) => seen.push({ method: req.method(), url: req.url(), body: req.postData() || "" }));

  // Gl2App's own reads on load: answer empty, they are not under test here.
  await page.route("**/api/geeklog/**", (route) => route.fulfill({ status: 200, json: {} }));
  await page.route("**/api/prospects/membership", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/geeklog/quotes**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      const newest = (a: any, b: any) => b.createdAt - a.createdAt;
      return route.fulfill({ status: 200, json: { quotes: Object.values(quotes).sort(newest), templates: Object.values(templates).sort(newest), subdivisions: Object.values(subdivisions) } });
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
      case "subdivision.create":
      case "subdivision.update": {
        const e = validate(body.subdivision, SUBDIVISION_SCHEMA, "subdivision");
        if (e) return bad(e);
        const id = body.id || `S-${String(tick++).padStart(16, "0").slice(-16)}`;
        subdivisions[id] = { ...body.subdivision, id };
        return route.fulfill({ status: 200, json: subdivisions[id] });
      }
      case "subdivision.delete":
        delete subdivisions[body.id];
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
  return { seen, quotes, templates, subdivisions };
}

async function openQuotes(page: Page) {
  await page.goto("/geek-log");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Quotes" }).click();
  await expect(page.getByRole("heading", { name: "Previous Quotes" })).toBeVisible();
}

// Worksheet series (owner's loan worksheet numbering).
const SECTION = {
  s800: "800. Items Payable in Connection with the Loan", s1100: "1100. Title Charges",
  s1200: "1200. Government Recording and Transfer Charges", s1300: "1300. Additional Settlement Charges",
} as const;
const FX1_FEES: [string, string, keyof typeof SECTION, string, boolean, boolean][] = [
  ["801", "Processing", "s800", "250", true, true],
  ["801", "Origination charge", "s800", "995", true, true],
  ["804", "Appraisal", "s800", "550", false, false],
  ["1101", "Electronic recording service", "s1100", "14", false, true],
  ["1101", "Title exam", "s1100", "125", false, false],
  ["1101", "CPL", "s1100", "50", false, true],
  ["1102", "Settlement or closing", "s1100", "395", false, true],
  ["1103", "Owner's title", "s1100", "219.46", false, false],
  ["1104", "Lender's title", "s1100", "1294.24", false, false],
  ["1202", "Recording", "s1200", "166", false, false],
  ["1205", "State Tax/Stamps", "s1200", "2004.12", false, false],
  ["1303", "Pest", "s1300", "35", false, false],
  ["1310", "HOA one month", "s1300", "35", false, false],
  ["1312", "HOA working capital", "s1300", "500", false, false],
  ["1313", "HOA transfer", "s1300", "250", false, false],
];

async function enterFixture1(page: Page) {
  const f = (label: string) => page.getByLabel(label, { exact: true });
  await f("Customer Name").fill(NAME);
  await f("Street Address").fill(STREET);
  await f("City").fill("Franklin");
  await f("ZIP").fill("37064");
  await f("County").selectOption("Williamson County");
  await f("Rate (%)").fill("5.5");
  await f("Sales Price").fill("415000");
  await f("Down Payment (%)").fill("3.5");
  await expect(f("Mortgage insurance (annual %)")).toHaveValue("0.55");
  await f("Insurance per month").fill("80");
  await f("Taxes per month").fill("250.01");
  await f("HOA Dues per Month").fill("35");
  await f("Days of interest").fill("31");
  await f("Insurance premium months").fill("12");
  await f("Insurance reserve months").fill("3");
  await f("Taxes prepaid months").fill("0");
  await f("Tax reserve months").fill("8");
  // Fixture 1 has its own fees: clear the Cash to Close defaults first.
  const removeBtns = page.getByRole("button", { name: "Remove" });
  while (await removeBtns.count()) await removeBtns.first().click();
  const counts: Record<string, number> = {};
  for (const [line, name, sec, amt, sp, fc] of FX1_FEES) {
    const label = SECTION[sec];
    counts[sec] = (counts[sec] || 0) + 1;
    const tag = `${label}, row ${counts[sec]}`;
    await page.getByRole("button", { name: `Add fee to ${label}` }).click();
    await f(`Line number, ${tag}`).fill(line);
    await f(`Fee name, ${tag}`).fill(name);
    await f(`Amount, ${tag}`).fill(amt);
    if (sp) await f(`Seller-paid, ${tag}`).check();
    if (fc) await f(`Finance charge, ${tag}`).check();
  }
  // As the worksheet: $3,755 seller credit + $1,245 seller-paid fees = line L $5,000.
  await f("Seller Credit (Other Costs)").fill("3755");
  await f("Earnest Money").click(); // blur the last field
}


// A dollar figure as a money field shows it: "4,200.00".
const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Page count and first page size (points) of a Chrome-made PDF.
function pdfPages(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
}
function pdfFirstPageSize(pdf: Buffer): number[] {
  const m = pdf.toString("latin1").match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  return m ? [Math.round(Number(m[1])), Math.round(Number(m[2]))] : [];
}

test("Fixture 1 through the UI, save and print, reopen, duplicate, templates, privacy", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const { seen, templates } = await mockGeekLog(page);
  await openQuotes(page);

  // New quote, blank.
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();

  // A new quote starts from the Cash to Close tool: TN, 30 days out, its fees, numbered.
  await expect(page.getByRole("button", { name: "FHA", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Estimated Closing State", { exact: true })).toHaveValue("TN");
  await expect(page.getByLabel("County", { exact: true })).toHaveValue("All other counties");
  const closing = await page.getByLabel("Estimated Closing Date", { exact: true }).inputValue();
  const quoteDay = await page.getByLabel("Quote Date", { exact: true }).inputValue();
  expect((Date.parse(closing) - Date.parse(quoteDay)) / 86_400_000).toBe(30);
  await expect(page.getByLabel(/^Fee name, /)).toHaveCount(14);
  await expect(page.getByLabel(`Line number, ${SECTION.s1200}, row 2`)).toHaveValue("1205");
  await expect(page.getByLabel(`Fee name, ${SECTION.s1200}, row 2`)).toHaveValue("State Tax/Stamps");
  await expect(page.getByLabel(`Amount, ${SECTION.s800}, row 1`)).toHaveValue("990.00");

  await enterFixture1(page);

  // IPC limit: FHA 6% of $415,000. Over it blocks Save and Print.
  const ipc = page.getByRole("status", { name: "IPC limit" });
  await expect(ipc).toContainText("IPC Limit (FHA): 6% of the price");
  await expect(ipc).toContainText("$24,900.00");
  await page.getByLabel("Seller Credit (Other Costs)", { exact: true }).fill("25000");
  await page.getByLabel("Earnest Money", { exact: true }).click();
  await expect(ipc).toContainText("Save and Print are blocked");
  await expect(page.getByText(/Blocks saving: Seller credit .* IPC limit/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeDisabled();
  await page.getByLabel("Seller Credit (Other Costs)", { exact: true }).fill("3755");
  await page.getByLabel("Earnest Money", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeEnabled();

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
  // Worksheet line numbers print beside each fee and prepaid.
  for (const line of ["801", "1104", "1205", "1313", "901", "902", "1004"]) await expect(printRoot.getByText(line, { exact: true }).first(), line).toBeVisible();
  await expect(printRoot.getByText("IPC limit")).toHaveCount(0);
  const disclosure1Size = await printRoot.getByText(/^YOUR ACTUAL RATE/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(disclosure1Size).toBeGreaterThanOrEqual(16); // 12pt = 16px
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  // One page on Legal, the default paper (the CSS @page size decides).
  await expect(printRoot).toHaveAttribute("data-paper", "legal");
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  expect(pdfFirstPageSize(pdf), "Legal is 612 x 1008 pt").toEqual([612, 1008]);
  await testInfo.attach("Quote-Q-0001-FHA.pdf", { body: pdf, contentType: "application/pdf" });
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT, pdf);
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByRole("status", { name: "Print fit" })).toContainText("Legal: 1 page");

  // Print on Letter: same quote, Letter paper, the disclosure still at 12pt or more.
  await page.getByRole("button", { name: "Print on Letter" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__prints.length)).toBe(2);
  await expect(printRoot).toHaveAttribute("data-paper", "letter");
  await page.emulateMedia({ media: "print" });
  const letterPdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfFirstPageSize(letterPdf), "Letter is 612 x 792 pt").toEqual([612, 792]);
  const letterPages = pdfPages(letterPdf);
  expect(await printRoot.getByText(/^YOUR ACTUAL RATE/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  await testInfo.attach("Quote-Q-0001-FHA-letter.pdf", { body: letterPdf, contentType: "application/pdf" });
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-letter.pdf"), letterPdf);
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByRole("status", { name: "Print fit" })).toContainText(`Letter: ${letterPages === 1 ? "1 page" : `${letterPages} pages`}`);
  // Regression: print media must not unmount the quote (width queries flip).
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await expect(page.getByLabel("Customer Name", { exact: true })).toHaveValue(NAME);

  // Reopen from the list: name and street are blank.
  await page.getByRole("button", { name: "Back to quotes" }).click();
  await page.getByRole("button", { name: /Open quote Q-0001/ }).click();
  await expect(page.getByLabel("Customer Name", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Street Address", { exact: true })).toHaveValue("");

  // Duplicate as New Quote: values carry over, new number on save.
  await page.getByRole("button", { name: "Duplicate as New Quote" }).click();
  await expect(page.getByLabel("Sales Price", { exact: true })).toHaveValue("415,000.00");
  await expect(page.getByLabel(`Fee name, ${SECTION.s1300}, row 4`)).toHaveValue("HOA transfer");
  await page.getByLabel("Customer Name", { exact: true }).fill(NAME);
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0002/ })).toBeVisible();

  // Save as Template, from Q-0002.
  await page.getByRole("button", { name: "Save as Template" }).click();
  await page.getByLabel("Template Name", { exact: true }).fill("FHA 3.5 Williamson");
  await page.getByRole("button", { name: "Save Template" }).click();
  await expect(page.getByText('Saved template "FHA 3.5 Williamson".')).toBeVisible();

  // Both lists newest first.
  await page.getByRole("button", { name: "Back to quotes" }).click();
  const rows = page.getByRole("button", { name: /Open quote Q-/ });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName(/Q-0002/);
  await expect(rows.nth(1)).toHaveAccessibleName(/Q-0001/);

  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "New Template" }).click();
  await page.getByLabel("Template Name", { exact: true }).fill("VA zero down");
  await page.getByRole("button", { name: "VA", exact: true }).click();
  await page.getByRole("button", { name: "Save Template" }).click();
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
  await expect(page.getByRole("button", { name: "FHA", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Down Payment (%)", { exact: true })).toHaveValue("3.50");
  await expect(page.getByLabel(`Fee name, ${SECTION.s800}, row 2`)).toHaveValue("Origination charge");
  await expect(page.getByLabel("Sales Price", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Rate (%)", { exact: true })).toHaveValue("0.000");
  await expect(page.getByLabel("County", { exact: true })).toHaveValue("Williamson County");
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

test("A long quote steps the printout down to smaller type, and the page count shown matches the PDF", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await mockGeekLog(page);
  await openQuotes(page);
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  const f = (label: string) => page.getByLabel(label, { exact: true });
  await f("Rate (%)").fill("6");
  await f("Sales Price").fill("415000");
  // The 14 default fees plus EXTRA more in the 1300 section.
  const EXTRA = Number(process.env.QUOTE_EXTRA_FEES || 8);
  for (let i = 1; i <= EXTRA; i++) {
    const tag = `${SECTION.s1300}, row ${i}`;
    await page.getByRole("button", { name: `Add fee to ${SECTION.s1300}` }).click();
    await f(`Line number, ${tag}`).fill(String(1300 + i));
    await f(`Fee name, ${tag}`).fill(`Extra settlement item ${i}`);
    await f(`Amount, ${tag}`).fill("100");
  }
  await f("Earnest Money").click();
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();

  const status = page.getByRole("status", { name: "Print fit" });
  await expect(status).toContainText("Legal: 1 page (smaller type)");
  const printRoot = page.locator(".mgq-print-root");
  await expect(printRoot).toHaveAttribute("data-paper", "legal");
  await expect(printRoot).not.toHaveAttribute("data-density", "normal");
  await page.emulateMedia({ media: "print" });
  await expect(printRoot.getByText(`Extra settlement item ${EXTRA}`)).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  await testInfo.attach("long-quote-legal.pdf", { body: pdf, contentType: "application/pdf" });
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-long.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });

  // On Letter it no longer fits on one page: the count shown matches the PDF.
  await page.getByRole("button", { name: "Print on Letter" }).click();
  await expect(printRoot).toHaveAttribute("data-paper", "letter");
  await page.emulateMedia({ media: "print" });
  const letterPdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const letterPages = pdfPages(letterPdf);
  await page.emulateMedia({ media: "screen" });
  await expect(status).toContainText(`Letter: ${letterPages === 1 ? "1 page" : `${letterPages} pages`}`);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-long-letter.pdf"), letterPdf);
});

test("Down payment in dollars, a seller-paid 2-1 buydown, collapsible fee sections, and A to N printed", async ({ page }) => {
  test.setTimeout(120_000);
  await mockGeekLog(page);
  await openQuotes(page);
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  const f = (label: string) => page.getByLabel(label, { exact: true });
  await f("Rate (%)").fill("6.5");
  await f("Sales Price").fill("400000");

  // Linked down payment fields: % fills $, then $ fills % and stays fixed when the price changes.
  await f("Down Payment (%)").fill("5");
  await f("Earnest Money").click();
  await expect(f("Down Payment ($)")).toHaveValue("20,000.00");
  await f("Down Payment ($)").fill("25000");
  await f("Earnest Money").click();
  await expect(f("Down Payment (%)")).toHaveValue("6.25");
  await f("Sales Price").fill("500000");
  await f("Earnest Money").click();
  await expect(f("Down Payment ($)")).toHaveValue("25,000.00");
  await expect(f("Down Payment (%)")).toHaveValue("5.00");

  // Seller-paid 2-1 buydown: a 1300 line, in line L, counted toward the IPC limit.
  await page.getByRole("group", { name: "Temporary Buydown" }).getByRole("button", { name: "2-1", exact: true }).click();
  await expect(page.getByRole("group", { name: "Buydown Paid By" }).getByRole("button", { name: "Seller" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/2-1 Buydown: \$[\d,]+\.\d\d on line 1301\./)).toBeVisible();
  await expect(page.getByRole("status", { name: "IPC limit" })).toContainText("seller-paid buydown");

  // Each fee section collapses and shows its subtotal; nothing starts collapsed.
  const s800 = "800. Items Payable in Connection with the Loan";
  await expect(page.getByLabel(`Subtotal, ${s800}`)).toHaveText("$2,935.00");
  const toggle = page.getByRole("button", { name: `Collapse ${s800}` });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(page.getByLabel(`Fee name, ${s800}, row 1`)).toBeHidden();
  await page.getByRole("button", { name: `Expand ${s800}` }).click();
  await expect(page.getByLabel(`Fee name, ${s800}, row 1`)).toBeVisible();

  await f("Earnest Money").click();
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  // Every letter A to N prints, even with no amount.
  for (const k of "ABCDEFGHIJKLMN") await expect(printRoot.getByText(k, { exact: true }).first(), `line ${k}`).toBeVisible();
  await expect(printRoot.getByText("Land (if acquired separately)")).toBeVisible();
  await expect(printRoot.getByText("Cash from the borrower (H minus K and N)")).toBeVisible();
  await expect(printRoot.getByText("With the 2-1 buydown")).toBeVisible();
  await expect(printRoot.getByText(/^Year 1 \(4\.500%\)$/)).toBeVisible();
  await expect(printRoot.getByText(/^Year 3 and After \(6\.500%\)$/)).toBeVisible();
  await expect(printRoot.getByText("Temporary buydown (2-1)").first()).toBeVisible();
  await expect(printRoot.getByText("1301", { exact: true })).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-buydown.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });
});

test("Lender credit in % or $, line 802 boxed and always printed, prepaids in the fee sections, payment card", async ({ page }) => {
  test.setTimeout(120_000);
  await mockGeekLog(page);
  await openQuotes(page);
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  const f = (label: string) => page.getByLabel(label, { exact: true });
  await f("Rate (%)").fill("6.5");
  await f("Sales Price").fill("400000");
  await f("Earnest Money").click();

  // FHA, 3.5% down: base loan $386,000, upfront MIP 1.75% $6,755, total loan $392,755.
  // 0.5% of that is $1,963.775, rounded half away to $1,963.78.
  const box = page.getByRole("group", { name: "802. Your Credit or Points" });
  await expect(box).toBeVisible();
  await f("Lender credit (%)").fill("0.5");
  await f("Earnest Money").click();
  await expect(f("Lender credit ($)")).toHaveValue("1,963.78");
  // $1,000 of $392,755 is 0.2546...%, shown to 3 decimals, and stays fixed when the price moves.
  await f("Lender credit ($)").fill("1000");
  await f("Earnest Money").click();
  await expect(f("Lender credit (%)")).toHaveValue("0.255");
  await f("Sales Price").fill("500000");
  await f("Earnest Money").click();
  await expect(f("Lender credit ($)")).toHaveValue("1,000.00");
  await expect(f("Discount points ($)")).toHaveText("$0.00");

  // 900 and 1000 are fee sections now, each collapsible with a subtotal.
  const s900 = "900. Items Required by Lender to Be Paid in Advance";
  const s1000 = "1000. Reserves Deposited with Lender";
  await expect(page.getByLabel(`Subtotal, ${s900}`)).toHaveText(/^\$[\d,]+\.\d\d$/);
  await expect(page.getByLabel(`Subtotal, ${s1000}`)).toHaveText(/^\$[\d,]+\.\d\d$/);
  await expect(page.locator("#fees-900").getByLabel("Days of interest", { exact: true })).toBeVisible();
  await expect(page.locator("#fees-1000").getByLabel("Tax reserve months", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: `Collapse ${s900}` }).click();
  await expect(page.locator("#fees-900").getByLabel("Days of interest", { exact: true })).toBeHidden();
  await page.getByRole("button", { name: `Expand ${s900}` }).click();

  // The payment card stacks its parts, P&I first.
  const card = page.getByRole("region", { name: "Total Monthly Payment" });
  await expect(card.getByText("Principal and Interest", { exact: true })).toBeVisible();
  await expect(card.getByText("Property Taxes", { exact: true })).toBeVisible();

  await page.getByRole("group", { name: "Temporary Buydown" }).getByRole("button", { name: "2-1", exact: true }).click();
  // Optional screenshots of the editor for review (QUOTE_SHOTS=folder).
  if (process.env.QUOTE_SHOTS) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: `${process.env.QUOTE_SHOTS}/editor-top.png` });
    await page.getByRole("group", { name: "802. Your Credit or Points" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.QUOTE_SHOTS}/editor-802.png` });
    await page.locator("#fees-900").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.QUOTE_SHOTS}/editor-900.png` });
  }
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  const line802 = printRoot.getByTestId("line-802");
  await expect(line802).toBeVisible();
  await expect(line802).toContainText("Your Credit or Points");
  // $1,000 of the new $490,943.75 loan is 0.2037%: the dollars stayed, the percent followed.
  await expect(line802).toContainText("(b) Origination Credit 0.204%");
  await expect(line802).toContainText("(e) Discount Points 0.000%");
  await expect(line802).toContainText("$0.00");
  await expect(printRoot.getByText("Lender Credit (Line 802b)")).toBeVisible();
  await expect(printRoot.getByText(/note rate/)).toHaveCount(0);
  await expect(printRoot.getByText("Total Estimated Monthly Payment", { exact: true })).toBeVisible();
  // The disclosure box is about 25% shorter than before (83px), the first line still 12pt.
  const boxHeight = await printRoot.getByTestId("disclosure-box").evaluate((el) => el.getBoundingClientRect().height);
  expect(boxHeight).toBeLessThan(83 * 0.8);
  expect(await printRoot.getByText(/^YOUR ACTUAL RATE/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-802.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });
});

test("Max seller credit: lights up for new seller-paid items and for too much credit; (a), (b), (c) print", async ({ page }) => {
  test.setTimeout(120_000);
  const api = await mockGeekLog(page);
  await openQuotes(page);
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  const f = (label: string) => page.getByLabel(label, { exact: true });
  const blur = () => f("Earnest Money").click();
  const money = (t: string) => Number(t.replace(/[$,]/g, ""));
  await f("Rate (%)").fill("6.5");
  await f("Sales Price").fill("400000");
  await f("Seller Credit (Other Costs)").fill("5000");
  await blur();
  const btn = page.getByRole("button", { name: "Max Seller Credit" });
  await expect(btn).toHaveAttribute("data-attention", "false");

  // Mark the appraisal seller-paid: the button lights; one click takes it off
  // the seller credit, so line L (the seller's total) stays $5,000.
  const s800 = "800. Items Payable in Connection with the Loan";
  await expect(f(`Fee name, ${s800}, row 3`)).toHaveValue("Appraisal Fee");
  const appraisal = Number((await f(`Amount, ${s800}, row 3`).inputValue()).replace(/,/g, ""));
  await f(`Seller-paid, ${s800}, row 3`).check();
  await expect(btn).toHaveAttribute("data-attention", "true");
  await expect(page.locator("#max-credit-why")).toContainText("Seller-paid items changed by");
  // While it is lit, Save and Print waits for the click.
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeDisabled();
  await expect(page.getByText("Click Max Seller Credit (under Credits) before saving.")).toBeVisible();
  if (process.env.QUOTE_SHOTS) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await btn.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.QUOTE_SHOTS}/editor-max-credit.png` });
  }
  await btn.click();
  await expect(f("Seller Credit (Other Costs)")).toHaveValue(usd(5000 - appraisal));
  await expect(btn).toHaveAttribute("data-attention", "false");
  await expect(page.getByLabel("Line L")).toContainText("Line L $5,000.00");

  // Seller-paid points do the same.
  await f("Discount points (%)").fill("0.5");
  await blur();
  const points = money(await f("Discount points ($)").innerText());
  await f("Discount points seller-paid").check();
  await expect(btn).toHaveAttribute("data-attention", "true");
  await btn.click();
  await expect(f("Seller Credit (Other Costs)")).toHaveValue(usd(5000 - appraisal - points));
  await expect(page.getByLabel("Line L")).toContainText("Line L $5,000.00");

  // Too much credit blocks saving until the button lowers it to the most allowed.
  await f("Seller Credit (Other Costs)").fill("90000");
  await blur();
  await expect(btn).toHaveAttribute("data-attention", "true");
  await expect(page.getByText(/Blocks saving: Seller, lender and other credits .* more than the costs they can pay at closing/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeDisabled();
  await btn.click();
  await expect(btn).toHaveAttribute("data-attention", "false");
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeEnabled();
  await expect(page.locator("#max-credit-why")).toContainText("Most allowed");

  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  for (const tag of ["(a)", "(b)", "(c)"]) await expect(printRoot.getByText(tag, { exact: true }).first(), tag).toBeVisible();
  await expect(printRoot.getByText("Borrower-Paid, Financed into the Loan").first()).toBeVisible();
  await expect(printRoot.getByText("Seller-Paid Discount Points (Line 802e)")).toBeVisible();
  await expect(printRoot.getByTestId("line-802")).toContainText("(line G, seller-paid)");
  // With seller-paid fees and points, the formula's Closing Costs are (a) only
  // and its Credits leave out what the seller pays directly; it still adds up.
  const saved = api.quotes["Q-0001"].options[0].results;
  const formula = printRoot.getByTestId("ctc-formula");
  await expect(formula).not.toContainText("(a)");
  const cents = (t: string) => Math.round(Number(t.replace(/[^\d.]/g, "")) * 100);
  const tiles = (await formula.locator(":scope > div").allInnerTexts()).filter((t) => /\$/.test(t)).map((t) => cents(t.split("\n").pop() || ""));
  expect(tiles).toHaveLength(3);
  const atClosing = saved.lines.F - saved.upfrontMiFinanced - saved.sellerPaidFees;
  expect(tiles[1]).toBe(atClosing);
  expect(tiles[2]).toBe(saved.lines.N - saved.sellerPaidFees - saved.sellerPaidPoints);
  expect(tiles[0] + tiles[1] - tiles[2]).toBe(saved.cashToClose);
  // (a), (b), (c) print once, in the closing box under the itemized costs.
  await expect(printRoot.getByText(/Borrower-Paid at Closing/)).toHaveCount(1);
  await expect(printRoot.getByText("Total Estimated Monthly Payment", { exact: true })).toBeVisible();
  // Worksheet order: insurance and taxes before mortgage insurance.
  const text = await printRoot.innerText();
  expect(text.indexOf("Homeowners Insurance")).toBeLessThan(text.indexOf("FHA Mortgage Insurance"));
  expect(text.indexOf("Property Taxes")).toBeLessThan(text.indexOf("FHA Mortgage Insurance"));
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-abc.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });
});

test("Round 6: subdivision fills the quote, closing date recalculates, APR tile, the cash formula adds up, and old quotes delete from the list", async ({ page }) => {
  test.setTimeout(120_000);
  const api = await mockGeekLog(page);
  await openQuotes(page);
  const f = (label: string) => page.getByLabel(label, { exact: true });
  const blur = () => f("Earnest Money").click();

  // Subdivisions tab: the test subdivisions are there; add one.
  const subTab = (name: string) => page.locator("button[aria-pressed]", { hasText: new RegExp(`^${name}$`) });
  await subTab("Subdivisions").click();
  await expect(page.getByText("Test Subdivision 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New Subdivision" }).click();
  await f("Subdivision Name").fill("Willow Creek");
  await f("City").fill("Smyrna");
  await f("ZIP").fill("37167");
  await f("County").selectOption("Rutherford County");
  await f("HOA Dues per Month").fill("95");
  await f("Months of Dues at Closing").fill("2");
  await f("Working Capital Fee").fill("750");
  await f("HOA Transfer Fee").fill("200");
  await page.getByRole("button", { name: "Save Subdivision" }).click();
  await expect(page.getByText("Willow Creek", { exact: true })).toBeVisible();
  expect(Object.values(api.subdivisions).some((x: any) => x.name === "Willow Creek" && x.hoaMonthly === 9500)).toBe(true);

  // New quote: pick Test Subdivision 1 at the top.
  await subTab("Quotes").click();
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  await f("Rate (%)").fill("6.5");
  await f("Sales Price").fill("400000");
  await f("New Construction Subdivision").selectOption({ label: "Test Subdivision 1" });
  await expect(f("City")).toHaveValue("Murfreesboro");
  await expect(f("ZIP")).toHaveValue("37128");
  await expect(f("County")).toHaveValue("Rutherford County");
  await expect(f("HOA Dues per Month")).toHaveValue("150.00");
  const s1300 = "1300. Additional Settlement Charges";
  await expect(f(`Fee name, ${s1300}, row 1`)).toHaveValue("HOA Dues (3 Months)");
  await expect(f(`Amount, ${s1300}, row 1`)).toHaveValue("450.00");
  await expect(f(`Line number, ${s1300}, row 1`)).toHaveValue("1310");
  await expect(f(`Fee name, ${s1300}, row 2`)).toHaveValue("HOA Working Capital Contribution");
  await expect(f(`Amount, ${s1300}, row 2`)).toHaveValue("1,000.00");
  await expect(f(`Fee name, ${s1300}, row 3`)).toHaveValue("HOA Transfer Fee");
  await expect(f(`Amount, ${s1300}, row 3`)).toHaveValue("500.00");
  await expect(f(`Seller-paid, ${s1300}, row 1`)).not.toBeChecked();
  await expect(f(`Finance charge, ${s1300}, row 1`)).not.toBeChecked();
  // Another subdivision replaces the rows instead of adding a second set.
  await f("New Construction Subdivision").selectOption({ label: "Test Subdivision 2" });
  await expect(f(`Amount, ${s1300}, row 1`)).toHaveValue("170.00");
  await expect(f(`Fee name, ${s1300}, row 4`)).toHaveCount(0);
  await f("New Construction Subdivision").selectOption({ label: "Test Subdivision 1" });

  // Closing date: typed-over days of interest follow a new date again.
  await f("Days of interest").fill("9");
  await blur();
  await f("Estimated Closing Date").fill("2027-02-10");
  await expect(f("Days of interest")).toHaveValue("19");

  // Rate and APR tiles at the top of the summary.
  await expect(page.getByTestId("rate-tile")).toContainText("6.500%");
  await expect(page.getByTestId("apr-tile")).toContainText(/\d\.\d{3}%/);

  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  const saved = api.quotes["Q-0001"];
  expect(saved.location.subdivision).toBe("Test Subdivision 1");
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  await expect(printRoot.getByText("Test Subdivision 1", { exact: true })).toBeVisible();
  // The formula's tiles add up to the cash to close the engine saved.
  const r = saved.options[0].results;
  const formula = printRoot.getByTestId("ctc-formula");
  const cents = (t: string) => Math.round(Number(t.replace(/[^\d.]/g, "")) * 100);
  const tiles = (await formula.locator(":scope > div").allInnerTexts()).filter((t) => /\$/.test(t)).map((t) => cents(t.split("\n").pop() || ""));
  expect(tiles).toHaveLength(3);
  expect(tiles[0] + tiles[1] - tiles[2]).toBe(r.cashToClose);
  expect(tiles[0]).toBe(r.downPayment);
  expect(tiles[2]).toBe(r.lines.N);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-r6.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });

  // Delete from the list: select, confirm, gone.
  await page.getByRole("button", { name: "Back to Quotes" }).click();
  await page.getByLabel("Select quote Q-0001").check();
  await page.getByRole("button", { name: "Delete Selected (1)" }).click();
  await expect(page.getByText("Delete quote Q-0001? This cannot be undone")).toBeVisible();
  await page.getByRole("button", { name: "Delete Quote", exact: true }).click();
  await expect(page.getByText("No quotes yet.")).toBeVisible();
  expect(api.quotes["Q-0001"]).toBeUndefined();
});

test("Round 6b: number formats, MI follows the down payment, Monthly Payment section, purchase agreement cap, fee totals, subdivision taxes, print order", async ({ page }) => {
  test.setTimeout(120_000);
  const api = await mockGeekLog(page);
  await openQuotes(page);
  const f = (label: string) => page.getByLabel(label, { exact: true });
  const blur = () => f("Earnest Money").click();
  const subTab = (name: string) => page.locator("button[aria-pressed]", { hasText: new RegExp(`^${name}$`) });

  // A saved subdivision can be edited: add its tax rate; the form checks the math at $300,000.
  await subTab("Subdivisions").click();
  await page.getByRole("button", { name: "Edit Test Subdivision 1" }).click();
  await expect(f("Assessment Ratio (%)")).toHaveValue("25.00");
  await f("City + County Tax Rate (%)").fill("2.8031");
  await expect(page.getByTestId("tax-check")).toContainText("$75,000.00 assessed");
  await expect(page.getByTestId("tax-check")).toContainText("$2,102.33 a year, $175.19 a month");
  if (process.env.QUOTE_SHOTS) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("group", { name: /Edit subdivision/ }).screenshot({ path: `${process.env.QUOTE_SHOTS}/subdivision-form.png` });
  }
  await f("City + County Tax Rate (%)").blur();
  await expect(f("City + County Tax Rate (%)")).toHaveValue("2.803100");
  await page.getByRole("button", { name: "Save Subdivision" }).click();
  expect(api.subdivisions["S-0000000000000001"].taxRatePct).toBe(2.8031);
  expect(api.subdivisions["S-0000000000000001"].assessmentRatioPct).toBe(25);

  await subTab("Quotes").click();
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();

  // Formats: rate to 3 places, money with commas, down payment percent to 2.
  await f("Rate (%)").fill("6.5");
  await f("Sales Price").fill("300000");
  await blur();
  await expect(f("Rate (%)")).toHaveValue("6.500");
  await expect(f("Sales Price")).toHaveValue("300,000.00");
  await expect(f("Down Payment (%)")).toHaveValue("3.50");
  await expect(f("Down Payment ($)")).toHaveValue("10,500.00");

  // Subdivision taxes: the subdivision's rate replaces the county rate and follows the price.
  await f("New Construction Subdivision").selectOption({ label: "Test Subdivision 1" });
  await expect(f("Taxes per month")).toHaveValue("175.19");
  await f("Sales Price").fill("400000");
  await blur();
  await expect(f("Taxes per month")).toHaveValue("233.59");

  // Mortgage insurance follows the down payment: Conventional 5% = 0.37, 10% = 0.27, 20% = none.
  await page.getByRole("button", { name: "Conventional", exact: true }).click();
  await f("Down Payment (%)").fill("5");
  await blur();
  const mi = f("Mortgage insurance (annual %)");
  await expect(mi).toHaveValue("0.37");
  await f("Down Payment (%)").fill("10");
  await blur();
  await expect(mi).toHaveValue("0.27");
  // Typed over, it stays until the down payment changes again.
  await mi.fill("0.31");
  await blur();
  await expect(page.getByRole("button", { name: "Use calculated mortgage insurance" })).toBeVisible();
  await f("Down Payment (%)").fill("20");
  await blur();
  await expect(mi).toHaveValue("0.00");
  // FHA 15-year with 10% down: 0.15 from the HUD table.
  await page.getByRole("button", { name: "FHA", exact: true }).click();
  await f("Term").selectOption("15");
  await f("Down Payment (%)").fill("10");
  await blur();
  await expect(mi).toHaveValue("0.15");

  // The Monthly Payment section stacks the parts and its total matches the summary.
  const pay = page.getByRole("group", { name: "Monthly payment" });
  await expect(pay).toContainText("First Mortgage (P&I)");
  await f("HOA Dues per Month").fill("150");
  await blur();
  const summaryTotal = await page.getByRole("region", { name: "Total Monthly Payment" }).locator("div").nth(1).innerText();
  await expect(pay).toContainText(summaryTotal.trim());
  if (process.env.QUOTE_SHOTS) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await pay.locator("xpath=ancestor::section[1]").screenshot({ path: `${process.env.QUOTE_SHOTS}/monthly-payment.png` });
    await page.locator("#fees-1100").locator("xpath=..").screenshot({ path: `${process.env.QUOTE_SHOTS}/fee-total.png` });
  }

  // Fee totals: at the bottom of an open section, in the green box; beside the title when collapsed.
  const s1100 = "1100. Title Charges";
  await expect(page.getByTestId("total-1100")).toBeVisible();
  await page.getByRole("button", { name: `Collapse ${s1100}` }).click();
  await expect(page.getByTestId("total-1100")).toBeHidden();
  await expect(page.getByLabel(`Subtotal, ${s1100}`)).toBeVisible();
  await page.getByRole("button", { name: `Expand ${s1100}` }).click();

  // Purchase agreement: $4,000 caps all seller money. With the $800 appraisal
  // seller-paid, Max sets the seller credit to $3,200.
  const s800 = "800. Items Payable in Connection with the Loan";
  await f(`Seller-paid, ${s800}, row 3`).check();
  await f("Seller Credit (Other Costs)").fill("5000");
  await f("Seller Credit on Purchase Agreement").fill("4000");
  await blur();
  const btn = page.getByRole("button", { name: "Max Seller Credit" });
  await expect(btn).toHaveAttribute("data-attention", "true");
  await expect(page.locator("#max-credit-why")).toContainText("Over the purchase agreement");
  await expect(page.getByRole("button", { name: "Save and Print" })).toBeDisabled();
  await btn.click();
  await expect(f("Seller Credit (Other Costs)")).toHaveValue("3,200.00");
  await expect(page.getByLabel("Line L")).toContainText("Line L $4,000.00");
  if (process.env.QUOTE_SHOTS) await f("Seller Credit on Purchase Agreement").locator("xpath=ancestor::section[1]").screenshot({ path: `${process.env.QUOTE_SHOTS}/credits.png` });

  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  expect(api.quotes["Q-0001"].options[0].inputs.contractSellerCredit).toBe(400000);
  await page.emulateMedia({ media: "print" });
  const printRoot = page.locator(".mgq-print-root");
  const text = await printRoot.innerText();
  expect(text).not.toMatch(/Purchase Agreement/i);
  // Itemized costs print first, then the transaction summary; line F points up.
  expect(text.indexOf("Itemized Costs (Line F)")).toBeLessThan(text.indexOf("Transaction Summary"));
  await expect(printRoot.getByText("Borrower Closing Costs (Itemized Above)")).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pdfPages(pdf), "Legal printout pages").toBe(1);
  if (process.env.QUOTE_PDF_OUT) (await import("node:fs")).writeFileSync(process.env.QUOTE_PDF_OUT.replace(/\.pdf$/, "-r6b.pdf"), pdf);
  await page.emulateMedia({ media: "screen" });
});

test("Other Credits: Lender Credit counts toward the IPC limit and Max Seller Credit, Earnest Money does not; no MI note on the printout", async ({ page }) => {
  test.setTimeout(90_000);
  await mockGeekLog(page);
  await openQuotes(page);
  const f = (label: string) => page.getByLabel(label, { exact: true });
  const blur = () => f("Earnest Money").click();
  const num = (s: string) => Number(s.replace(/[$,]/g, ""));
  await page.getByRole("button", { name: "New Quote" }).click();
  await page.getByRole("menuitem", { name: "Start Blank" }).click();
  await f("Sales Price").fill("300000");
  await f("Rate (%)").fill("6.5");
  await blur();

  await page.getByRole("button", { name: "Add Credit" }).click();
  const kind = f("Credit type, row 1");
  await expect(kind).toHaveValue("lender");
  await expect(kind.locator("option")).toHaveText(["Lender Credit", "Earnest Money"]);
  await f("Credit name, row 1").fill("Builder Incentive");
  await f("Credit amount, row 1").fill("2000");
  await blur();

  // As a lender credit it is in the IPC box ($18,000 = 6% of $300,000) and lowers Max by $2,000.
  const ipc = page.getByRole("status", { name: "IPC limit" });
  await expect(ipc).toContainText("lender credits $2,000.00");
  const btn = page.getByRole("button", { name: "Max Seller Credit" });
  await btn.click();
  const maxLender = num(await f("Seller Credit (Other Costs)").inputValue());

  await kind.selectOption("earnest");
  await blur();
  await expect(ipc).not.toContainText("lender credits");
  await expect(btn).toHaveAttribute("data-attention", "false");
  await btn.click();
  const maxEarnest = num(await f("Seller Credit (Other Costs)").inputValue());
  expect(maxEarnest - maxLender).toBeCloseTo(2000, 2);

  // The printout shows the monthly MI with no first-year note.
  await page.getByRole("button", { name: "Save and Print" }).click();
  await expect(page.getByRole("heading", { name: /Quote Q-0001/ })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const text = await page.locator(".mgq-print-root").innerText();
  expect(text).toMatch(/Mortgage Insurance/);
  expect(text).not.toMatch(/recalculated each year|first year;/i);
  await page.emulateMedia({ media: "screen" });
});
