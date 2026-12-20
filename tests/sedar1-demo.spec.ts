import { test, expect, database } from "./fixtures";
import { defaultPermissions, tugboatCrewPreset } from "../src/lib/permissions";

test("registered Sedar 1 account sees the shared sidebar and full vessel modules", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByText("Local Sedar 1 test accounts")).toHaveCount(0);
  await page.getByLabel("Email address").fill("sedar1@sedar.com");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1$/);
  await expect(page.locator(".sidebar-reference")).toBeVisible();
  await expect(page.getByText("VESSEL · S1")).toHaveCount(0);
  await expect(page.getByText("OPERATIONAL READINESS")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Fleet operations sidebar" }).getByText("sedar1@sedar.com")).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation.getByRole("link")).toHaveCount(6);
  await expect(navigation.getByRole("link", { name: "Fleet" })).toHaveCount(0);
  await navigation.getByRole("link", { name: "Maintenance" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1\/maintenance$/);
  // The hub routes to the PMS Console, which owns the Daily Engine Log entry.
  await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Open PMS Console" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1\/maintenance\/pms$/);
  await expect(page.getByRole("link", { name: "Daily Engine Log" })).toBeVisible();
  await page.getByRole("link", { name: "Daily Engine Log" }).click();
  await expect(page).toHaveURL(/\/chief-engineer\/monitoring\?vessel=sedar-1$/);
  await expect(page.getByRole("heading", { name: "Daily Engine Monitoring" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /GEN 3/ })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Vessel" })).toHaveCount(0);
  await page.goto("/boats/sedar-1/maintenance/pms");
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Start Checklist/ })).toBeEnabled();
  await navigation.getByRole("link", { name: "Requisitions" }).click();
  await expect(page.getByText("Total Requisitions")).toBeVisible();
  await expect(page.getByText("Pending Approval", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "+ New Job Requisition" })).toBeVisible();
  await page.getByRole("link", { name: "+ New Job Requisition" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1\/requisitions\/new\?type=SJR$/);
  await expect(page.getByRole("heading", { name: "Scope of Work" })).toBeVisible();
  await expect(page.getByText("Cost: Priced by Purchasing / Quotation")).toBeVisible();
  await page.goto("/boats/2");
  await expect(page).toHaveURL(/\/boats\/sedar-1$/);
  await page.getByRole("complementary", { name: "Fleet operations sidebar" }).getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("vessel crew preset can be applied and shore audit cannot log PMS", async ({ page, testAccount }) => {
  const permissions = defaultPermissions(true);
  permissions["vessel-maintenance"] = { allowAccess: true, allowEdits: false };
  // Shore accounts resolve Maintenance edits through the unmapped `maintenance` key,
  // and the Daily Engine Monitoring page is gated by `engineer-log`.
  permissions["maintenance"] = { allowAccess: true, allowEdits: false };
  permissions["engineer-log"] = { allowAccess: false, allowEdits: false };
  try {
    await database(`?id=eq.${testAccount.id}`, { method: "PATCH", body: JSON.stringify({ permissions }) });
    await page.goto("/boats/sedar-1");
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Maintenance" }).click();
    await expect(page).toHaveURL(/\/maintenance$/);
    await page.goto("/boats/sedar-1/maintenance");
    // The hub carries no console actions of its own…
    await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
    await expect(page.locator(".tech-header-actions")).toHaveCount(0);
    // …and the view-only console cannot log either.
    await page.getByRole("link", { name: "Open PMS Console" }).click();
    await expect(page).toHaveURL(/\/boats\/sedar-1\/maintenance\/pms$/);
    await expect(page.locator(".tech-header-actions")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "+ New Work Order" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Start Checklist/ }).first()).toBeDisabled();
    await page.goto("/chief-engineer/monitoring?vessel=sedar-1");
    // Without engineer-log access the monitoring route bounces to the fleet landing.
    await expect(page).toHaveURL(/\/boats$/);
  } finally {
    await database(`?id=eq.${testAccount.id}`, { method: "PATCH", body: JSON.stringify({ permissions: defaultPermissions(true) }) });
  }
});

test("assigned vessel account sees only authorized full modules", async ({ page, testAccount }) => {
  const permissions = tugboatCrewPreset();
  permissions["vessel-documents"] = { allowAccess: false, allowEdits: false };
  try {
    await database(`?id=eq.${testAccount.id}`, { method: "PATCH", body: JSON.stringify({ assigned_vessel: "sedar-1", permissions }) });
    await page.goto("/boats/sedar-1");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: "Documents" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Fleet" })).toHaveCount(0);
    await nav.getByRole("link", { name: "Crew" }).click();
    await expect(page.getByRole("button", { name: "+ Assign Crew" })).toBeDisabled();
    await nav.getByRole("link", { name: "Inventory" }).click();
    await expect(page.getByRole("button", { name: "+ Add Item" })).toBeEnabled();
    await page.goto("/boats/2");
    await expect(page).toHaveURL(/\/boats\/sedar-1$/);
  } finally {
    await database(`?id=eq.${testAccount.id}`, { method: "PATCH", body: JSON.stringify({ assigned_vessel: null, permissions: defaultPermissions(true) }) });
  }
});
