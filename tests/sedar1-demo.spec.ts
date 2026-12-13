import { test, expect, database } from "./fixtures";
import { defaultPermissions } from "../src/lib/permissions";

test("registered Sedar 1 account signs in and is restricted to its vessel", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByText("Local Sedar 1 test accounts")).toHaveCount(0);
  await page.getByLabel("Email address").fill("sedar1@sedar.com");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/boats\/sedar-1$/);
  await page.getByRole("button", { name: /Maintenance \(PMS\)/ }).click();
  await expect(page.getByRole("button", { name: "Log Engine Hours" })).toBeEnabled();
  await page.goto("/boats/2");
  await expect(page).toHaveURL(/\/boats\/sedar-1$/);
  await page.getByRole("button", { name: "S1 account menu" }).click();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("vessel crew preset can be applied and shore audit cannot log PMS", async ({ page, testAccount }) => {
  const permissions = defaultPermissions(true);
  permissions["vessel-maintenance"] = { allowAccess: true, allowEdits: false };
  await database(`?id=eq.${testAccount.id}`, { method: "PATCH", body: JSON.stringify({ permissions }) });
  await page.goto("/boats/sedar-1");
  await page.getByRole("button", { name: /Maintenance \(PMS\)/ }).click();
  await expect(page.getByRole("button", { name: "Log Engine Hours" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Complete PM · Sign Off" })).toBeDisabled();
});
