import { test, expect, database } from "./fixtures";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth-crypto";
import { allTabs, savedLevels } from "../src/lib/permissions";

test("ordinary users cannot open developer dashboard", async ({ page }) => {
  await page.goto("/dev");
  await expect(page).not.toHaveURL(/\/dev$/);
});

test("a tab and a feature can be switched for an active person", async ({ page, context, baseURL, testAccount, browser }) => {
  const [developer] = await database("?email=eq.devgods%40admin.com&select=id,email");
  const signIn = (account: { id: string; email: string }) => [{ name: SESSION_COOKIE, value: createSessionToken(account, process.env.SESSION_SECRET!), url: baseURL!, httpOnly: true }];
  await context.addCookies(signIn(developer));
  const memberContext = await browser.newContext();
  await memberContext.addCookies(signIn(testAccount));
  const member = await memberContext.newPage();
  const pick = (name: string, level: string) => page.getByRole("group", { name, exact: true }).getByRole("button", { name: level, exact: true }).click();
  const saved = () => expect(page.getByRole("main").getByRole("status")).toHaveText("Saved");
  try {
    await page.goto("/dev");
    await page.getByRole("button", { name: new RegExp(testAccount.email.replaceAll(".", "\\.")) }).click();
    await member.goto(baseURL + "/reports");
    await pick("Reports", "Off"); await saved();
    await expect(member).toHaveURL(baseURL + "/");
    await expect(member.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Reports" })).toHaveCount(0);
    await page.getByText("Inside Crew:").click();
    await pick("Crew papers", "Off"); await saved();
    await member.goto(baseURL + "/crew");
    await expect(member.getByLabel("Role")).toBeVisible();
    await expect(member.getByLabel("Status")).toHaveCount(0);
    await database("?id=eq." + testAccount.id, { method: "PATCH", body: JSON.stringify({ permissions: savedLevels({}) }) });
    await expect(member).toHaveURL(/\/access-pending$/, { timeout: 30000 });
  } finally {
    await database("?id=eq." + testAccount.id, { method: "PATCH", body: JSON.stringify({ permissions: savedLevels(allTabs("edit")) }) });
    await memberContext.close();
  }
});

test("permission endpoint is private and only returns the signed-in account", async ({
  page,
  browser,
  testAccount,
  baseURL,
}) => {
  const response = await page.request.get("/api/access");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const access = await response.json();
  expect(access.id).toBe(testAccount.id);
  expect(access.password_hash).toBeUndefined();
  const context = await browser.newContext();
  try {
    const anonymous = await context.request.get(baseURL + "/api/access");
    expect(await anonymous.json()).toBeNull();
  } finally {
    await context.close();
  }
});

test("developer assigns a vessel account and applies the captain settings", async ({ page, context, baseURL, testAccount }) => {
  const [developer] = await database("?email=eq.devgods%40admin.com&select=id,email");
  await context.addCookies([{
    name: SESSION_COOKIE, value: createSessionToken(developer, process.env.SESSION_SECRET!),
    url: baseURL!, httpOnly: true,
  }]);
  try {
  await page.goto("/dev");
  await page.getByRole("button", { name: new RegExp(testAccount.email) }).click();
  await page.getByLabel("Who is this account for?").last().selectOption("sedar-1");
  await expect(page.getByRole("button", { name: "Use the usual captain settings" })).toBeVisible();
  await page.getByRole("button", { name: "Use the usual captain settings" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("The usual captain settings are saved.");
  const maintenance = page.getByRole("group", { name: "Maintenance", exact: true }).getByRole("button", { name: "Edit" });
  await expect(maintenance).toBeEnabled();
  await expect(maintenance).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: new RegExp(testAccount.email) }).click();
  await expect(maintenance).toHaveAttribute("aria-pressed", "true");
  const [account] = await database(`?id=eq.${testAccount.id}&select=assigned_vessel,permissions`);
  expect(account.assigned_vessel).toBe("sedar-1");
  expect(account.permissions.levels.crew).toBe("view");
  } finally {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ assigned_vessel: null, permissions: savedLevels(allTabs("edit")) }),
    });
  }
});
