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

test("Chief Engineer request has no pricing fields for either type", async ({ page }) => {
  await page.goto("/boats/1/requisitions/new?type=SR");
  const screen = page.getByRole("region", { name: "New requisition request" });
  await expect(screen.getByLabel("Category")).toBeVisible();
  await expect(screen.getByText("Cost: Priced by Purchasing / Quotation")).toBeVisible();
  await expect(screen.getByText(/₱/)).toHaveCount(0);
  await expect(screen.getByLabel("Est. Unit Cost")).toHaveCount(0);
  await screen.getByRole("button", { name: /Ship Job Requisition \(SJR\)/ }).click();
  await expect(screen.getByText(/SJR-\d{4}-/).first()).toBeVisible();
  await expect(screen.getByLabel("Est. Cost")).toHaveCount(0);
  await expect(screen.getByText(/₱/)).toHaveCount(0);
});

test("receipt follows header details and changing rows without saving", async ({ page }) => {
  await page.goto("/boats/1/requisitions/new?type=SR");
  const screen = page.getByRole("region", { name: "New requisition request" });
  const receipt = screen.locator("aside");
  await screen.getByRole("textbox", { name: "Requisition Title" }).fill("Engine stores");
  await screen.getByRole("textbox", { name: "Requesting Officer / Rank" }).fill("Chief Engineer");
  await screen.getByLabel("Port / Location").fill("Manila");
  await screen.getByLabel("Priority").selectOption("Drydock");
  await expect(receipt).toContainText("Engine stores");
  await expect(receipt).toContainText("Chief Engineer");
  await expect(receipt).toContainText("Manila");
  await expect(receipt).toContainText("Drydock");
  await screen.getByLabel("Item Name").fill("Filter");
  await screen.getByLabel("Requested Qty").fill("3");
  await expect(receipt).toContainText("3 pcs");
  await screen.getByLabel("Operational Justification / Defect Notes").fill("Running low on filters");
  await expect(receipt).toContainText("Running low on filters");
  await screen.getByRole("button", { name: "+ Add Item Row" }).click();
  await expect(receipt).toContainText("Untitled Item #2");
  await expect(receipt).toContainText("2 items");
  await screen.getByRole("button", { name: "Remove" }).last().click();
  await expect(receipt).toContainText("1 item");
  await screen.getByRole("button", { name: /Ship Job Requisition \(SJR\)/ }).click();
  await expect(receipt).toContainText("SJR · SHIP JOB");
  await expect(receipt).toContainText("Untitled Task #1");
  await expect(receipt).toContainText("Engine stores");
  await screen.getByLabel("Est. Duration / Hours").fill("2.5");
  await expect(receipt).toContainText("2.5 hrs · Main Engines");
});
