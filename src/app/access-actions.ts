"use server";

import { getAccess } from "@/lib/access";
import { asVessel, isBoat, vesselNumber } from "@/lib/boats";
import { accountsRequest } from "@/lib/auth";
import { hashPassword } from "@/lib/auth-crypto";
import { accountLevels, captainLevels, mayEdit, savedLevels, type AccessKey, type AssignedVessel, type Levels } from "@/lib/permissions";

export async function currentAccess() { return getAccess(); }

export async function authorizeEdits(keys: AccessKey[]) {
  const access = await getAccess();
  return !!access && keys.length > 0 && keys.every((key) => mayEdit(access, key));
}

export async function saveUserLevels(id: string, levels: Levels, assignedVessel?: AssignedVessel) {
  const actor = await getAccess();
  if (!actor?.developer) throw new Error("Developer access is required.");
  if (id === actor.id) throw new Error("Developer permissions cannot be changed.");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid account.");
  if (assignedVessel && !isBoat(vesselNumber(assignedVessel))) throw new Error("Invalid vessel assignment.");
  const query = new URLSearchParams({ id: `eq.${id}`, role: "eq.member", select: "id,permissions,assigned_vessel" });
  // The older manager markers only matter for accounts that have no saved levels, and a boat account may not carry them.
  const scope = assignedVessel === undefined ? {} : { assigned_vessel: assignedVessel, ...(assignedVessel ? { inventory_profile: null, documents_manager: false } : {}) };
  const response = await accountsRequest(`?${query}`, { method: "PATCH", body: JSON.stringify({ permissions: savedLevels(levels), ...scope }) });
  if (!response.ok) throw new Error("Unable to save permissions. Please try again.");
  const [updated] = await response.json();
  if (!updated) throw new Error("This account cannot be changed.");
  return { levels: accountLevels(updated), assignedVessel: asVessel(updated.assigned_vessel) };
}

export async function registerVesselAccount(emailInput: string, password: string, assignedVessel: AssignedVessel, nameInput = "") {
  const actor = await getAccess();
  if (!actor?.developer) throw new Error("Developer access is required.");
  const name = nameInput.trim().replace(/\s+/g, " ");
  if (name.length > 120) throw new Error("Enter a full name of up to 120 letters.");
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 8 || password.length > 128)
    throw new Error("Enter a valid email and password of at least 8 characters.");
  if (assignedVessel && !isBoat(vesselNumber(assignedVessel))) throw new Error("Invalid vessel assignment.");
  const response = await accountsRequest("?select=id,email,full_name,created_at,role,permissions,assigned_vessel", {
    method: "POST",
    body: JSON.stringify({
      email, full_name: name || null, password_hash: await hashPassword(password), role: "member", assigned_vessel: assignedVessel,
      permissions: savedLevels(assignedVessel ? captainLevels() : {}),
    }),
  });
  if (response.status === 409) throw new Error("This email is already registered.");
  if (!response.ok) throw new Error("Unable to register account.");
  const [account] = await response.json();
  return {
    id: account.id as string, email: account.email as string, name: (account.full_name || "") as string, developer: false,
    joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
    levels: accountLevels(account),
    assignedVessel: asVessel(account.assigned_vessel),
  };
}
