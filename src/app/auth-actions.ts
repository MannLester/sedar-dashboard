"use server";

import { redirect } from "next/navigation";
import { accountsRequest, clearSession, setSession, type Account } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/auth-crypto";
import { getAccess } from "@/lib/access";
import { developerEmail, landing, savedLevels } from "@/lib/permissions";

export type AuthState = { error?: string; email?: string };

async function authenticate(form: FormData, signup: boolean): Promise<AuthState> {
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return { error: "Enter a valid email address.", email };
  if (password.length < 8 || password.length > 128)
    return { error: "Use a password between 8 and 128 characters.", email };
  if (signup && email === developerEmail)
    return { error: "This account is managed by the developer. Sign in instead.", email };

  try {
    let account: Account;
    if (signup) {
      const response = await accountsRequest("?select=id,email", {
        method: "POST",
        // Nothing is open until the administrator chooses this person's tabs.
        body: JSON.stringify({ email, password_hash: await hashPassword(password), permissions: savedLevels({}) }),
      });
      if (response.status === 409)
        return { error: "This email already has an account. Sign in instead.", email };
      if (!response.ok) throw new Error("Account creation failed");
      [account] = await response.json();
    } else {
      const query = new URLSearchParams({ select: "id,email,password_hash", email: `eq.${email}`, limit: "1" });
      const response = await accountsRequest(`?${query}`);
      if (!response.ok) throw new Error("Account lookup failed");
      [account] = await response.json();
      if (!account || !(await verifyPassword(password, account.password_hash)))
        return { error: "Email or password is incorrect.", email };
    }
    await setSession({ id: account.id, email: account.email });
  } catch {
    return { error: "Unable to connect right now. Please try again.", email };
  }
  const access = await getAccess();
  redirect(access ? landing(access) : "/login");
}

export async function signIn(_previous: AuthState, form: FormData) {
  return authenticate(form, false);
}

export async function signUp(_previous: AuthState, form: FormData) {
  return authenticate(form, true);
}

export async function signOut() {
  await clearSession();
  redirect("/login");
}
