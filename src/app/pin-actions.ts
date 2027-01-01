"use server";

import { getAccess } from "@/lib/access";
import { isBoat } from "@/lib/boats";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayAccess } from "@/lib/permissions";
import { hashPin, pinRow, updateAccount, validPin, verifyPin, type PinCheck } from "@/lib/pin-store";

export type Person = { name: string; role: string };
export type Signer = { name: string; hasPin: boolean };
export type PinSaved = "saved" | "wrong" | "locked" | "changed" | "invalid";

async function account() {
  const access = await getAccess();
  if (!access || access.id === "local-demo") throw new Error("Please sign in.");
  return access;
}
const cleanName = (value: unknown) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

export async function loadSigner(): Promise<Signer> {
  const row = await pinRow((await account()).id);
  return { name: row.full_name || "", hasPin: !!row.pin_hash };
}
/** The people on a boat's Crew page, for choosing who did the work. */
export async function loadBoatCrew(boat: number): Promise<Person[]> {
  const access = await account();
  if (!isBoat(boat) || (access.assignedVessel ? access.assignedVessel !== `sedar-${boat}` : !mayAccess(access, "/chief-engineer"))) throw new Error("Access denied.");
  const rows = await (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&data->>section=eq.crew&data->>boat=eq.${boat}&select=data&order=id`)).json() as { data: { name: string; role?: string } }[];
  return rows.map(({ data }) => ({ name: data.name, role: data.role || "" }));
}
export async function checkPin(pin: string): Promise<PinCheck> {
  return verifyPin((await account()).id, pin);
}
/** First time signing: fills in only what is still missing. A name or PIN that exists is never replaced here. */
export async function setUpSigner(nameInput: string, pin: string): Promise<PinSaved> {
  const access = await account(), row = await pinRow(access.id), name = cleanName(nameInput);
  if (!row.full_name && (!name || name.length > 120) || !row.pin_hash && !validPin(pin)) return "invalid";
  if (!row.full_name && !await updateAccount(`id=eq.${access.id}&full_name=is.null`, { full_name: name })) return "changed";
  if (!row.pin_hash && !await updateAccount(`id=eq.${access.id}&pin_hash=is.null`, { pin_hash: await hashPin(pin), pin_failures: 0, pin_locked_until: null })) return "changed";
  return "saved";
}
export async function changePin(current: string, next: string): Promise<PinSaved> {
  const access = await account();
  if (!validPin(next)) return "invalid";
  const check = await verifyPin(access.id, current);
  if (!check.ok) return check.reason === "none" ? "changed" : check.reason;
  return await updateAccount(`id=eq.${access.id}`, { pin_hash: await hashPin(next) }) ? "saved" : "changed";
}
/** The administrator gives an account a PIN, or a new one when it was forgotten. */
export async function resetPin(id: string, pin: string): Promise<PinSaved> {
  const access = await account();
  if (!access.developer) throw new Error("Administrator access is required.");
  if (!validPin(pin) || !/^[0-9a-f-]{36}$/i.test(id)) return "invalid";
  return await updateAccount(`id=eq.${id}`, { pin_hash: await hashPin(pin), pin_failures: 0, pin_locked_until: null }) ? "saved" : "changed";
}
