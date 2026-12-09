import { test, expect } from "@playwright/test";

test("new vessels have working detail pages and seeded records", async ({ page }) => {
  for (const boat of [5, 8, 9]) {
    await page.goto(`/boats/${boat}/documents`);
    await expect(page.getByRole("heading", { name: `M/TUG Sedar ${boat}`, exact: true })).toBeVisible();
    await expect(page.locator(".record-row:visible")).toHaveCount(14);
  }
});

test("fleet shows live attention separately from operational status", async ({ page }) => {
  await page.goto("/boats");
  await expect(page.getByRole("heading", { name: "Fleet", exact: true })).toBeVisible();
  const cards = page.locator(".boat-grid .boat-row");
  await expect(cards).toHaveCount(9);
  await expect(page.getByText("Status:", { exact: true })).toBeVisible();
  await expect(page.getByText("Attention:", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Operational status", exact: true }).locator("option:checked")).toHaveText("All");
  await expect(cards.filter({ hasText: "Sedar 1" })).toContainText("Available");
  await expect(cards.filter({ hasText: "Sedar 1" })).toContainText("8 need attention");
  await expect(cards.filter({ hasText: "Sedar 2" })).toContainText("On a job");
  await expect(cards.filter({ hasText: "Sedar 2" })).toContainText("Nothing needs attention");
  await expect(cards.filter({ hasText: "Sedar 6" })).toContainText("In dry dock until 15 Dec");
  await expect(page.getByRole("status").filter({ hasText: "9 vessels" })).toBeVisible();
  await cards.filter({ hasText: "Sedar 3" }).click();
  await expect(page).toHaveURL(/\/boats\/3$/);
});

test("photo-led cards show overlaid status and footer attention without specifications", async ({ page }) => {
  await page.goto("/boats");
  const card = page.locator('.boat-grid a[href="/boats/1"]');
  await expect(card.getByRole("heading", { name: "M/TUG Sedar 1", exact: true })).toBeVisible();
  const specs = card.locator('dl[aria-label="Vessel specifications"]');
  await expect(specs).toHaveCount(0);
  const status = card.locator("[data-operation]");
  await expect(status).toHaveCSS("position", "absolute");
  for (const tag of await page.locator(".boat-grid [data-operation]").all()) {
    expect(await tag.evaluate((el) => getComputedStyle(el, "::before").content)).toBe('""');
    expect(await tag.evaluate((el) => getComputedStyle(el, "::before").width)).toBe("5px");
  }
  const image = await card.locator("img").boundingBox();
  const badge = await status.boundingBox();
  expect(badge!.y).toBeGreaterThan(image!.y);
  expect(badge!.y + badge!.height).toBeLessThan(image!.y + image!.height);
  const attention = card.locator("[data-attention]");
  await expect(attention).toHaveText("8 need attention");
  await expect(attention).toHaveCSS("border-radius", "999px");
  await expect(attention.locator("> svg")).toBeVisible();
  await expect(attention.locator("strong")).toHaveText("8");
  const footer = attention.locator("..");
  await expect(footer).toContainText("View full details");
  await expect(footer).toHaveCSS("border-top-width", "1px");
  const healthy = page.locator('.boat-grid a[href="/boats/2"] [data-attention]');
  await expect(healthy).toContainText("All clear");
  await expect(healthy).toHaveAttribute("data-attention", "green");
});

test("vessel cards respond to hover and keyboard focus while respecting reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/boats");
  const card = page.locator('.boat-grid a[href="/boats/1"]');
  await card.hover();
  await expect(card).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -4)");
  await expect(card.locator("img")).toHaveCSS("transform", "matrix(1.035, 0, 0, 1.035, 0, 0)");
  await expect(card.locator("div").filter({ hasText: /^View full details/ }).last().locator('span[aria-hidden="true"]')).toHaveCSS("transform", "matrix(1, 0, 0, 1, 3, 0)");
  await page.mouse.move(0, 0);
  await page.keyboard.press("Tab");
  await card.focus();
  await expect(card).toBeFocused();
  await expect(card).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -4)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(card).toHaveCSS("transform", "none");
  await expect(card.locator("img")).toHaveCSS("transform", "none");
  await expect(card).toHaveCSS("transition-duration", "0s");
});

