import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import { createSessionToken, hashPassword, SESSION_COOKIE, verifyPassword, verifySessionToken } from "../src/lib/auth-crypto";

test("passwords are salted hashes and sessions reject tampering and expiry", async () => {
  const hash = await hashPassword("password");
  expect(hash).not.toContain("password");
  expect(await hashPassword("password")).not.toBe(hash);
  expect(await verifyPassword("password", hash)).toBe(true);
  expect(await verifyPassword("wrong-password", hash)).toBe(false);
  const token = createSessionToken({ id: "test", email: "test@example.com" }, "test-secret");
  expect(verifySessionToken(token, "test-secret")?.email).toBe("test@example.com");
  expect(verifySessionToken(token + "x", "test-secret")).toBeNull();
  expect(verifySessionToken(token, "another-secret")).toBeNull();
  const payload = Buffer.from(JSON.stringify({ id: "test", email: "test@example.com", expires: 1 })).toString("base64url");
  const signature = createHmac("sha256", "test-secret").update(payload).digest("base64url");
  expect(verifySessionToken(`${payload}.${signature}`, "test-secret")).toBeNull();
});

test("anonymous and invalid sessions cannot enter dashboard routes", async ({ page, context }) => {
  for (const route of ["/", "/boats", "/boats/1/documents", "/menu"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(page.locator(".sidebar")).toHaveCount(0);
  }
  await context.addCookies([{ name: SESSION_COOKIE, value: "forged-session", url: "http://localhost:3000" }]);
  await page.goto("/boats");
  await expect(page).toHaveURL(/\/login$/);
});

test("signup, duplicate account, wrong password, login, persistence and signout", async ({ page, context }) => {
  const email = `sedar-auth-test-${Date.now()}@example.com`;
  try {
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(email.toUpperCase());
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page).toHaveURL(/\/boats$/);
    const cookie = (await context.cookies()).find(c => c.name === SESSION_COOKIE);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Fleet", exact: true })).toBeVisible();
    await page.goto("/signup");
    await expect(page).toHaveURL(/\/boats$/);
    await page.goto("/menu");
    await expect(page.locator(".menu-panel")).toContainText(email);
    await page.locator(".menu-panel").getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/boats");
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("region").getByRole("alert")).toHaveText("Email or password is incorrect.");
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.getByRole("region").getByRole("alert")).toContainText("already has an account");
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/boats$/);
    await page.getByRole("button", { name: "Workspace options", exact: true }).click();
    await page.locator(".workspace-popover:popover-open").getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    // Remove only this test's synthetic account, including after a failed assertion.
    const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/demo_accounts?email=eq.${encodeURIComponent(email)}`, {
      method: "DELETE", headers: { apikey: process.env.SUPABASE_SECRET_KEY!, Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}` },
    });
    expect(response.ok).toBe(true);
  }
});

test("phone auth forms fit and provide keyboard and validation feedback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Email address").fill("demo@example.com");
  await page.getByLabel("Password", { exact: true }).fill("short");
  expect(await page.getByLabel("Password", { exact: true }).evaluate((input: HTMLInputElement) => input.validity.tooShort)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
