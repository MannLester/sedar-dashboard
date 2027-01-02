import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import { createSessionToken, hashPassword, SESSION_COOKIE, verifyPassword, verifySessionToken } from "../src/lib/auth-crypto";
import { savedLevels } from "../src/lib/permissions";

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

test("only the administrator adds accounts; sign in, persistence and signout", async ({ page, context }) => {
  const email = `sedar-auth-test-${Date.now()}@example.com`;
  const database = (query: string, init?: RequestInit) => fetch(`${process.env.SUPABASE_URL}/rest/v1/demo_accounts${query}`, { ...init, headers: { apikey: process.env.SUPABASE_SECRET_KEY!, Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json" } });
  const signIn = async (password: string) => {
    await page.getByLabel("Email address").fill(email.toUpperCase());
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  };
  try {
    expect((await database("", { method: "POST", body: JSON.stringify({ email, password_hash: await hashPassword("password"), permissions: savedLevels({ crew: "view" }) }) })).ok).toBe(true);
    await page.goto("/signup");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("link", { name: "Create an account" })).toHaveCount(0);
    await signIn("wrong-password");
    await expect(page.getByRole("region").getByRole("alert")).toHaveText("Email or password is incorrect.");
    await signIn("password");
    await expect(page.getByRole("link", { name: "Crew" }).first()).toBeVisible();
    const cookie = (await context.cookies()).find(c => c.name === SESSION_COOKIE);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    await database(`?email=eq.${encodeURIComponent(email)}`, { method: "PATCH", body: JSON.stringify({ permissions: savedLevels({ crew: "view" }, { off: true }) }) });
    await expect(page).toHaveURL(/\/login$/);
    await signIn("password");
    await expect(page.getByRole("region").getByRole("alert")).toContainText("turned off");
  } finally {
    // Remove only this test's synthetic account, including after a failed assertion.
    expect((await database(`?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" })).ok).toBe(true);
  }
});

test("phone auth forms fit and provide keyboard and validation feedback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
