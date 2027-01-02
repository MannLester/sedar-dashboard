import { test, expect, database } from "./fixtures";
import { allTabs, savedLevels, type Levels } from "../src/lib/permissions";

/** The maintenance launchpad routes every legacy alias; the console sits behind its CTA. */
async function expectMaintenanceHub(page: import("@playwright/test").Page) {
  await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Safety Drills", exact: true })).toBeVisible();
  await expect(page.getByText("400.0 hrs")).toBeVisible();
  await expect(page.getByText("11 Drills")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open PMS Console" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Safety Drills" })).toBeVisible();
  // The console itself is not on the hub: no machinery tabs, no odometer strip.
  await expect(page.getByRole("tablist", { name: "Machinery selector" })).toHaveCount(0);
  await expect(page.getByText("PMS Odometer (Elapsed)")).toHaveCount(0);
}

async function expectPmsConsole(page: import("@playwright/test").Page) {
  await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
  // Equipment tabs, odometer readout and the due routine are all inspectable.
  await expect(page.getByRole("tablist", { name: "Machinery selector" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /M\/E PORT/ })).toBeVisible();
  await expect(page.getByText("PMS Odometer (Elapsed)")).toBeVisible();
  await expect(page.getByText(/action required/i).first()).toBeVisible();
  await expect(page.getByText(/250\s*hrs/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Start Checklist/ })).toHaveCount(1);
  // The duplicated lower Maintenance (PMS) section is gone: no work-order table,
  // no equipment meter strip, no KPI summary row.
  await expect(page.getByRole("region", { name: "Planned maintenance system" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Equipment Running Hours" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "PMS views" })).toHaveCount(0);
  await expect(page.getByText("Total PMS Tasks")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Maintenance (PMS)" })).toHaveCount(0);
  await expect(page.locator("[data-maintenance-workspace]")).toHaveCount(0);
  // Shared shell stays; the old vessel tab bar does not come back.
  await expect(page.getByRole("complementary", { name: "Fleet operations sidebar" })).toBeVisible();
  await expect(page.locator("[data-vessel-navigation]")).toHaveCount(0);
}

test("every sedar 1 maintenance route opens the launchpad and its PMS Console", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email address").fill("sedar1@sedar.com");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1$/);

  // Canonical route, the parts alias, the legacy boat-1 path and the ?boat=1 workspace
  // URL all resolve to the same Maintenance launchpad for the assigned crew.
  for (const route of [
    "/boats/sedar-1/maintenance",
    "/boats/sedar-1/parts",
    "/boats/1/parts",
    "/maintenance?boat=1",
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/boats\/sedar-1\/maintenance$/);
    await expectMaintenanceHub(page);
  }

  // The console opens from the hub CTA on its own sub-route.
  await page.getByRole("link", { name: "Open PMS Console" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1\/maintenance\/pms$/);
  await expectPmsConsole(page);

  // Edit permission is on for this account: the due routine can be started.
  await expect(page.getByRole("button", { name: /Start Checklist/ })).toBeEnabled();
  // The console top-right header owns both page actions.
  const header = page.locator(".tech-header-actions");
  const logLink = header.getByRole("link", { name: "Daily Engine Log" });
  await expect(logLink).toHaveCount(1);
  await expect(logLink).toHaveAttribute("href", "/chief-engineer/monitoring?vessel=sedar-1");
  const newOrder = header.getByRole("button", { name: "+ New Work Order" });
  await expect(newOrder).toBeEnabled();

  // The work-order dialog persists a record against the fleet store.
  await newOrder.click();
  const dialog = page.getByRole("dialog", { name: "New Work Order" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Task / Equipment").fill("Harbor Tug Fender Inspection");
  await dialog.getByLabel("Due Date (if calendar-based)").fill("2027-01-31");
  await dialog.getByRole("button", { name: "Create work order" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Work order saved" })).toBeVisible();
});

test("view-only maintenance permission blocks checklist start and sign-off", async ({ page, testAccount }) => {
  const levels: Levels = allTabs("edit");
  levels.maintenance = "view"; levels.engine = "view";
  try {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ permissions: savedLevels(levels) }),
    });
    // A non-vessel (shore) account opens boat 1 maintenance directly.
    await page.goto("/boats/1/parts");
    await expectMaintenanceHub(page);
    await page.getByRole("link", { name: "Open PMS Console" }).click();
    await expect(page).toHaveURL(/\/boats\/1\/parts\/pms$/);
    await expectPmsConsole(page);
    // Inspection of engine readiness stays available…
    await expect(page.getByRole("heading", { name: "PMS Console", exact: true })).toBeVisible();
    // …but no routine can be started from the interval cards.
    const start = page.getByRole("button", { name: /Start Checklist/ });
    await expect(start).toHaveCount(1);
    await expect(start).toBeDisabled();
    await expect(start).toHaveAttribute("title", "Maintenance edit permission required");
    // Header mutations are gated: no Daily Engine Log entry, no New Work Order action.
    await expect(page.locator(".tech-header-actions").getByRole("link", { name: "Daily Engine Log" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "+ New Work Order" })).toHaveCount(0);
  } finally {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ permissions: savedLevels(allTabs("edit")) }),
    });
  }
});
