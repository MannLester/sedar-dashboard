"use server";

import { getAccess } from "@/lib/access";
import { accountsRequest } from "@/lib/auth";
import type { SigningChange, SigningSetup } from "@/lib/signing";
import { saveSigningChange } from "@/lib/signing-store";

/** Errors come back as text, because the browser never sees the message of an error thrown on the live site. */
export type SigningResult = { setup: SigningSetup; error?: undefined } | { error: string };

async function administrator() {
  const access = await getAccess();
  if (!access?.developer) throw new Error("Administrator access is required.");
  return access;
}
const validAccount = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);

export async function changeSigning(change: SigningChange): Promise<SigningResult> {
  const access = await administrator();
  try {
    if (change.type === "add-holder" || change.type === "remove-holder") {
      if (!validAccount(change.account)) return { error: "This account is no longer available." };
      if (change.type === "add-holder") {
        const response = await accountsRequest(`?id=eq.${change.account}&select=id,full_name`);
        const [account] = response.ok ? await response.json() : [];
        if (!account) return { error: "This account is no longer available." };
        if (!account.full_name) return { error: "Enter this person's full name first. It is printed on the documents." };
      }
    }
    return { setup: await saveSigningChange(change, access.email) };
  } catch (cause) { return { error: cause instanceof Error ? cause.message : "Not saved. Try again." }; }
}
export async function saveFullName(id: string, input: string): Promise<{ name: string; error?: undefined } | { error: string }> {
  await administrator();
  const name = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : "";
  if (!validAccount(id)) return { error: "This account is no longer available." };
  if (!name || name.length > 120) return { error: "Enter a full name of up to 120 letters." };
  const response = await accountsRequest(`?id=eq.${id}&select=id,full_name`, { method: "PATCH", body: JSON.stringify({ full_name: name }) });
  const [saved] = response.ok ? await response.json() : [];
  return saved ? { name: saved.full_name } : { error: "The name was not saved. Try again." };
}
