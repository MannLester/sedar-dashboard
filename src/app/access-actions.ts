"use server";

import { getAccess } from "@/lib/access";
import { asVessel, isBoat, vesselNumber } from "@/lib/boats";
import { accountsRequest } from "@/lib/auth";
import { hashPassword } from "@/lib/auth-crypto";
import { accountLevels, accountState, captainLevels, mayEdit, savedLevels, type AccessKey, type AssignedVessel, type DeveloperUser, type Levels } from "@/lib/permissions";

export async function currentAccess() { return getAccess(); }

export async function authorizeEdits(keys: AccessKey[]) {
  const access = await getAccess();
  return !!access && keys.length > 0 && keys.every((key) => mayEdit(access, key));
}

const columns = "id,role,permissions,assigned_vessel,inventory_profile,documents_manager";
type Stored = { id: string; role: string; permissions: unknown; assigned_vessel: string | null; inventory_profile: string | null; documents_manager: boolean | null };
/** The account an administrator is about to change. Administrators look after their own account in Settings. */
async function requireMember(id: string): Promise<Stored> {
  const actor = await getAccess();
  if (!actor?.developer || actor.id === "local-demo") throw new Error("Administrator access is required.");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid account.");
  const response = await accountsRequest(`?id=eq.${id}&select=${columns}`);
  const [account] = response.ok ? await response.json() as Stored[] : [];
  if (!account || account.role !== "member") throw new Error("This account cannot be changed.");
  return account;
}
async function saveMember(id: string, change: object): Promise<Stored> {
  const response = await accountsRequest(`?${new URLSearchParams({ id: `eq.${id}`, role: "eq.member", select: columns })}`, { method: "PATCH", body: JSON.stringify(change) });
  const [updated] = response.ok ? await response.json() as Stored[] : [];
  if (!updated) throw new Error("Not saved.");
  return updated;
}

export async function saveUserLevels(id: string, levels: Levels, assignedVessel?: AssignedVessel) {
  const account = await requireMember(id);
  if (assignedVessel && !isBoat(vesselNumber(assignedVessel))) throw new Error("Invalid vessel assignment.");
  // The older manager markers only matter for accounts that have no saved levels, and a boat account may not carry them.
  const scope = assignedVessel === undefined ? {} : { assigned_vessel: assignedVessel, ...(assignedVessel ? { inventory_profile: null, documents_manager: false } : {}) };
  const updated = await saveMember(id, { permissions: savedLevels(levels, accountState(account.permissions)), ...scope });
  return { levels: accountLevels(updated), assignedVessel: asVessel(updated.assigned_vessel) };
}
/** Turns an account off or on again. Its tabs, its name and everything it signed stay. */
export async function switchAccount(id: string, off: boolean) {
  const account = await requireMember(id);
  const updated = await saveMember(id, { permissions: savedLevels(accountLevels(account), { ...accountState(account.permissions), off: off === true }) });
  return { off: !!accountState(updated.permissions).off };
}
/** For someone who forgot their password. Every device that used the old one has to sign in again. */
export async function resetPassword(id: string, password: string): Promise<boolean> {
  const account = await requireMember(id);
  if (typeof password !== "string" || password.length < 8 || password.length > 128) return false;
  await saveMember(id, { password_hash: await hashPassword(password), permissions: savedLevels(accountLevels(account), { ...accountState(account.permissions), since: Date.now() }) });
  return true;
}

/** Problems come back as text, because the browser never sees the message of an error thrown on the live site. */
export async function addAccount(emailInput: string, password: string, assignedVessel: AssignedVessel, nameInput: string): Promise<{ account: DeveloperUser; error?: undefined } | { error: string }> {
  const actor = await getAccess();
  if (!actor?.developer) return { error: "Administrator access is required." };
  const name = nameInput.trim().replace(/\s+/g, " ");
  if (!name || name.length > 120) return { error: "Enter a full name of up to 120 letters." };
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { error: "Enter a valid email address." };
  if (password.length < 8 || password.length > 128) return { error: "Use a password of at least 8 characters." };
  if (assignedVessel && !isBoat(vesselNumber(assignedVessel))) return { error: "This boat is no longer in the list." };
  try {
    const response = await accountsRequest(`?select=${columns},email,full_name,created_at`, {
      method: "POST",
      body: JSON.stringify({
        email, full_name: name, password_hash: await hashPassword(password), role: "member", assigned_vessel: assignedVessel,
        permissions: savedLevels(assignedVessel ? captainLevels() : {}),
      }),
    });
    if (response.status === 409) return { error: "This email already has an account." };
    if (!response.ok) throw new Error("Account creation failed");
    const [account] = await response.json();
    return { account: {
      id: account.id, email: account.email, name: account.full_name || "", developer: false,
      joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
      levels: accountLevels(account), assignedVessel: asVessel(account.assigned_vessel),
    } };
  } catch { return { error: "The account was not added. Check the connection and try again." }; }
}
