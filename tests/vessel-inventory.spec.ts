import { test, expect } from "@playwright/test";
import { seed } from "../src/lib/mock";
import { compareStockUrgency, stockGroup } from "../src/lib/inventory";

test("stock groups distinguish zero, reorder boundaries, and missing data without mixing units", () => {
  const item = seed().find((record) => record.id === "1-s0")!;
  expect(stockGroup(item)).toBe("Low stock");
  expect(stockGroup({ ...item, quantity: 0 })).toBe("Out of stock");
  expect(stockGroup({ ...item, quantity: 200 })).toBe("Enough");
  expect(stockGroup({ ...item, quantity: undefined })).toBe("Not recorded");
  expect(stockGroup({ ...item, threshold: undefined })).toBe("Not recorded");
  expect(stockGroup({ ...item, quantity: -1 })).toBe("Not recorded");
  expect(stockGroup({ ...item, quantity: 0, threshold: 0 })).toBe("Out of stock");
  expect(stockGroup({ ...item, quantity: 1, threshold: 0 })).toBe("Enough");
  const sorted = [
    { ...item, name: "Enough", quantity: 300 },
    { ...item, name: "Unknown", quantity: undefined },
    { ...item, name: "Low", quantity: 100 },
    { ...item, name: "Empty", quantity: 0 },
  ].sort(compareStockUrgency);
  expect(sorted.map((record) => record.name)).toEqual(["Empty", "Low", "Unknown", "Enough"]);
});

test("inventory table provides counted filters, unit-aware quantities, search, and sorting", async ({ page }) => {
  await page.goto("/boats/1/consumables");
  const workspace = page.locator("[data-inventory-workspace]:visible");
  const filters = workspace.getByRole("group", { name: "Stock filters" });
  await expect(filters.getByRole("button")).toHaveText(["All 26", "Out of stock 0", "Low stock 3", "Enough 23", "Order requested 0", "Not recorded 0"]);
  await expect(workspace.getByRole("columnheader")).toHaveText(["Item", "On hand", "Reorder level", "Stock status", "Open"]);
  await expect(workspace.getByRole("progressbar")).toHaveCount(0);
  await expect(workspace.getByRole("row").filter({ hasText: "Lube oil SAE 40" })).toContainText("120 L");
  await expect(workspace.getByRole("row").filter({ hasText: "Lube oil SAE 40" })).toContainText("200 L");
  await filters.getByRole("button", { name: "Low stock 3", exact: true }).click();
  await expect(workspace.locator(".record-row")).toHaveCount(3);
  await workspace.getByRole("searchbox", { name: "Search inventory", exact: true }).fill("  FUEL FILTER ");
  await expect(workspace.locator(".record-row")).toHaveCount(1);
  await workspace.getByRole("searchbox", { name: "Search inventory", exact: true }).fill("no such item");
  await expect(workspace.getByRole("heading", { name: "No inventory found" })).toBeVisible();
  await workspace.getByRole("button", { name: "Clear filters" }).last().click();
  await workspace.getByRole("combobox", { name: "Sort inventory" }).selectOption("name");
  const names = await workspace.locator(".record-row strong").allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
});

test("selected-item panel records requests without changing stock, then delivery and usage update counts", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/boats/1/consumables?record=1-s0");
  const panel = page.getByRole("region", { name: "Lube oil SAE 40", exact: true });
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("120 L");
  await expect(panel.locator('[data-status="Low stock"]')).toHaveCSS("color", "rgb(255, 255, 255)");
  await panel.getByRole("button", { name: "Order more", exact: true }).click();
  const order = page.getByRole("dialog", { name: "Order more", exact: true });
  await order.locator('input[name="quantity"]').fill("150");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel).toContainText("Order requested · 150 L");
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("120 L");
  const filters = page.getByRole("group", { name: "Stock filters" });
  await filters.getByRole("button", { name: "Order requested 1", exact: true }).click();
  await expect(page.locator(".record-row:visible")).toHaveCount(1);
  await panel.getByRole("button", { name: "Record a delivery", exact: true }).click();
  const delivery = page.getByRole("dialog", { name: "Record a delivery", exact: true });
  await delivery.locator('input[name="quantity"]').fill("100");
  await delivery.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("220 L");
  await expect(filters.getByRole("button", { name: "Low stock 2", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Record usage", exact: true }).click();
  const usage = page.getByRole("dialog", { name: "Record usage", exact: true });
  await usage.locator('input[name="quantity"]').fill("221");
  await usage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(usage.getByRole("alert")).toContainText("Not enough stock");
  await usage.locator('input[name="quantity"]').fill("220");
  await usage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("0 L");
  await expect(panel).toContainText("Out of stock");
  await page.reload();
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("0 L");
  await expect(panel).toContainText("-220 L");
  await panel.getByRole("button", { name: "Close details", exact: true }).click();
  expect(new URL(page.url()).searchParams.has("record")).toBe(false);
});

test("header delivery can switch items and persists the right deep link", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/boats/1/consumables");
  await page.getByRole("button", { name: "Record a delivery", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Record a delivery", exact: true });
  await dialog.getByRole("combobox").selectOption("1-s1");
  await dialog.locator('input[name="quantity"]').fill("4");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const panel = page.getByRole("region", { name: "Fuel filter, main engine", exact: true });
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("6 pcs");
  await expect(page).toHaveURL(/record=1-s1/);
  await page.reload();
  await expect(panel.locator("[data-stock-quantity]")).toHaveText("6 pcs");
});

test("mobile inventory supports nested dialogs, focus restoration, and narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1/consumables");
  await page.getByRole("button", { name: /Lube oil SAE 40/ }).click();
  const panel = page.getByRole("dialog", { name: "Lube oil SAE 40", exact: true });
  const close = panel.getByRole("button", { name: "Close details", exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(panel.getByRole("button", { name: "Print history" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await panel.getByRole("button", { name: "Record usage", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Record usage", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("button", { name: "Record usage", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: /Lube oil SAE 40/ })).toBeFocused();
  for (const width of [320, 390, 768, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("missing stock readings are neutral and not treated as a zero opening balance", async ({ page }) => {
  const records = seed();
  delete records.find((record) => record.id === "1-s0")!.quantity;
  await page.addInitScript((records) => localStorage.setItem("sedar-records", JSON.stringify(records)), records);
  await page.goto("/boats/1/consumables");
  await page.getByRole("group", { name: "Stock filters" }).getByRole("button", { name: "Not recorded 1", exact: true }).click();
  await page.getByRole("button", { name: /Lube oil SAE 40/ }).click();
  await expect(page.locator("[data-stock-quantity]")).toHaveText("—");
  await page.locator(".detail:visible").getByRole("button", { name: "Record a delivery", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Record a delivery", exact: true });
  await dialog.locator('input[name="quantity"]').fill("100");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("opening balance");
});