test("local search, combined filters, and empty-state reset work", async ({ page }) => {
  await page.goto("/boats");
  const cards = page.locator(".boat-grid .boat-row");
  await page.getByRole("combobox", { name: "Operational status", exact: true }).selectOption("Available");
  await expect(cards).toHaveCount(5);
  await page.getByRole("combobox", { name: "Attention level", exact: true }).selectOption("expired");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Sedar 1");
  await expect(page.getByRole("status").filter({ hasText: /^1 vessel,/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search vessels", exact: true }).fill("  SEDAR 3 ");
  await expect(cards).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No vessels found" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters", exact: true }).last().click();
  await expect(cards).toHaveCount(9);
  await page.getByRole("searchbox", { name: "Search vessels", exact: true }).fill("  SEDAR 3 ");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("1 needs attention");
});

test("attention filters use current saved records rather than fixed counts", async ({ page }) => {
  await page.goto("/boats");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(9);
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("sedar-records") || "[]");
    localStorage.setItem("sedar-records", JSON.stringify(
      records.filter((record: { boat: number }) => record.boat !== 1),
    ));
  });
  await page.reload();
  await page.getByRole("combobox", { name: "Attention level", exact: true }).selectOption("attention");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(2);
  await expect(page.locator('[data-metric="attention"] strong')).toHaveText("2");
  await page.getByRole("combobox", { name: "Attention level", exact: true }).selectOption("healthy");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(7);
});

test("featured metrics summarize the full fleet independently of filters", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/boats");
  await expect(page.locator("[data-metric]")).toHaveCount(4);
  await expect(page.locator('[data-metric="total"] strong')).toHaveText("9");
  await expect(page.locator('[data-metric="available"] strong')).toHaveText("5");
  await expect(page.locator('[data-metric="assigned"] strong')).toHaveText("3");
  await expect(page.locator('[data-metric="attention"] strong')).toHaveText("3");
  await expect(page.locator('[data-metric="total"]')).toHaveCSS("background-color", "rgb(16, 47, 73)");
  const total = await page.locator('[data-metric="total"]').boundingBox();
  const supporting = await page.locator('[data-metric="available"]').boundingBox();
  expect(total!.width).toBeGreaterThan(supporting!.width * 1.4);
  for (const metric of await page.locator("[data-metric]").all()) {
    const icon = metric.locator(":scope > svg");
    await expect(icon).toHaveAttribute("aria-hidden", "true");
    await expect(icon).toHaveCSS("right", "-14px");
    await expect(metric).toHaveCSS("overflow", "hidden");
  }
  await expect(page.locator('[data-metric="available"] > svg')).toHaveCSS("width", "100px");
  await expect(page.locator('[data-metric="total"] > svg')).toHaveCSS("width", "120px");
  await page.getByRole("searchbox", { name: "Search vessels" }).fill("Sedar 1");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(1);
  await expect(page.locator('[data-metric="total"] strong')).toHaveText("9");
  await expect(page.locator('[data-metric="attention"] strong')).toHaveText("3");
});

test("metric shortcuts filter vessels, sync dropdowns, and reset on desktop and mobile", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/boats");
    const total = page.locator('[data-metric="total"]:visible');
    const available = page.locator('[data-metric="available"]:visible');
    const assigned = page.locator('[data-metric="assigned"]:visible');
    const attention = page.locator('[data-metric="attention"]:visible');
    const cards = page.locator(".boat-grid:visible .boat-row");
    await expect(total).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("searchbox", { name: "Search vessels" }).fill("Sedar 1");
    await available.click();
    await expect(cards).toHaveCount(5);
    await expect(page.getByRole("searchbox", { name: "Search vessels" })).toHaveValue("");
    await expect(available).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("combobox", { name: "Operational status", exact: true })).toHaveValue("Available");
    await assigned.click();
    await expect(cards).toHaveCount(3);
    await expect(assigned).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("combobox", { name: "Operational status", exact: true })).toHaveValue("On a job");
    await attention.click();
    await expect(cards).toHaveCount(3);
    await expect(attention).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("combobox", { name: "Operational status", exact: true })).toHaveValue("all");
    await expect(page.getByRole("combobox", { name: "Attention level", exact: true })).toHaveValue("attention");
    await attention.click();
    await expect(cards).toHaveCount(9);
    await expect(total).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("combobox", { name: "Operational status", exact: true }).selectOption("Available");
    await expect(available).toHaveAttribute("aria-pressed", "true");
    await total.focus();
    await page.keyboard.press("Enter");
    await expect(cards).toHaveCount(9);
    await expect(total).toBeFocused();
    await available.focus();
    await page.keyboard.press("Space");
    await expect(cards).toHaveCount(5);
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(cards).toHaveCount(9);
    await expect(total).toHaveAttribute("aria-pressed", "true");
  }
});

