"use server";

import { getAccess } from "@/lib/access";
import { accountsRequest } from "@/lib/auth";
import { hashPassword } from "@/lib/auth-crypto";
import { mayEdit, permissionGroups, normalizePermissions, tugboatCrewPreset, type AssignedVessel, type TabKey, type Permissions } from "@/lib/permissions";

export async function currentAccess() { return getAccess(); }

export async function authorizeEdits(keys: TabKey[]) {
  const access = await getAccess();
  const allowed = new Set(permissionGroups.flatMap(group => group.tabs.map(([key]) => key)));
  return !!access && keys.length > 0 && keys.every(key => allowed.has(key) && mayEdit(access, key));
}

export async function saveUserPermissions(id: string, permissions: Permissions, assignedVessel?: AssignedVessel) {
  const actor = await getAccess();
  if (!actor?.developer) throw new Error("Developer access is required.");
  if (id === actor.id) throw new Error("Developer permissions cannot be changed.");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid account.");
  if (assignedVessel !== undefined && assignedVessel !== null && assignedVessel !== "sedar-1") throw new Error("Invalid vessel assignment.");
  const query = new URLSearchParams({ id: `eq.${id}`, role: "eq.member", select: "id,permissions,assigned_vessel" });
  const response = await accountsRequest(`?${query}`, { method: "PATCH", body: JSON.stringify({ permissions: normalizePermissions(permissions), ...(assignedVessel !== undefined ? { assigned_vessel: assignedVessel } : {}) }) });
  if (!response.ok) throw new Error("Unable to save permissions. Please try again.");
  const [updated] = await response.json();
  if (!updated) throw new Error("This account cannot be changed.");
  return { permissions: normalizePermissions(updated.permissions), assignedVessel: updated.assigned_vessel === "sedar-1" ? "sedar-1" as const : null };
}

export async function registerVesselAccount(emailInput: string, password: string, assignedVessel: AssignedVessel, nameInput = "") {
  const actor = await getAccess();
  if (!actor?.developer) throw new Error("Developer access is required.");
  const name = nameInput.trim().replace(/\s+/g, " ");
  if (name.length > 120) throw new Error("Enter a full name of up to 120 letters.");
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 8 || password.length > 128)
    throw new Error("Enter a valid email and password of at least 8 characters.");
  if (assignedVessel !== null && assignedVessel !== "sedar-1") throw new Error("Invalid vessel assignment.");
  const response = await accountsRequest("?select=id,email,full_name,created_at,role,permissions,assigned_vessel", {
    method: "POST",
    body: JSON.stringify({
      email, full_name: name || null, password_hash: await hashPassword(password), role: "member", assigned_vessel: assignedVessel,
      permissions: assignedVessel ? tugboatCrewPreset() : {},
    }),
  });
  if (response.status === 409) throw new Error("This email is already registered.");
  if (!response.ok) throw new Error("Unable to register account.");
  const [account] = await response.json();
  return {
    id: account.id as string, email: account.email as string, name: (account.full_name || "") as string, developer: false,
    joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
    permissions: normalizePermissions(account.permissions),
    assignedVessel: account.assigned_vessel === "sedar-1" ? "sedar-1" as const : null,
  };
}
