import { test, expect } from "./fixtures";
import { expiryBase, boats, seed, status, label, extendSavedFleet } from "../src/lib/mock";
test("coherent sample data and warning boundaries", () => {
  const records = seed();
  expect(records.filter((r) => status(r) !== "green")).toHaveLength(10);
  for (const [section, count] of [
    ["documents", 14],
    ["crew", 9],
    ["consumables", 26],
    ["parts", 19],
  ] as const)
    expect(
      records.filter((r) => r.boat === 1 && r.section === section),
    ).toHaveLength(count);
  const r = records[0];
  expect(status({ ...r, days: 30 }, expiryBase)).toBe("amber");
  expect(status({ ...r, days: 31 }, expiryBase)).toBe("green");
  expect(label({ ...r, days: undefined })).toBe("No expiry");
});
test("nine-vessel fleet extends saved data without overwriting or duplicating records", () => {
  expect(boats).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const saved = seed().filter((r) => ![5, 8, 9].includes(r.boat));
  saved[0].days = 1200;
  const extended = extendSavedFleet(saved);
  expect(extended[0]).toBe(saved[0]);
  expect(extended[0].days).toBe(1200);
  for (const boat of [5, 8, 9]) {
    expect(extended.filter((r) => r.boat === boat)).toHaveLength(68);
  }
  expect(extendSavedFleet(extended)).toBe(extended);
  expect(extended.every((r) => !r.name.includes("undefined"))).toBe(true);
});
test("certificate renewal archives old copy and persists", async ({ page }) => {
  await page.goto("/documents?boat=1");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await page
    .getByRole("button", { name: "Upload new copy", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Upload new copy" });
  await dialog
    .locator("input[type=file]")
    .setInputFiles("public/images/certificate.png");
  await dialog.locator("input[name=number]").fill("FES-26-1004");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Back to Documents" }).click();
  await expect(page.locator(".alert-link b")).toHaveText("9");
  await expect(page.locator(".history").first()).toContainText("FES-26-1004");
  await page.reload();
  await expect(page.locator(".alert-link b")).toHaveText("9");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Download copy 1" }),
  ).toBeVisible();
});
test("stock validation and delivery update all task counts", async ({
  page,
}) => {
  await page.goto("/inventory?boat=1");
  await page.getByRole("button", { name: /Lube oil SAE 40/ }).click();
  await page.getByRole("button", { name: "Record usage", exact: true }).click();
  await page.getByRole("dialog").locator("input[name=quantity]").fill("121");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Not enough stock",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel" })
    .click();
  await page
    .locator(".detail")
    .getByRole("button", { name: "Record a delivery" })
    .click();
  await page.getByRole("dialog").locator("input[name=quantity]").fill("100");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.locator("[data-stock-quantity]")).toContainText("220");
  await expect(page.locator(".alert-link b")).toHaveText("9");
});
test("logging service deducts stock and removes due task", async ({ page }) => {
  await page.goto("/boats/1/parts");
  await page.getByRole("button", { name: /Port main engine Yanmar/ }).click();
  await page
    .locator(".detail")
    .getByRole("button", { name: "Log a service" })
    .click();
  await page.getByRole("dialog").locator("input[name=quantity]").fill("60");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.locator(".alert-link b")).toHaveText("9");
  await page.goto("/inventory?boat=1");
  await expect(
    page.getByRole("row").filter({ hasText: "Lube oil SAE 40" }),
  ).toContainText("60 L");
});
test("crew transfer changes assignment counts", async ({ page }) => {
  await page.goto("/crew?boat=1");
  await page.getByRole("button", { name: /Jose Dela Cruz/ }).click();
  await page.getByRole("button", { name: "Move to another boat" }).click();
  await page.getByRole("dialog").locator("select").selectOption("2");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page.locator(".record-row").filter({ hasText: "Jose Dela Cruz" }),
  ).toHaveCount(0);
  await page.goto("/boats/2/crew");
  await expect(
    page.locator(".record-row").filter({ hasText: "Jose Dela Cruz" }),
  ).toHaveCount(1);
});
test("mobile navigation, translation, coming soon and keyboard dialog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(9);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await page.goto("/menu");
  await page.locator(".language button").last().click();
  await page.goto("/boats");
  await expect(
    page.getByRole("heading", { name: "Mga bangka", exact: true }),
  ).toBeVisible();
  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Mga ulat" })).toBeVisible();
  await page.goto("/documents?boat=1");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await page
    .getByRole("button", { name: "Mag-upload ng bagong kopya" })
    .click();
  const uploadDialog = page.getByRole("dialog", { name: "Mag-upload ng bagong kopya", exact: true });
  await expect(uploadDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(uploadDialog).toBeHidden();
});

test("healthy boats show success rather than warning cues", async ({
  page,
}) => {
  await page.goto("/boats/2");
  const summary = page.locator(".overview-columns .urgent");
  await expect(
    summary.getByRole("heading", { name: "All good" }),
  ).toBeVisible();
  await expect(summary).toContainText("No outstanding tasks for this boat.");
  await expect(summary).not.toContainText("\u26a0");
  await expect(summary).not.toContainText("Needs attention");
  await page.goto("/boats/1");
  await expect(
    page
      .locator(".overview-columns .urgent")
      .getByRole("heading", { name: "Needs attention" }),
  ).toBeVisible();
  await page.goto("/documents?boat=1");
  await expect(
    page.getByRole("button", { name: "Add a document" }),
  ).not.toContainText("\u26a0");
});

test("alerts bell opens outstanding items and links to records and tasks", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Alerts 10" });
  await expect(trigger.locator("svg")).toBeVisible();
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Alerts", exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.locator(".alert-item")).toHaveCount(10);
  await panel
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".detail:visible")).toContainText(
    "Fire extinguisher service certificate",
  );
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await trigger.click();
  await page
    .getByRole("heading", { name: "Documents", exact: false })
    .first()
    .click({ force: true });
  await expect(panel).toBeHidden();
  await trigger.click();
  await panel.getByRole("link", { name: "View all tasks" }).click();
  await expect(page).toHaveURL(/\/todo$/);
  await expect(
    page.getByRole("heading", { name: "To do", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main:visible .task")).toHaveCount(10);
});

test("sidebar highlights the boat across sections and browser navigation", async ({
  page,
}) => {
  await page.goto("/boats/7");
  const sidebar = page.locator(".sidebar:visible");
  const seven = sidebar.locator('a[href="/boats/7"]');
  const fleet = sidebar.locator('a[href="/boats"]');
  await expect(seven).toHaveClass("active");
  await expect(seven).toHaveAttribute("aria-current", "page");
  await expect(fleet).not.toHaveClass("active");
  await page.locator('[data-vessel-navigation] a[href="/boats/7/documents"]').click();
  await expect(seven).toHaveAttribute("aria-current", "location");
  await sidebar.locator('a[href="/boats/1"]').click();
  await expect(sidebar.locator('a[href="/boats/1"]')).toHaveClass("active");
  await expect(seven).not.toHaveClass("active");
  await page.goBack();
  await expect(seven).toHaveClass("active");
  await fleet.click();
  await expect(fleet).toHaveAttribute("aria-current", "page");
  await expect(sidebar.locator(".fleet-nav .active:not(.fleet-view-all)")).toHaveCount(0);
});
