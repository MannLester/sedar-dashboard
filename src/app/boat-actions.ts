"use server";
import { getAccess } from "@/lib/access";
import { accountsRequest } from "@/lib/auth";
import { loadBoats, readBoats } from "@/lib/boat-store";
import { boatDetailFields, boatList, boats, boatStatuses, isBoat, maxBoat, vesselId, type Boat, type BoatDetails, type BoatStatus } from "@/lib/boats";
import { clearStartingRecords, fillBoats, fleetRows, startingRecordsOn } from "@/lib/demo-data";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayEdit } from "@/lib/permissions";

export type BoatsSaved = { boats: Boat[]; error?: undefined } | { error: string };
const failed = { error: "Not saved. Check the connection and try again." };
const notReady = { error: "The boat list is not set up yet. Run the boat list SQL script in Supabase first." };
async function administrator() {
  const access = await getAccess();
  if (!access?.developer || access.id === "local-demo") throw new Error("Administrator access is required.");
  return access;
}
const clean = (details: BoatDetails): BoatDetails => Object.fromEntries([...boatDetailFields.map(([key]) => key), "location" as const]
  .flatMap((key) => { const value = typeof details?.[key] === "string" ? details[key]!.trim().slice(0, 120) : ""; return value ? [[key, value]] : []; }));
async function write(rows: object[]) {
  await supabase("/rest/v1/boats?on_conflict=dataset,number", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) });
  await loadBoats();
  return { boats: boatList() };
}
export async function addBoat(number: number, status: BoatStatus): Promise<BoatsSaved> {
  const access = await administrator();
  if (!Number.isInteger(number) || number < 1 || number > maxBoat) return { error: `Enter a boat number from 1 to ${maxBoat}.` };
  if (!boatStatuses.includes(status)) return { error: "Choose a status." };
  if (!await readBoats()) return notReady;
  if (isBoat(number)) return { error: `Sedar ${number} is already in the list.` };
  try {
    const saved = await write([{ dataset: dataset(), number, status, active: true, updated_by: access.email, updated_at: new Date().toISOString() }]);
    // The boat exists from here on. While the dashboard runs on starting records, a new boat gets its own too.
    try { const rows = await fleetRows(); if (startingRecordsOn(rows)) await fillBoats([number], rows); }
    catch { return { error: `Sedar ${number} was added, but it is still empty. Press “Put them back” under “When SEDAR starts using this” to fill it.` }; }
    return saved;
  } catch { return failed; }
}
export async function saveBoat(number: number, status: BoatStatus, details: BoatDetails): Promise<BoatsSaved> {
  const access = await getAccess();
  if (!access || access.id === "local-demo" || access.assignedVessel || !access.developer && !mayEdit(access, "fleet")) return { error: "You have read-only access." };
  if (!await readBoats()) return notReady;
  if (!isBoat(number) || !boatStatuses.includes(status)) return failed;
  try { return await write([{ dataset: dataset(), number, status, details: clean(details), active: true, updated_by: access.email, updated_at: new Date().toISOString() }]); }
  catch { return failed; }
}
/** Takes a boat out of the list. Its records stay in the database and return if the boat is added again. */
export async function removeBoat(number: number): Promise<BoatsSaved> {
  const access = await administrator();
  const list = await readBoats();
  if (!list) return notReady;
  if (!isBoat(number)) return failed;
  if (list.length < 2) return { error: "Keep at least one boat in the list." };
  try {
    const accounts = await accountsRequest(`?assigned_vessel=eq.${vesselId(number)}&select=email`);
    if (!accounts.ok) return failed;
    const used = await accounts.json() as { email: string }[];
    if (used.length) return { error: `${used.map((account) => account.email).join(", ")} still uses Sedar ${number}. Move that account to another boat first.` };
    await supabase(`/rest/v1/boats?dataset=eq.${encodeURIComponent(dataset())}&number=eq.${number}`, { method: "PATCH", body: JSON.stringify({ active: false, updated_by: access.email, updated_at: new Date().toISOString() }) });
    await loadBoats();
    return { boats: boatList() };
  } catch { return failed; }
}
export async function restoreStartingRecords(): Promise<{ error?: string }> {
  await administrator();
  try { await fillBoats([...boats], await fleetRows()); return {}; } catch { return failed; }
}
export async function removeStartingRecords(): Promise<{ error?: string }> {
  await administrator();
  try { await clearStartingRecords(); return {}; } catch { return failed; }
}
