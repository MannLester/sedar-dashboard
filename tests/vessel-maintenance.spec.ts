import { test, expect } from "@playwright/test";
import { seed } from "../src/lib/mock";
import { maintenanceGroup, remainingHours } from "../src/lib/maintenance";

test("service groups handle boundaries and missing readings without assuming zero", () => {
  const record = seed().find((record) => record.id === "1-p0")!;
  expect(remainingHours(record)).toBe(40);
  for (const [remaining, group] of [[-1, "Due now"], [0, "Due now"], [1, "Due soon"], [50, "Due soon"], [51, "Not due"]] as const) {
    expect(maintenanceGroup({ ...record, next: record.hours! + remaining })).toBe(group);
  }
  expect(maintenanceGroup({ ...record, hours: undefined })).toBe("Not recorded");
  expect(maintenanceGroup({ ...record, next: undefined })).toBe("Not recorded");
  expect(remainingHours({ ...record, hours: 0, next: 0 })).toBe(0);
});

test("maintenance table offers search, counted filters, meaningful columns, and sorting", async ({ page }) => {
  await page.goto("/boats/1/parts");
  const workspace = page.locator("[data-maintenance-workspace]:visible");
  const filters = workspace.getByRole("group", { name: "Service status" });
  await expect(filters.getByRole("button")).toHaveText(["All 18", "Due now 0", "Due soon 1", "Not due 17", "Not recorded 0"]);
  await expect(workspace).not.toContainText("last entered");
  await expect(workspace.getByRole("columnheader")).toHaveText(["Equipment / model", "Running hours", "Next service at", "Remaining / status", "Open"]);
  await expect(workspace.locator(".record-row").first()).toContainText("Port main engine");
  await filters.getByRole("button", { name: "Due soon 1", exact: true }).click();
  await expect(workspace.locator(".record-row")).toHaveCount(1);
  await expect(workspace).toContainText("40 h left");
  await filters.getByRole("button", { name: "All 18", exact: true }).click();
  await workspace.getByRole("searchbox", { name: "Search equipment", exact: true }).fill("yanmar");
  await expect(workspace.locator(".record-row")).toHaveCount(2);
  await workspace.getByRole("searchbox", { name: "Search equipment", exact: true }).fill("missing model");
  await expect(workspace.getByRole("heading", { name: "No equipment found" })).toBeVisible();
  await workspace.getByRole("button", { name: "Clear filters" }).last().click();
  await workspace.getByRole("combobox", { name: "Sort equipment" }).selectOption("name");
  const names = await workspace.locator(".record-row strong").allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
});

test("hours entry selects equipment, prevents decreases, and persists the correct reading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/boats/1/parts");
  await page.getByRole("button", { name: "Enter hours", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Enter hours", exact: true });
  await dialog.getByRole("combobox").selectOption("1-p1");
  await expect(dialog.locator('input[name="quantity"]')).toHaveValue("12455");
  await dialog.locator('input[name="quantity"]').fill("12000");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Running hours cannot decrease");
  await dialog.locator('input[name="quantity"]').fill("12530");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const detail = page.getByRole("region", { name: "Starboard main engine", exact: true });
  await expect(detail).toContainText("10 h overdue");
  await expect(detail).toContainText("Due now");
  await page.reload();
  await expect(detail).toContainText("12,530 h");
  await detail.getByRole("button", { name: "Plan service", exact: true }).click();
  const plan = page.getByRole("dialog", { name: "Plan service", exact: true });
  await plan.locator('textarea[name="note"]').fill("Inspect fuel filters");
  await plan.getByRole("button", { name: "Save", exact: true }).click();
  await expect(detail).toContainText("Service planned · Inspect fuel filters");
  await detail.getByRole("button", { name: "Close details", exact: true }).click();
  expect(new URL(page.url()).searchParams.has("record")).toBe(false);
});

test("missing readings stay neutral and mobile service dialogs restore focus", async ({ page }) => {
  const records = seed();
  delete records.find((record) => record.id === "1-p0")!.hours;
  await page.addInitScript((records) => localStorage.setItem("sedar-records", JSON.stringify(records)), records);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1/parts");
  const filters = page.getByRole("group", { name: "Service status" });
  await filters.getByRole("button", { name: "Not recorded 1", exact: true }).click();
  await expect(page.locator(".record-row:visible")).toHaveCount(1);
  await page.getByRole("button", { name: /Port main engine/ }).click();
  const panel = page.getByRole("dialog", { name: "Port main engine", exact: true });
  await expect(panel).toContainText("Not recorded");
  await expect(panel.getByRole("button", { name: "Close details" })).toBeFocused();
  await panel.getByRole("button", { name: "Log a service", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log a service", exact: true });
  await log.locator('input[name="quantity"]').fill("0");
  await log.getByRole("button", { name: "Save", exact: true }).click();
  await expect(log.getByRole("alert")).toContainText("Enter running hours");
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("button", { name: "Log a service", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  for (const width of [320, 390, 768, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
