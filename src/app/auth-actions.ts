"use server";

import { redirect } from "next/navigation";
import { accountsRequest, clearSession, setSession, type Account } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/auth-crypto";
import { getAccess } from "@/lib/access";
import { accountLevels, accountState, landing, savedLevels } from "@/lib/permissions";

export type AuthState = { error?: string; email?: string };

export async function signIn(_previous: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return { error: "Enter a valid email address.", email };
  if (!password || password.length > 128)
    return { error: "Email or password is incorrect.", email };

  try {
    const query = new URLSearchParams({ select: "id,email,password_hash,permissions", email: `eq.${email}`, limit: "1" });
    const response = await accountsRequest(`?${query}`);
    if (!response.ok) throw new Error("Account lookup failed");
    const [account] = await response.json() as (Account & { permissions: unknown })[];
    if (!account || !(await verifyPassword(password, account.password_hash)))
      return { error: "Email or password is incorrect.", email };
    // Said only after the right password, so a stranger learns nothing about who has an account.
    if (accountState(account.permissions).off)
      return { error: "This account is turned off. Ask the administrator.", email };
    await setSession({ id: account.id, email: account.email });
  } catch {
    return { error: "Unable to connect right now. Please try again.", email };
  }
  const access = await getAccess();
  redirect(access ? landing(access) : "/login");
}

export async function signOut() {
  await clearSession();
  redirect("/login");
}

/** Someone changes their own password. Their other devices are signed out; this one stays signed in. */
export async function changePassword(current: string, next: string): Promise<"saved" | "wrong" | "short" | "failed"> {
  const access = await getAccess();
  // A boat's login is shared by its crew, so only the administrator changes it.
  if (!access || access.id === "local-demo" || access.assignedVessel) return "failed";
  if (typeof current !== "string" || typeof next !== "string" || next.length < 8 || next.length > 128) return "short";
  try {
    const response = await accountsRequest(`?id=eq.${access.id}&select=password_hash,role,permissions,assigned_vessel,inventory_profile,documents_manager`);
    const [account] = response.ok ? await response.json() : [];
    if (!account) return "failed";
    if (!await verifyPassword(current.slice(0, 128), account.password_hash)) return "wrong";
    const query = new URLSearchParams({ id: `eq.${access.id}`, password_hash: `eq.${account.password_hash}`, select: "id" });
    const saved = await accountsRequest(`?${query}`, { method: "PATCH", body: JSON.stringify({ password_hash: await hashPassword(next), permissions: savedLevels(accountLevels(account), { since: Date.now() }) }) });
    if (!saved.ok || !(await saved.json()).length) return "failed";
    await setSession({ id: access.id, email: access.email });
    return "saved";
  } catch { return "failed"; }
}
