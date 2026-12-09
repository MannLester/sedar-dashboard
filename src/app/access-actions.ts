"use server";

import { getAccess } from "@/lib/access";
import { accountsRequest } from "@/lib/auth";
import { mayEdit, permissionGroups, normalizePermissions, type TabKey, type Permissions } from "@/lib/permissions";

export async function currentAccess() { return getAccess(); }

export async function authorizeEdits(keys: TabKey[]) {
  const access = await getAccess();
  const allowed = new Set(permissionGroups.flatMap(group => group.tabs.map(([key]) => key)));
  return !!access && keys.length > 0 && keys.every(key => allowed.has(key) && mayEdit(access, key));
}

export async function saveUserPermissions(id: string, permissions: Permissions) {
  const actor = await getAccess();
  if (!actor?.developer) throw new Error("Developer access is required.");
  if (id === actor.id) throw new Error("Developer permissions cannot be changed.");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid account.");
  const query = new URLSearchParams({ id: `eq.${id}`, role: "eq.member", select: "id,permissions" });
  const response = await accountsRequest(`?${query}`, { method: "PATCH", body: JSON.stringify({ permissions: normalizePermissions(permissions) }) });
  if (!response.ok) throw new Error("Unable to save permissions. Please try again.");
  const [updated] = await response.json();
  if (!updated) throw new Error("This account cannot be changed.");
  return normalizePermissions(updated.permissions);
}
