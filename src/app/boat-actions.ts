"use server";
import { getAccess } from "@/lib/access";
import { accountsRequest } from "@/lib/auth";
import { loadBoats, readBoats } from "@/lib/boat-store";
import { boatDetailFields, boatList, boats, boatStatuses, isBoat, maxBoat, vesselId, type Boat, type BoatDetails, type BoatStatus } from "@/lib/boats";
import { dataset, supabase } from "@/lib/fleet-store";
import { openBoatStock, openingInventory } from "@/lib/inventory-review";
import { change } from "@/lib/inventory-store";
import type { RecordItem } from "@/lib/mock";
import { mayEdit } from "@/lib/permissions";
import { sampleRecords } from "@/lib/sample-data";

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
async function records(): Promise<RecordItem[]> {
  return (await (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&select=data`)).json() as { data: RecordItem }[]).map((row) => row.data);
}
/** Adds demo records wherever a boat still has an empty section. */
async function fill(numbers: number[]) {
  const existing = await records(), rows = numbers.flatMap((boat) => sampleRecords(boat, existing));
  if (rows.length) await supabase("/rest/v1/rpc/save_fleet_batch", { method: "POST", body: JSON.stringify({ p_dataset: dataset(), changes: rows.map((data) => ({ id: data.id, data, revision: 0 })) }) });
  return rows.length;
}
export async function addBoat(number: number, status: BoatStatus, sample: boolean): Promise<BoatsSaved> {
  const access = await administrator();
  if (!Number.isInteger(number) || number < 1 || number > maxBoat) return { error: `Enter a boat number from 1 to ${maxBoat}.` };
  if (!boatStatuses.includes(status)) return { error: "Choose a status." };
  if (!await readBoats()) return notReady;
  if (isBoat(number)) return { error: `Sedar ${number} is already in the list.` };
  try {
    const saved = await write([{ dataset: dataset(), number, status, active: true, updated_by: access.email, updated_at: new Date().toISOString() }]);
    // The boat exists from here on. Sample data and opening stock can be added again safely.
    if (sample) try {
      await fill([number]);
      await change("stock", openingInventory, access.email, { type: "boat", boat: number }, (state) => openBoatStock(state, number, access.email));
    } catch { return { error: `Sedar ${number} was added, but its sample data was not. Use "Fill with sample data" to try again.` }; }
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
export async function fillSampleData(): Promise<{ added: number; error?: undefined } | { error: string }> {
  const access = await administrator();
  try {
    const list = [...boats], added = await fill(list);
    const stock = await change("stock", openingInventory, access.email, { type: "boats", boats: list }, (state) => list.reduce((next, boat) => openBoatStock(next, boat, access.email), state));
    return stock.ok ? { added } : { error: stock.error };
  } catch { return failed; }
}
/** Removes only demo records nobody has saved over. Equipment and stock stay. */
export async function clearSampleData(): Promise<{ error?: string }> {
  await administrator();
  try { await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&data->>sample=eq.true`, { method: "DELETE" }); return {}; }
  catch { return failed; }
}