test("mobile metrics use a two-by-two layout without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats");
  const total = await page.locator('[data-metric="total"]').boundingBox();
  const available = await page.locator('[data-metric="available"]').boundingBox();
  const assigned = await page.locator('[data-metric="assigned"]').boundingBox();
  const attention = await page.locator('[data-metric="attention"]').boundingBox();
  expect(total!.y).toBe(available!.y);
  expect(assigned!.y).toBe(attention!.y);
  expect(assigned!.y).toBeGreaterThan(total!.y);
  for (const metric of await page.locator("[data-metric]").all()) {
    await expect(metric).toHaveCSS("overflow", "hidden");
    for (const text of await metric.locator(":scope > span").all()) {
      expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("fleet uses a single local search with an unframed title and icon-only alerts", async ({ page }) => {
  await page.goto("/boats");
  await expect(page.locator(".workspace > header")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Search boats, people or documents" })).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expect(page.getByText("FLEET OPERATIONS · VESSEL DIRECTORY", { exact: true })).toBeVisible();
  await expect(page.getByText("Your vessels, operational status, and outstanding items.", { exact: true })).toHaveCount(0);
  await expect(page.locator('[data-metric="total"] strong')).toHaveText("9");
  await expect(page.locator('[data-metric="attention"] strong')).toHaveText("3");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb", exact: true });
  await expect(crumbs.getByRole("link", { name: "Workspace", exact: true })).toBeVisible();
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Fleet");
  await expect(page.getByRole("heading", { name: "Fleet", exact: true })).toHaveCSS("font-size", "42px");
  const alerts = page.getByRole("button", { name: "Alerts 10", exact: true });
  await expect(alerts).toBeVisible();
  await expect(alerts).toHaveCSS("border-top-width", "0px");
  await expect(alerts).toHaveText("10");
  const breadcrumbBox = await crumbs.boundingBox();
  const alertBox = await alerts.boundingBox();
  expect(Math.abs(
    breadcrumbBox!.y + breadcrumbBox!.height / 2 - alertBox!.y - alertBox!.height / 2,
  )).toBeLessThan(2);
  await page.getByRole("searchbox", { name: "Search vessels", exact: true }).fill("Sedar 4");
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(page.locator(".boat-grid .boat-row")).toHaveCount(9);
  await expect(page.getByRole("searchbox", { name: "Search vessels", exact: true })).toHaveValue("");
});

test("alerts remain usable on mobile and hide the count when the fleet is healthy", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats");
  await page.getByRole("button", { name: "Alerts 10", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Alerts", exact: true });
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.evaluate(() => localStorage.setItem("sedar-records", "[]"));
  await page.reload();
  const alerts = page.getByRole("button", { name: "Alerts 0", exact: true });
  await expect(alerts).toBeVisible();
  await expect(alerts.locator("b")).toHaveCount(0);
  await alerts.click();
  await expect(page.getByRole("dialog", { name: "Alerts", exact: true })).toContainText("Your fleet is up to date.");
});

test("mobile fleet keeps local filters, single-column cards, and translations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats");
  await expect(page.getByRole("searchbox", { name: "Search vessels" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Operational status" })).toBeVisible();
  const cards = page.locator(".boat-grid .boat-row");
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(first?.x).toBe(second?.x);
  expect(second!.y).toBeGreaterThan(first!.y + first!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.goto("/menu");
  await page.locator(".language button").last().click();
  await page.goto("/boats");
  await expect(page.getByRole("heading", { name: "Mga bangka", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Katayuan ng operasyon" }).selectOption("In dry dock");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Nasa dry dock");
});
