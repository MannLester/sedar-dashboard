import { test, expect } from "./fixtures";
import { documentExpiry, documentGroup } from "../src/lib/documents";
import { expiryBase, seed } from "../src/lib/mock";

test("document groups are exclusive and expiry dates match demo records", () => {
  const document = seed()[0];
  expect(documentGroup({ ...document, days: undefined }, expiryBase)).toBe("No expiry");
  expect(documentGroup({ ...document, days: 31 }, expiryBase)).toBe("Valid");
  expect(documentGroup({ ...document, days: 30 }, expiryBase)).toBe("Expiring soon");
  expect(documentGroup({ ...document, days: 0 }, expiryBase)).toBe("Expiring soon");
  expect(documentGroup({ ...document, days: -1 }, expiryBase)).toBe("Expired");
  expect(documentExpiry(document)?.toISOString().slice(0, 10)).toBe("2026-12-04");
});

test("documents show meaningful expiry dates, counted filters, search, and sorting", async ({ page }) => {
  await page.goto("/documents?boat=1");
  const filters = page.getByRole("group", { name: "Document status", exact: true });
  await expect(filters.getByRole("button")).toHaveText([/^All 14$/, /^Expired \d+$/, /^Expiring soon \d+$/, /^Valid \d+$/, /^No expiry 1$/]);
  await expect(page.getByRole("table", { name: "Documents for Sedar 1" })).toBeVisible();
  await expect(page.getByText("MARINA · 2026", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: /04 Dec 2026/ })).toBeVisible();
  const rows = page.locator(".record-row:visible");
  await expect(rows).toHaveCount(14);
  await filters.getByRole("button", { name: "Valid 10", exact: true }).click();
  await expect(rows).toHaveCount(10);
  await filters.getByRole("button", { name: "No expiry 1", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Certificate of ownership");
  await filters.getByRole("button", { name: "All 14", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search documents", exact: true }).fill("  NTC ");
  await expect(rows).toHaveCount(3);
  await page.getByRole("searchbox", { name: "Search documents", exact: true }).fill("no such document");
  await expect(page.getByRole("heading", { name: "No documents found" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters", exact: true }).last().click();
  await expect(rows).toHaveCount(14);
  await page.getByRole("combobox", { name: "Sort documents", exact: true }).selectOption("name");
  await expect(rows.first()).toContainText("Cargo ship safety certificate");
});

test("split view selects records, marks renewal, and closes without a stale deep link", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/documents?boat=1");
  await page.getByRole("button", { name: /Fire extinguisher service certificate/ }).click();
  const detail = page.getByRole("region", { name: "Fire extinguisher service certificate", exact: true });
  await expect(detail).toBeVisible();
  await expect(page).toHaveURL(/record=1-d0/);
  await expect(detail).toContainText("04 Dec 2026");
  await expect(detail).toContainText("No file uploaded yet.");
  await detail.getByRole("button", { name: "I have started the renewal", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Renewal started" })).toBeDisabled();
  await page.getByRole("button", { name: /Ship station license/ }).click();
  await expect(page.getByRole("region", { name: "Ship station license (radio)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close details", exact: true }).click();
  expect(new URL(page.url()).searchParams.has("record")).toBe(false);
  await page.reload();
  await expect(page.locator(".detail:visible")).toHaveCount(0);
});

test("mobile detail panel supports keyboard close, nested upload, and no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/documents?boat=1&record=1-d0");
  const panel = page.getByRole("dialog", { name: "Fire extinguisher service certificate", exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "Close details" })).toBeFocused();
  await panel.getByRole("button", { name: "Upload new copy", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Upload new copy", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "Upload new copy", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("adding a document preserves uploads and provides a working download", async ({ page }) => {
  await page.goto("/documents?boat=1");
  await page.getByRole("button", { name: "Add a document", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a document", exact: true });
  await dialog.locator('input[name="name"]').fill("Port clearance");
  await dialog.locator('input[type="file"]').setInputFiles("public/images/certificate.png");
  await dialog.locator('input[name="number"]').fill("PC-26-001");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Back to Documents", exact: true }).click();
  await expect(page.getByRole("group", { name: "Document status", exact: true }).getByRole("button", { name: "All 15", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Port clearance/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download copy 1", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
});
