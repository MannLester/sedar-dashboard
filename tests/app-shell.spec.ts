import { test, expect } from "./fixtures";

test("breadcrumbs identify the current section and navigate to its vessel", async ({
  page,
}) => {
  await page.goto("/boats/1/documents");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb", exact: true });
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Documents");
  await crumbs.getByRole("link", { name: "Sedar 1" }).click();
  await expect(page).toHaveURL(/\/boats\/1$/);
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Sedar 1");
  await crumbs.getByRole("link", { name: "Fleet", exact: true }).click();
  await expect(page).toHaveURL(/\/boats$/);
});

test("vessel hero appears only on overview and sections have no top tab strip", async ({ page }) => {
  await page.goto("/boats/1");
  await expect(page.getByText("FLEET OPERATIONS · VESSEL WORKSPACE")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Vessel sections" })).toHaveCount(0);

  for (const [section, title] of [
    ["documents", "Statutory & Certificates"],
    ["crew", "Crewing & Manning"],
    ["parts", "Maintenance (PMS)"],
    ["consumables", "Spares & Consumables"],
    ["requisitions", "Requisitions"],
  ]) {
    await page.goto(`/boats/1/${section}`);
    await expect(page.getByText("FLEET OPERATIONS · VESSEL WORKSPACE")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Vessel sections" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
});

test("skip link reaches content and language controls expose selection", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("header .language")).toHaveCount(0);
  await page.goto("/menu");
  const language = page.getByRole("group", { name: "Language", exact: true });
  await expect(language.getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
  await language.getByRole("button").last().click();
  await expect(page.getByRole("group", { name: "Wika" }).getByRole("button").last()).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("group", { name: "Wika" }).getByRole("button").last()).toHaveAttribute("aria-pressed", "true");
});

test("mobile shell preserves navigation and exposes icon-only alerts without a top bar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1/documents");
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  await expect(page.locator('.bottom-nav [aria-current="location"]')).toHaveText("Boats");
  await expect(page.locator(".workspace > header")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Alerts 10", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("reference sidebar collapses, keeps routes accessible, and restores focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const sidebar = page.locator(".sidebar:visible");
  await expect(sidebar).toHaveCSS("width", "250px");
  await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
  const expand = page.getByRole("button", { name: "Expand sidebar", exact: true });
  await expect(expand).toBeFocused();
  await expect(sidebar).toHaveCSS("width", "52px");
  await expect(page.locator(".workspace:visible")).toHaveCSS("margin-left", "52px");
  await expand.hover();
  await expect(expand.locator(".sidebar-expand-icon")).toHaveCSS("opacity", "1");
  await expect(expand.locator(".sidebar-expand-icon")).toHaveCSS("width", "16px");
  await expect(expand.locator(".sidebar-expand-icon")).toHaveCSS("height", "16px");
  await expect(expand.locator(".sidebar-expand-icon")).toHaveAttribute("stroke-width", "1.75");
  await expect(expand.locator(".sidebar-expand-logo")).toHaveCSS("opacity", "0");
  await expect(sidebar.locator(".sidebar-footer-avatar")).toBeVisible();
  await expect(sidebar.locator(".sidebar-signout-form button")).toHaveAttribute("title", "Sign out");
  await sidebar.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page).toHaveURL(/\/reports$/);
  await expect(sidebar).toHaveCSS("width", "52px");
  await page.reload();
  await expect(sidebar).toHaveCSS("width", "52px");
  await expect(sidebar.getByRole("link", { name: "Reports", exact: true })).toHaveAttribute("aria-current", "page");
  await expand.click();
  const collapse = page.getByRole("button", { name: "Collapse sidebar", exact: true });
  await expect(collapse).toBeFocused();
  await expect(collapse.locator("svg")).toHaveCSS("width", "16px");
  await expect(collapse.locator("svg")).toHaveCSS("height", "16px");
  await expect(collapse.locator("svg")).toHaveAttribute("stroke-width", "1.75");
  await expect(sidebar).toHaveCSS("width", "250px");
  await expect(page.locator(".workspace:visible")).toHaveCSS("margin-left", "250px");
  await page.reload();
  await expect(page.getByRole("button", { name: "Collapse sidebar", exact: true })).toBeVisible();
});

test("sidebar footer opens the existing ERP workspace options", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sidebar-brand-wordmark")).toContainText("FLEET OPS");
  await expect(page.locator(".sidebar-brand-tag")).toHaveCount(0);
  const active = page.locator('.sidebar nav > div > a[aria-current="page"]');
  await expect(active).toHaveCSS("box-shadow", "none");
  await expect(active.locator(".sidebar-active-dot")).toHaveCount(0);
  await expect(active).toHaveCSS("color", "rgb(245, 158, 11)");
  await expect(active.locator("svg")).toHaveCSS("color", "rgb(245, 158, 11)");
  await expect(page.locator(".sidebar-signout-form button")).toHaveAttribute("aria-label", "Sign out");
  await page.getByRole("button", { name: "Workspace options", exact: true }).click();
  const options = page.locator(".workspace-popover:popover-open");
  await expect(options).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await page.getByRole("button", { name: "Workspace options", exact: true }).click();
  await options.getByRole("link", { name: "Preferences", exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/);
  await expect(options).toHaveCount(0);
});

test("fleet shortcuts preserve task labels and selected-vessel styling", async ({
  page,
}) => {
  await page.goto("/boats/1");
  const fleet = page.locator(".sidebar:visible .fleet-nav");
  await expect(fleet.getByRole("link")).toHaveCount(10);
  const selected = fleet.locator('a[href="/boats/1"]');
  await expect(selected).toHaveAttribute("aria-current", "page");
  await expect(selected.locator(".fleet-status-dot")).toHaveAttribute("data-status", "red");
  await expect(selected.locator(".sr-only")).toContainText("8 outstanding tasks");
  await expect(selected).toHaveCSS("box-shadow", "none");
  await expect(fleet.locator('a[href="/boats/2"] .sr-only')).toHaveText("All good");
  await expect(fleet.locator('a[href="/boats/2"] .fleet-status-dot')).toHaveAttribute("data-status", "green");
  await expect(fleet.getByRole("link", { name: "View all vessels (9)" })).toHaveAttribute("href", "/boats");
  await expect(selected.locator(".fleet-tooltip")).toBeHidden();
  await selected.hover();
  await expect(selected.locator(".fleet-tooltip")).toBeVisible();
  await page.mouse.move(800, 100);
  await selected.focus();
  await expect(selected.locator(".fleet-tooltip")).toBeVisible();
  for (const row of await fleet.getByRole("link").all()) {
    expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
