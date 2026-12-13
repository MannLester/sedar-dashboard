import { test, expect } from "./fixtures";

test("vessel PMS persists meters, recalculates due status, and signs off recurring work", async ({ page }) => {
  await page.goto("/boats/1/parts");
  const pms = page.getByRole("region", { name: "Planned maintenance system" });
  await expect(pms.getByText("Port Main Engine Lube Oil & Filter Change")).toBeVisible();
  await expect(pms.getByRole("button", { name: "+ New Work Order" })).toBeVisible();
  await expect(pms.getByRole("group", { name: "PMS views" }).locator("..")).toHaveClass(/toolbar/);
  await expect(pms.getByRole("region", { name: "Equipment Running Hours" }).locator("strong")).toHaveCount(4);
  await pms.getByRole("button", { name: "Log Engine Hours" }).click();
  const meterDialog = page.getByRole("dialog", { name: "Log Engine Hours" });
  await meterDialog.getByRole("spinbutton", { name: "Main Engine (Port)" }).fill("14512");
  await meterDialog.getByRole("button", { name: "Save" }).click();
  await expect(pms.getByText("Overdue by 12 hrs")).toBeVisible();
  await page.reload();
  await expect(pms.getByText("14,512 hrs")).toBeVisible();
  const task = pms.getByRole("row", { name: /Port Main Engine Lube Oil & Filter Change/ });
  await task.getByRole("button", { name: "Complete PM" }).click();
  const signOff = page.getByRole("dialog", { name: "Complete & Sign Off PM" });
  await signOff.getByRole("textbox", { name: "Completed By" }).fill("Chief Engineer");
  await signOff.getByRole("textbox", { name: "Maintenance Notes" }).fill("Oil and filters replaced; no leaks found.");
  await signOff.getByRole("button", { name: "Complete & Sign Off" }).click();
  await expect(task).toContainText("15,012 hrs");
  await pms.getByRole("button", { name: "Completed History" }).click();
  await expect(pms.getByRole("row", { name: /Port Main Engine Lube Oil & Filter Change/ })).toContainText("Chief Engineer");
  await page.reload();
  await pms.getByRole("button", { name: "Completed History" }).click();
  await expect(pms.getByRole("row", { name: /Port Main Engine Lube Oil & Filter Change/ })).toContainText("Oil and filters replaced");
});
