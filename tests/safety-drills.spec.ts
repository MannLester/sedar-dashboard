import { test, expect, database } from "./fixtures";
import { allTabs, savedLevels, type Levels } from "../src/lib/permissions";

test("maintenance hub and safety drills book group the 11 mandated drills", async ({ page }) => {
  await page.goto("/boats/1/parts");

  // The bare route is the 2-card launchpad: no console actions live on the hub.
  await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await expect(page.locator(".tech-header-actions")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ New Work Order" })).toHaveCount(0);
  await expect(page.getByText("400.0 hrs")).toBeVisible();
  await expect(page.getByText("1 Overdue", { exact: true })).toBeVisible();
  await expect(page.getByText("11 Drills", { exact: true })).toBeVisible();
  await expect(page.getByText(/\d+ overdue · \d+ due soon/)).toBeVisible();

  await page.getByRole("link", { name: "Open Safety Drills" }).click();
  await expect(page).toHaveURL(/\/boats\/1\/parts\/drills$/);
  await expect(page.getByRole("heading", { name: "Safety Drills", exact: true })).toBeVisible();

  // Four cadence columns, eleven drills, each with dates, a shared status badge
  // and the Log Drill action.
  for (const label of ["Monthly drills", "Every 3 Months drills", "Every 6 Months drills", "Annually drills"]) {
    await expect(page.getByRole("region", { name: label })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Log Drill" })).toHaveCount(11);

  const monthly = page.getByRole("region", { name: "Monthly drills" });
  await expect(monthly.getByText("Fire Drill")).toBeVisible();
  await expect(monthly.getByText("Abandon Ship")).toBeVisible();
  await expect(monthly.getByText("Last conducted")).toHaveCount(2);
  await expect(monthly.getByText("Next due")).toHaveCount(2);
  await expect(monthly.getByText("Overdue", { exact: true })).toHaveCount(1);
  await expect(monthly.getByText("Current", { exact: true })).toHaveCount(1);

  const quarterly = page.getByRole("region", { name: "Every 3 Months drills" });
  await expect(quarterly.getByText("Steering")).toBeVisible();
  await expect(quarterly.getByText("Due Soon", { exact: true })).toHaveCount(1);

  const semiannual = page.getByRole("region", { name: "Every 6 Months drills" });
  await expect(semiannual.getByText("Total Power Blackout")).toBeVisible();
  await expect(semiannual.getByRole("listitem")).toHaveCount(5);

  const annual = page.getByRole("region", { name: "Annually drills" });
  await expect(annual.getByText("Unauthorized Person")).toBeVisible();
  await expect(annual.getByText("Current", { exact: true })).toHaveCount(1);
});

test("logging an overdue safety drill recalculates next due and persists", async ({ page }) => {
  await page.goto("/boats/1/parts/drills");
  const monthly = page.getByRole("region", { name: "Monthly drills" });
  const abandonShip = monthly.getByRole("listitem").filter({ hasText: "Abandon Ship" });
  await expect(abandonShip.getByText("Overdue", { exact: true })).toHaveCount(1);
  const nextDueBefore = await abandonShip.locator("dd").last().textContent();

  await abandonShip.getByRole("button", { name: "Log Drill" }).click();
  const dialog = page.getByRole("dialog", { name: "Log Safety Drill" });
  await expect(dialog).toBeVisible();
  // The mandated frequency and last-conducted helper follow the preselected drill.
  await expect(dialog.getByLabel("Drill Type")).toHaveValue("abandon-ship");
  await expect(dialog.getByText(/Mandated frequency: Monthly · Last conducted/)).toBeVisible();
  // The next due date is derived from the conducted date (about one month out).
  await expect(dialog.getByLabel("Date & Time Conducted")).not.toHaveValue("");
  await expect(dialog.locator("strong")).toHaveText(/\d{2} [A-Z][a-z]{2} \d{4}/);

  await dialog.getByLabel("Conducting Officer").fill("Chief Mate Reyes");
  await dialog.getByLabel("Duration (min)").fill("45");
  await dialog.getByLabel("Crew participating").fill("14");
  await dialog.getByLabel("Observations & Remarks").fill("All stations mustered within 4 minutes.");
  await dialog.getByRole("button", { name: "Save & Record Drill" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Drill recorded — Abandon Ship" })).toBeVisible();

  // The logged drill is no longer overdue and its next due date moved.
  await expect(abandonShip.getByText("Current", { exact: true })).toHaveCount(1);
  const nextDueAfter = await abandonShip.locator("dd").last().textContent();
  expect(nextDueAfter).not.toBe(nextDueBefore);
  await expect(page.getByText(/· 0 overdue ·/)).toBeVisible();

  // The record survives a reload from the fleet store.
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Drill recorded" })).toHaveCount(0);
  const reloaded = page.getByRole("region", { name: "Monthly drills" });
  await expect(reloaded.getByText("Overdue", { exact: true })).toHaveCount(0);
  await expect(reloaded.getByText("Current", { exact: true })).toHaveCount(2);
});

test("view-only maintenance permission blocks the Log Drill action", async ({ page, testAccount }) => {
  const levels: Levels = allTabs("edit");
  levels.maintenance = "view"; levels.engine = "view";
  try {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ permissions: savedLevels(levels) }),
    });
    await page.goto("/boats/1/parts/drills");
    // Inspection of the record book stays available…
    await expect(page.getByRole("heading", { name: "Safety Drills", exact: true })).toBeVisible();
    const buttons = page.getByRole("button", { name: "Log Drill" });
    await expect(buttons).toHaveCount(11);
    // …but no drill can be recorded without Allow Edits.
    await expect(buttons.first()).toBeDisabled();
    await expect(buttons.first()).toHaveAttribute("title", "Maintenance edit permission required");
  } finally {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ permissions: savedLevels(allTabs("edit")) }),
    });
  }
});
