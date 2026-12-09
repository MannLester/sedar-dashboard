import { test as base, expect } from "@playwright/test";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth-crypto";

// Existing fleet tests use a signed session, without adding an auth bypass to the app.
export const test = base.extend({
  page: async ({ page, context, baseURL }, runTest) => {
    const secret = process.env.SESSION_SECRET;
    if (!secret) throw new Error("Configure SESSION_SECRET in .env.local before running tests.");
    await context.addCookies([{
      name: SESSION_COOKIE,
      value: createSessionToken({ id: "fleet-test", email: "fleet-test@example.com" }, secret),
      url: baseURL!,
      httpOnly: true,
      sameSite: "Lax",
    }]);
    await runTest(page);
  },
});
export { expect };
