import { test as base, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createSessionToken, hashPassword, SESSION_COOKIE } from "../src/lib/auth-crypto";
import { defaultPermissions } from "../src/lib/permissions";
export async function database(query: string, init?: RequestInit) {
 const response = await fetch(process.env.SUPABASE_URL + "/rest/v1/demo_accounts" + query, { ...init, headers: { apikey: process.env.SUPABASE_SECRET_KEY!, Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY, "Content-Type": "application/json", Prefer: "return=representation" } });
 if (!response.ok) throw new Error("Test database operation failed: " + response.status);
 return response.status === 204 ? [] : response.json();
}
export const test = base.extend<object, { testAccount: { id: string; email: string } }>({
 testAccount: [async ({}, runTest) => {
   const id = randomUUID(), email = "fleet-test-" + id + "@example.com";
   await database("", { method: "POST", body: JSON.stringify({ id, email, password_hash: await hashPassword("password"), permissions: defaultPermissions(true) }) });
   try { await runTest({id,email}); } finally { await database("?id=eq."+id, {method:"DELETE"}); }
 }, {scope:"worker"}],
 page: async ({page,context,baseURL,testAccount},runTest) => {
   await context.addCookies([{ name: SESSION_COOKIE, value: createSessionToken(testAccount, process.env.SESSION_SECRET!), url: baseURL!, httpOnly:true, sameSite:"Lax" }]);
   await runTest(page);
 },
});
export { expect };
