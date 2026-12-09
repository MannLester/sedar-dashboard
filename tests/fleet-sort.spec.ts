import { test, expect } from "@playwright/test";
import { compareFleetVessels } from "../src/lib/fleet-sort";
import type { RecordItem } from "../src/lib/mock";

const issue = (id: string, days: number): RecordItem => ({
  id, boat: 1, section: "documents", name: id, detail: "", days, history: [],
});

test("urgency orders expired, most overdue, outstanding count, and natural names", () => {
  const vessels = [
    { name: "Sedar 10", issues: [] },
    { name: "Sedar 2", issues: [] },
    { name: "Sedar 7", issues: [issue("due", 10)] },
    { name: "Sedar 3", issues: [issue("due1", 20), issue("due2", 25)] },
    { name: "Sedar 4", issues: [issue("recent", -1), issue("also-due", 10)] },
    { name: "Sedar 1", issues: [issue("oldest", -10)] },
  ];
  expect([...vessels].sort((a, b) => compareFleetVessels(a, b, "urgent")).map((v) => v.name))
    .toEqual(["Sedar 1", "Sedar 4", "Sedar 3", "Sedar 7", "Sedar 2", "Sedar 10"]);
  expect([...vessels].sort((a, b) => compareFleetVessels(a, b, "name")).map((v) => v.name))
    .toEqual(["Sedar 1", "Sedar 2", "Sedar 3", "Sedar 4", "Sedar 7", "Sedar 10"]);
});

test("sorting integrates with metrics, search, and reset", async ({ page }) => {
  await page.goto("/boats");
  const sort = page.getByRole("combobox", { name: "Sort vessels", exact: true });
  const names = page.locator(".boat-grid:visible .boat-row h2");
  await expect(sort).toHaveValue("name");
  await sort.selectOption("urgent");
  await expect(names).toHaveText([
    "M/TUG Sedar 1", "M/TUG Sedar 3", "M/TUG Sedar 7",
    "M/TUG Sedar 2", "M/TUG Sedar 4", "M/TUG Sedar 5",
    "M/TUG Sedar 6", "M/TUG Sedar 8", "M/TUG Sedar 9",
  ]);
  await page.locator('[data-metric="available"]').click();
  await expect(names).toHaveText(["M/TUG Sedar 1", "M/TUG Sedar 3", "M/TUG Sedar 7", "M/TUG Sedar 5", "M/TUG Sedar 9"]);
  await page.getByRole("searchbox", { name: "Search vessels" }).fill("Sedar 7");
  await expect(names).toHaveText(["M/TUG Sedar 7"]);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(sort).toHaveValue("urgent");
  await expect(names).toHaveCount(9);
  await sort.selectOption("name");
  await expect(names.nth(1)).toHaveText("M/TUG Sedar 2");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sort).toBeVisible();
  await sort.selectOption("urgent");
  await expect(names.nth(1)).toHaveText("M/TUG Sedar 3");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
