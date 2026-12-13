import { test, expect } from "./fixtures";

test("new requisition screen builds an SR, saves it, and returns with confirmation", async ({ page }) => {
  await page.goto("/boats/1/requisitions");
  await page.getByRole("button", { name: "Ship Requisitions (SR)" }).click();
  await page.getByRole("link", { name: "+ New Material Requisition" }).click();
  await expect(page).toHaveURL(/\/boats\/1\/requisitions\/new\?type=SR/);
  const screen = page.getByRole("region", { name: "New requisition request" });
  await screen.getByRole("textbox", { name: "Requisition Title" }).fill("Lube oil top-up");
  await screen.getByRole("textbox", { name: "Requesting Officer / Rank" }).fill("Chief Engineer");
  await screen.getByLabel("Required By Date").fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  await screen.getByRole("button", { name: "Quick-Fill Low Stock Items" }).click();
  await expect(screen.getByText("Low Stock").first()).toBeVisible();
  await screen.getByRole("button", { name: "Submit Requisition" }).click();
  await expect(page).toHaveURL(/\/boats\/1\/requisitions\?created=submitted/);
  await expect(page.getByRole("status").filter({ hasText: "submitted for approval" })).toBeVisible();
});

test("SJR scope builder and draft action are available on the full page", async ({ page }) => {
  await page.goto("/boats/1/requisitions/new?type=SJR");
  const screen = page.getByRole("region", { name: "New requisition request" });
  await expect(screen.getByRole("heading", { name: "Scope of Work" })).toBeVisible();
  await screen.getByRole("button", { name: "+ Add Scope Item" }).click();
  await expect(screen.getByText("Work Task 2")).toBeVisible();
  await screen.getByRole("textbox", { name: "Requisition Title" }).fill("Port thruster survey");
  await screen.getByRole("button", { name: "Save as Draft" }).click();
  await expect(page).toHaveURL(/created=draft/);
});

test("cost fields normalize leading zeros and update the live preview for both types", async ({ page }) => {
  await page.goto("/boats/1/requisitions/new?type=SR");
  const screen = page.getByRole("region", { name: "New requisition request" });
  const unitCost = screen.getByRole("textbox", { name: "Est. Unit Cost (₱) for item 1" });
  await unitCost.fill("0100");
  await expect(unitCost).toHaveValue("100");
  await unitCost.blur();
  await expect(unitCost).toHaveValue("₱100.00");
  await expect(screen.getByText("₱100.00").first()).toBeVisible();
  await unitCost.fill("1250.50");
  await unitCost.blur();
  await expect(unitCost).toHaveValue("₱1,250.50");
  await screen.getByRole("textbox", { name: "Requesting Officer / Rank" }).fill("Chief Engineer");
  await expect(screen.locator("dd").filter({ hasText: "Chief Engineer" })).toBeVisible();
  await screen.getByRole("button", { name: /Ship Job Requisition \(SJR\)/ }).click();
  await expect(screen.getByText(/SJR-\d{4}-/).first()).toBeVisible();
  const scopeCost = screen.getByRole("textbox", { name: "Est. Cost (₱) for task 1" });
  await scopeCost.fill("0.5");
  await scopeCost.blur();
  await expect(scopeCost).toHaveValue("₱0.50");
  await expect(screen.getByText("₱0.50").first()).toBeVisible();
});
