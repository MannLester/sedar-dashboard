import { test, expect } from "@playwright/test";

test("grid/list toggle keeps filters, sorting, records, and navigation", async ({ page }) => {
  await page.goto("/boats");
  const gridButton = page.getByRole("button", { name: "Grid view", exact: true });
  const listButton = page.getByRole("button", { name: "List view", exact: true });
  await expect(gridButton).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox", { name: "Sort vessels", exact: true }).selectOption("urgent");
  await page.locator('[data-metric="attention"]').click();
  await listButton.click();
  await expect(listButton).toHaveAttribute("aria-pressed", "true");
  const rows = page.locator('[data-view="list"] tbody tr');
  await expect(page.getByRole("table", { name: "Fleet list", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader")).toHaveText(["Vessel", "Operational status", "Attention", "Details"]);
  await expect(rows).toHaveCount(3);
  await expect(rows.locator("h2")).toHaveText(["M/TUG Sedar 1", "M/TUG Sedar 3", "M/TUG Sedar 7"]);
  await expect(rows.first().locator("[data-operation]")).toContainText("Available");
  await expect(rows.first()).toContainText("8 need attention");
  await expect(rows.first().locator("dl")).toHaveCount(0);
  const first = await rows.nth(0).boundingBox();
  const second = await rows.nth(1).boundingBox();
  expect(first!.x).toBe(second!.x);
  expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height - 1);
  await gridButton.click();
  await expect(page.locator('[data-view="grid"] .boat-row')).toHaveCount(3);
  await expect(page.getByRole("combobox", { name: "Sort vessels", exact: true })).toHaveValue("urgent");
  await listButton.focus();
  await page.keyboard.press("Space");
  await expect(listButton).toHaveAttribute("aria-pressed", "true");
  await rows.filter({ hasText: "Sedar 3" }).getByRole("link", { name: "View details for M/TUG Sedar 3", exact: true }).click();
  await expect(page).toHaveURL(/\/boats\/3$/);
});

test("list preference persists and remains usable on mobile", async ({ page }) => {
  await page.goto("/boats");
  await page.getByRole("button", { name: "List view", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "List view", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const width of [1440, 1201, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('[data-view="list"] tbody tr')).toHaveCount(9);
    await expect(page.getByRole("button", { name: "Grid view", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.getByRole("searchbox", { name: "Search vessels" }).fill("Sedar 9");
  await expect(page.locator('[data-view="list"] tbody tr')).toHaveCount(1);
  await page.getByRole("button", { name: "Grid view", exact: true }).click();
  await expect(page.locator('[data-view="grid"] .boat-row')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Grid view", exact: true })).toHaveAttribute("aria-pressed", "true");
});
