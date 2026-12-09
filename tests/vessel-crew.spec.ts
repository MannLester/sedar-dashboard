import { test, expect } from "@playwright/test";

test("crew roster offers counted checks, search, roles, and name sorting", async ({ page }) => {
  await page.goto("/boats/1/crew");
  const workspace = page.locator("[data-crew-workspace]:visible");
  const checks = workspace.getByRole("group", { name: "Crew record checks" });
  await expect(checks.getByRole("button")).toHaveText(["All 9", "Needs review 1", "No expiry flags 8", "Not recorded 0"]);
  await expect(workspace).not.toContainText("cleared");
  await expect(workspace).not.toContainText("7 needed");
  const rows = workspace.locator(".record-row");
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toContainText("Jose Dela Cruz");
  await checks.getByRole("button", { name: "Needs review 1", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await checks.getByRole("button", { name: "All 9", exact: true }).click();
  await workspace.getByRole("combobox", { name: "Filter by role" }).selectOption("Able seaman");
  await expect(rows).toHaveCount(2);
  await workspace.getByRole("searchbox", { name: "Search crew", exact: true }).fill("EDWIN");
  await expect(rows).toHaveCount(1);
  await workspace.getByRole("searchbox", { name: "Search crew", exact: true }).fill("unmatched");
  await expect(workspace.getByRole("heading", { name: "No crew found" })).toBeVisible();
  await workspace.getByRole("button", { name: "Clear filters" }).last().click();
  await workspace.getByRole("combobox", { name: "Sort crew" }).selectOption("name");
  await expect(rows.first()).toContainText("Arnel Villanueva");
});

test("crew profile preserves upload, downloads, history, and deep links", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/boats/1/crew?record=1-c4");
  const detail = page.getByRole("region", { name: "Jose Dela Cruz", exact: true });
  await expect(detail).toContainText("Oiler · Sedar 1");
  await expect(detail).toContainText("Credential type is not specified");
  await expect(detail).toContainText("5 days overdue");
  await detail.getByRole("button", { name: "Upload new copy", exact: true }).click();
  const upload = page.getByRole("dialog", { name: "Upload new copy", exact: true });
  await upload.locator('input[type="file"]').setInputFiles("public/images/certificate.png");
  await upload.locator('input[name="number"]').fill("CREW-2026");
  await upload.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Back to Crew", exact: true }).click();
  await expect(detail).toContainText("CREW-2026");
  await expect(detail).toContainText("No expiry flags");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    detail.getByRole("button", { name: "Download copy 1", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  await page.reload();
  await expect(detail).toContainText("CREW-2026");
  await detail.getByRole("button", { name: "Close details", exact: true }).click();
  expect(new URL(page.url()).searchParams.has("record")).toBe(false);
});

test("new crew do not acquire an invented credential expiry", async ({ page }) => {
  await page.goto("/boats/1/crew");
  await page.getByRole("button", { name: "Add a crew member", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a crew member", exact: true });
  await dialog.locator('input[name="name"]').fill("New Crew Member");
  await dialog.locator('input[name="role"]').fill("Oiler");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  const checks = page.getByRole("group", { name: "Crew record checks" });
  await checks.getByRole("button", { name: "Not recorded 1", exact: true }).click();
  await expect(page.locator(".record-row:visible")).toContainText("New Crew Member");
});

test("mobile crew profile traps focus and restores the move action after cancel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1/crew");
  await page.getByRole("button", { name: /Jose Dela Cruz/ }).click();
  const profile = page.getByRole("dialog", { name: "Jose Dela Cruz", exact: true });
  const close = profile.getByRole("button", { name: "Close details", exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(profile.getByRole("button", { name: "Print history" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await profile.getByRole("button", { name: "Move to another boat", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Move to another boat", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile.getByRole("button", { name: "Move to another boat", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(profile).toBeHidden();
  await expect(page.getByRole("button", { name: /Jose Dela Cruz/ })).toBeFocused();
  for (const width of [320, 390, 768, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
