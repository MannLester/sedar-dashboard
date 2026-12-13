import { test, expect, database } from "./fixtures";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth-crypto";
import { defaultPermissions } from "../src/lib/permissions";

test("ordinary users cannot open developer dashboard", async ({ page }) => {
  await page.goto("/dev");
  await expect(page).toHaveURL(/\/boats$/);
});

test("saved permissions persist and restrict an active user", async ({
  page,
  context,
  baseURL,
  testAccount,
  browser,
}) => {
  test.setTimeout(45000);
  const [developer] = await database(
    "?email=eq.devgods%40admin.com&select=id,email",
  );
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: createSessionToken(developer, process.env.SESSION_SECRET!),
      url: baseURL!,
      httpOnly: true,
    },
  ]);
  const memberContext = await browser.newContext();
  await memberContext.addCookies([
    {
      name: SESSION_COOKIE,
      value: createSessionToken(testAccount, process.env.SESSION_SECRET!),
      url: baseURL!,
      httpOnly: true,
    },
  ]);
  const member = await memberContext.newPage();
  try {
    await page.goto("/dev");
    await expect(
      page.getByRole("heading", { name: "User permissions", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: new RegExp(testAccount.email.replaceAll(".", "\\.")),
      })
      .click();
    const access = page.getByRole("switch", {
      name: /^Sidebar destinations: Reports .* Allow Access$/,
    });
    await access.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Permissions saved",
    );
    await page.reload();
    await page
      .getByRole("button", {
        name: new RegExp(testAccount.email.replaceAll(".", "\\.")),
      })
      .click();
    await expect(access).toHaveAttribute("aria-checked", "false");
    await member.goto(baseURL + "/reports");
    await expect(member).toHaveURL(baseURL + "/boats");
    await expect(
      member
        .getByRole("navigation", { name: "Main navigation", exact: true })
        .getByRole("link", { name: "Reports", exact: true }),
    ).toHaveCount(0);
    const edit = page.getByRole("switch", {
      name: /^Sidebar destinations: All documents .* Allow Edits$/,
    });
    await member.goto(baseURL + "/documents?boat=1");
    await expect(
      member.getByRole("button", { name: "Add a document", exact: true }),
    ).toBeEnabled();
    await member
      .getByRole("button", { name: "Add a document", exact: true })
      .click();
    await expect(
      member.getByRole("dialog", { name: "Add a document", exact: true }),
    ).toBeVisible();
    await edit.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Permissions saved",
    );
    await expect(
      member.getByRole("button", { name: "Add a document", exact: true }),
    ).toBeDisabled();
    await expect(
      member.getByRole("dialog", { name: "Add a document", exact: true }),
    ).toHaveCount(0);
    await edit.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Permissions saved",
    );
    await expect(
      member.getByRole("button", { name: "Add a document", exact: true }),
    ).toBeEnabled();
    await member.getByRole("searchbox").first().fill("Fire");
    const documents = page.getByRole("switch", {
      name: /^Sidebar destinations: All documents .* Allow Access$/,
    });
    await documents.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Permissions saved",
    );
    await expect(edit).toBeDisabled();
    await expect(member).toHaveURL(baseURL + "/boats");
    await member.goto(baseURL + "/documents?boat=1");
    await expect(member).toHaveURL(baseURL + "/boats");
    const none = defaultPermissions();
    for (const value of Object.values(none)) {
      value.allowAccess = false;
      value.allowEdits = false;
    }
    await database("?id=eq." + testAccount.id, {
      method: "PATCH",
      body: JSON.stringify({ permissions: none }),
    });
    await expect(member).toHaveURL(/\/access-pending$/);
    await expect(
      member.getByRole("button", { name: "Sign out", exact: true }),
    ).toBeVisible();
    await database("?id=eq." + testAccount.id, {
      method: "PATCH",
      body: JSON.stringify({ permissions: defaultPermissions(true) }),
    });
    await expect(member).toHaveURL(baseURL + "/boats");
    await page.getByRole("button", { name: /devgods@admin.com/ }).click();
    for (const toggle of await page.getByRole("switch").all())
      await expect(toggle).toBeDisabled();
    await expect(page.getByRole("switch", { name: /^Vessel tabs · all boats: Requisitions .* Allow Edits$/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("region", { name: "Vessel tabs · all boats" }).getByText("Can view and edit · inherited").first()).toBeVisible();
    await page.goto("/boats/1/requisitions");
    await expect(page.getByRole("link", { name: "+ New Job Requisition" })).toBeVisible();
    await page.getByRole("button", { name: "Ship Requisitions (SR)" }).click();
    await expect(page.getByRole("link", { name: "+ New Material Requisition" })).toBeVisible();
  } finally {
    await database("?id=eq." + testAccount.id, {
      method: "PATCH",
      body: JSON.stringify({ permissions: defaultPermissions(true) }),
    });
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

test("developer assigns a vessel account and applies the tugboat crew preset", async ({ page, context, baseURL, testAccount }) => {
  const [developer] = await database("?email=eq.devgods%40admin.com&select=id,email");
  await context.addCookies([{
    name: SESSION_COOKIE, value: createSessionToken(developer, process.env.SESSION_SECRET!),
    url: baseURL!, httpOnly: true,
  }]);
  try {
  await page.goto("/dev");
  await page.getByRole("button", { name: new RegExp(testAccount.email) }).click();
  await page.getByLabel("Account Type / Assigned Vessel").last().selectOption("sedar-1");
  await expect(page.getByRole("button", { name: "Apply Tugboat Crew Preset" })).toBeVisible();
  await page.getByRole("button", { name: "Apply Tugboat Crew Preset" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Tugboat Crew preset saved.");
  const maintenance = page.getByRole("switch", { name: /^Vessel tabs · all boats: Maintenance .* Allow Edits$/ });
  await expect(maintenance).toBeEnabled();
  await expect(maintenance).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await page.getByRole("button", { name: new RegExp(testAccount.email) }).click();
  await expect(maintenance).toHaveAttribute("aria-checked", "true");
  const [account] = await database(`?id=eq.${testAccount.id}&select=assigned_vessel,permissions`);
  expect(account.assigned_vessel).toBe("sedar-1");
  expect(account.permissions["vessel-crew"]).toEqual({ allowAccess: true, allowEdits: false });
  } finally {
    await database(`?id=eq.${testAccount.id}`, {
      method: "PATCH",
      body: JSON.stringify({ assigned_vessel: null, permissions: defaultPermissions(true) }),
    });
  }
});
