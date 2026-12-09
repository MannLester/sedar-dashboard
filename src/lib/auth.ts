import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_SECONDS, verifySessionToken } from "./auth-crypto";

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  return secret;
}

export async function getSession() {
  // Session expiry must be checked per request, never during partial prerendering.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token, sessionSecret()) : null;
}

export async function setSession(user: { id: string; email: string }) {
  (await cookies()).set(SESSION_COOKIE, createSessionToken(user, sessionSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export type Account = { id: string; email: string; password_hash: string };

export async function accountsRequest(query: string, init?: RequestInit) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase database is not configured");
  // The database key stays on the server. Supabase Auth is not used.
  return fetch(`${url}/rest/v1/demo_accounts${query}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}
