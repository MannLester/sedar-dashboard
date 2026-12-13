import { test, expect } from "./fixtures";

test("maintenance route renders only the PMS Console with a working Daily Engine Log", async ({ page }) => {
  await page.goto("/boats/1/parts");

  // The console is the only view: no duplicated lower Maintenance (PMS) section —
  // header block, Equipment Running Hours strip, KPI row and the schedule /
  // defect / history tables are all gone.
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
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

  // Both page actions live in the console's top-right header.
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
