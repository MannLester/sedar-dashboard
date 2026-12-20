import { test, expect } from "./fixtures";

test("maintenance route opens the launchpad and its PMS Console sub-route", async ({ page }) => {
  await page.goto("/boats/1/parts");

  // The bare route is the 2-card launchpad: PMS Console and Safety Drills.
  // The console itself (and its Daily Engine Log / New Work Order actions)
  // lives one level down, so none of them render on the hub.
  await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Safety Drills", exact: true })).toBeVisible();
  await expect(page.getByText("400.0 hrs")).toBeVisible();
  await expect(page.getByText("11 Drills", { exact: true })).toBeVisible();
  await expect(page.getByText("1 Overdue", { exact: true })).toBeVisible();
  await expect(page.locator(".tech-header-actions")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ New Work Order" })).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "Machinery selector" })).toHaveCount(0);

  // No duplicated lower Maintenance (PMS) section either — no work-order table,
  // no equipment meter strip, no KPI summary row.
  await expect(page.getByRole("region", { name: "Planned maintenance system" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Equipment Running Hours" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "PMS views" })).toHaveCount(0);
  await expect(page.getByText("Total PMS Tasks")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Maintenance (PMS)" })).toHaveCount(0);
  await expect(page.locator("[data-maintenance-workspace]")).toHaveCount(0);

  // Shared shell stays intact: navy sidebar, no vessel tab bar, no hero banner.
  await expect(page.getByRole("complementary", { name: "Fleet operations sidebar" })).toBeVisible();
  await expect(page.locator("[data-vessel-navigation]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /M\/TUG Sedar 1/ })).toHaveCount(0);

  // The hub CTA opens the PMS Console sub-route with both page actions.
  await page.getByRole("link", { name: "Open PMS Console" }).click();
  await expect(page).toHaveURL(/\/boats\/1\/parts\/pms$/);
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
  const header = page.locator(".tech-header-actions");
  const logLink = header.getByRole("link", { name: "Daily Engine Log" });
  await expect(logLink).toHaveCount(1);
  await expect(logLink).toHaveAttribute("href", "/chief-engineer/monitoring?vessel=sedar-1");
  await expect(header.getByRole("button", { name: "+ New Work Order" })).toBeVisible();

  // The link still routes to the existing Daily Engine Monitoring page.
  await logLink.click();
  await expect(page).toHaveURL(/\/chief-engineer\/monitoring\?vessel=sedar-1$/);
  await expect(page.getByRole("heading", { name: "Daily Engine Monitoring" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /GEN 3/ })).toBeVisible();
});
