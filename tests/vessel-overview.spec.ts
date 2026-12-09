import { test, expect } from "@playwright/test";

test("vessel overview shows organized particulars and record-based metrics", async ({ page }) => {
  await page.goto("/boats/1");
  const overview = page.locator("[data-vessel-overview]");
  await expect(overview.getByRole("heading", { name: "M/TUG Sedar 1", exact: true })).toBeVisible();
  await expect(overview.locator("[data-operation]")).toHaveText("Available");
  await expect(overview.locator("dl:visible").first().locator("dt")).toHaveCount(8);
  await expect(overview).toContainText("PH-000451");
  await expect(overview).toContainText("2 × 1,600 HP");
  await expect(overview.locator('[data-vessel-metric="fuel"] strong')).toHaveText("8,200");
  await expect(overview.locator('[data-vessel-metric="hours"] strong')).toHaveText("12,480");
  await expect(overview.locator('[data-vessel-metric="crew"] strong')).toHaveText("9");
  await expect(overview.locator('[data-vessel-metric="crew"]')).toContainText("Crew assigned");
  await expect(overview.locator("progress")).toHaveCount(0);
  await expect(page.locator("[data-vessel-navigation] a")).toHaveCount(5);
  await expect(page.locator(".overview-columns .urgent")).toBeVisible();
});

test("overview operational status matches fleet cards", async ({ page }) => {
  for (const [boat, operation] of [[2, "On a job"], [6, "In dry dock"]] as const) {
    await page.goto(`/boats/${boat}`);
    await expect(page.locator("[data-vessel-overview]:visible [data-operation]")).toHaveText(operation);
    await expect(page.locator('[data-vessel-overview]:visible [data-vessel-metric="fuel"] strong')).toHaveText("9,000");
  }
});

test("mobile prioritizes metrics and supports expandable particulars", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/boats/1");
  const overview = page.locator("[data-vessel-overview]");
  const details = overview.locator("details");
  await expect(details.locator("dl")).toBeHidden();
  const crew = await overview.locator('[data-vessel-metric="crew"]').boundingBox();
  const summary = await details.locator("summary").boundingBox();
  expect(summary!.y).toBeGreaterThan(crew!.y + crew!.height);
  await details.locator("summary").focus();
  await page.keyboard.press("Space");
  await expect(details.locator("dl")).toBeVisible();
  await expect(details.locator("dt")).toHaveCount(8);
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("missing readings are not shown as zero and crew follows current assignments", async ({ page }) => {
  await page.goto("/boats/1");
  await expect(page.locator('[data-vessel-metric="fuel"] strong')).toHaveText("8,200");
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("sedar-records") || "[]");
    const changed = records
      .filter((r: { boat: number; name: string }) =>
        r.boat !== 1 || !["Diesel fuel", "Port main engine"].includes(r.name))
      .map((r: { id: string; boat: number }) => r.id === "1-c0" ? { ...r, boat: 2 } : r);
    localStorage.setItem("sedar-records", JSON.stringify(changed));
  });
  await page.reload();
  await expect(page.locator('[data-vessel-metric="fuel"] strong')).toHaveText("—");
  await expect(page.locator('[data-vessel-metric="hours"] strong')).toHaveText("—");
  await expect(page.locator('[data-vessel-metric="crew"] strong')).toHaveText("8");
});
