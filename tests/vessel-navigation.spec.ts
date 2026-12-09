import { test, expect } from "@playwright/test";

test("vessel navigation groups existing workflows without changing their data", async ({ page }) => {
  await page.goto("/boats/1");
  const nav = page.locator("[data-vessel-navigation]:visible");
  await expect(nav.getByRole("link")).toHaveCount(5);
  await expect(nav.locator('[aria-current="page"]')).toContainText("Overview");
  await expect(nav.getByRole("link", { name: /^Documents/ })).toContainText("14");
  await expect(nav.getByRole("link", { name: /^Documents/ })).toContainText("3 need attention");
  await expect(nav.getByRole("link", { name: /^Crew/ })).toContainText("9");
  const maintenance = nav.getByRole("link", { name: /^Maintenance/ });
  await expect(maintenance).toContainText("18");
  await expect(maintenance).toHaveAttribute("title", /Equipment and servicing/);
  await maintenance.click();
  await expect(page).toHaveURL(/\/boats\/1\/parts$/);
  await expect(page.locator("[data-maintenance-workspace]:visible").getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb", exact: true }).locator('[aria-current="page"]')).toHaveText("Maintenance");
  await expect(page.locator(".record-row:visible")).toHaveCount(18);
  await expect(nav.locator('[aria-current="page"]')).toContainText("Maintenance");
  const inventory = nav.getByRole("link", { name: /^Inventory/ });
  await expect(inventory).toContainText("26");
  await expect(inventory).toHaveAttribute("title", /Consumables and spare parts/);
  await inventory.click();
  await expect(page).toHaveURL(/\/boats\/1\/consumables$/);
  await expect(page.locator("[data-inventory-workspace]:visible").getByRole("heading", { name: "Inventory", exact: true })).toBeVisible();
  await expect(page.locator(".record-row:visible")).toHaveCount(26);
  await nav.getByRole("link", { name: /^Overview/ }).click();
  await expect(page).toHaveURL(/\/boats\/1$/);
  await expect(nav.locator('[aria-current="page"]')).toContainText("Overview");
});

test("mobile vessel navigation scrolls without causing page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1");
  const nav = page.locator("[data-vessel-navigation]:visible");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const inventory = nav.getByRole("link", { name: /^Inventory/ });
  await inventory.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/boats\/1\/consumables$/);
  await expect(nav.locator('[aria-current="page"]')).toContainText("Inventory");
  const viewport = await nav.boundingBox();
  const active = await nav.locator('[aria-current="page"]').boundingBox();
  expect(active!.x).toBeGreaterThanOrEqual(viewport!.x - 1);
  expect(active!.x + active!.width).toBeLessThanOrEqual(viewport!.x + viewport!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("underline tabs fill the row and precede section content", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const section of ["", "/documents", "/parts", "/consumables"]) {
    await page.goto(`/boats/1${section}`);
    const nav = page.locator("[data-vessel-navigation]:visible");
    const heading = await page.getByRole("heading", { name: "M/TUG Sedar 1", exact: true }).boundingBox();
    const tabs = await nav.boundingBox();
    expect(tabs!.y).toBeGreaterThan(heading!.y + heading!.height);
    const links = nav.getByRole("link");
    const first = await links.first().boundingBox();
    const last = await links.last().boundingBox();
    expect(Math.abs(first!.width - last!.width)).toBeLessThan(1);
    expect(Math.abs(last!.x + last!.width - tabs!.x - tabs!.width)).toBeLessThan(2);
    const content = section === "/documents"
      ? page.locator("[data-documents-workspace]:visible")
      : section === "/parts" ? page.locator("[data-maintenance-workspace]:visible")
      : section === "/consumables" ? page.locator("[data-inventory-workspace]:visible")
      : section ? page.locator(".records-panel:visible")
      : page.getByRole("region", { name: "Vessel particulars", exact: true });
    const contentBox = await content.boundingBox();
    expect(contentBox!.y).toBeGreaterThan(tabs!.y + tabs!.height);
    await expect(nav.locator('[aria-current="page"]')).toHaveCSS("background-color", "rgb(237, 247, 247)");
    await expect(nav.locator('[data-severity="red"]')).toHaveCount(2);
  }
});
