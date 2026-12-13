import { test, expect, database } from "./fixtures";

test("SR approval and onboard receipt update fleet stock exactly once", async ({ page }) => {
  await page.goto("/boats/1/requisitions");
  const requisitions = page.getByRole("region", { name: "Vessel requisitions" });
  await requisitions.getByRole("button", { name: "Ship Requisitions (SR)" }).click();
  await requisitions.getByRole("button", { name: "+ New Material Requisition" }).click();
  const form = page.getByRole("dialog", { name: "New Material Requisition" });
  await form.getByRole("textbox", { name: "Requisition Title" }).fill("Engine filters replenishment");
  await form.getByLabel("Required Date").fill(new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10));
  await form.getByRole("textbox", { name: "SKU 1" }).fill("1-s0");
  await form.getByRole("textbox", { name: "Item Name" }).fill("Lube oil SAE 40");
  await form.getByRole("spinbutton", { name: "Qty" }).fill("4");
  await form.getByRole("spinbutton", { name: "Unit Cost" }).fill("250");
  await form.getByRole("button", { name: "Submit for Approval" }).click();
  await expect(requisitions.getByRole("row", { name: /Engine filters replenishment/ })).toBeVisible();
  await requisitions.getByRole("row", { name: /Engine filters replenishment/ }).getByRole("button", { name: "View Details" }).click();
  const detail = page.getByRole("dialog", { name: "Engine filters replenishment" });
  await detail.getByRole("button", { name: "Approve Requisition" }).click();
  await expect(detail).toContainText("Approved");
  await detail.getByRole("button", { name: "Confirm Received Onboard" }).click();
  await expect(requisitions.getByRole("status")).toContainText("inventory quantities have been updated");
  const rows = await database("?dataset=eq.test&id=eq.1-s0&select=data");
  expect(rows[0].data.quantity).toBe(124);
  expect(rows[0].data.history[0]).toContain("Received from SR-");
  await expect(detail.getByRole("button", { name: "Confirm Received Onboard" })).toHaveCount(0);
});
