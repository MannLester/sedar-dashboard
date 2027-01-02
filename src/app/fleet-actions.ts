"use server";
import { getAccess } from "@/lib/access";
import { describeRecordChange } from "@/lib/vessel-activity";
import { isBoat } from "@/lib/boats";
import { oilProblem } from "@/lib/oil-analysis";
import { fleetRows, isSetup, readyRows } from "@/lib/demo-data";
import { dataset, supabase } from "@/lib/fleet-store";
import { levelOf, mayEdit, maySee, mayView, ownBoat, sectionKey } from "@/lib/permissions";
import { mergeCrew, withoutPapers } from "@/lib/crew-papers";
import { seed, engineForMeterRow, type RecordItem } from "@/lib/mock";
export type FleetRow = { id: string; data: RecordItem; revision: number };
const rows = (): Promise<FleetRow[]> => fleetRows();
export async function loadFleet() {
  const access = await getAccess();
  if (!access) throw new Error("Please sign in.");
  if (process.env.NODE_ENV === "development" && access.id === "local-demo" &&
      (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)) {
    return seed().map((data) => ({ id: data.id, data, revision: 0 }));
  }
  const papers = mayView(access, "crew-papers");
  return (await readyRows()).filter((r) => !isSetup(r) && maySee(access, r.data.boat, r.data.section))
    .map((r) => papers ? r : { ...r, data: withoutPapers(r.data) });
}
export async function saveFleet(changes: FleetRow[]) {
  const access = await getAccess();
  if (!access) throw new Error("Please sign in.");
  if (access.id === "local-demo") throw new Error("The local demo is read-only.");
  if (!Array.isArray(changes) || !changes.length || changes.length > 10)
    throw new Error("Invalid update.");
  const existing = await rows();
  for (const change of changes) {
    const before = existing.find((x) => x.id === change.id)?.data;
    if (change.data?.section === "crew" && Array.isArray(change.data.history) && (!before || before.section === "crew"))
      change.data = mergeCrew(before, change.data, levelOf(access, "crew"), levelOf(access, "crew-papers"));
    if(engineForMeterRow(change.id)) throw new Error("Engine maintenance is managed in the Chief Engineer workspace.");
    const r = change.data,
      old = existing.find((x) => x.id === change.id)?.data;
    if (
      !r ||
      (access.assignedVessel && (r.boat !== ownBoat(access) || (old && old.boat !== ownBoat(access)))) ||
      !Number.isInteger(change.revision) ||
      change.revision < 0 ||
      r.id !== change.id ||
      !isBoat(r.boat) ||
      !["documents", "crew", "consumables", "parts", "drills", "oil"].includes(r.section) ||
      !r.name?.trim() ||
      !Array.isArray(r.history)
    )
      throw new Error("Invalid record.");
    if (
      // Crew records were checked above, where the person and their papers are two settings.
      (r.section !== "crew" && !mayEdit(access, sectionKey(r.section))) ||
      (old && old.section !== r.section)
    )
      throw new Error("You have read-only access.");
    if (r.name.length > 250 || JSON.stringify(r).length > 100000)
      throw new Error("Record is too large.");
    if (
      r.quantity !== undefined &&
      (!Number.isFinite(r.quantity) || r.quantity < 0)
    )
      throw new Error("Invalid stock quantity.");
    if (
      r.hours !== undefined &&
      (!Number.isFinite(r.hours) || r.hours < (old?.hours || 0))
    )
      throw new Error("Running hours cannot decrease.");
    if (r.section === "oil" && oilProblem(r.oil)) throw new Error("Invalid oil analysis.");
    if (r.days !== undefined && !Number.isFinite(r.days))
      throw new Error("Invalid expiry.");
    if (
      (r.attachments || []).some(
        (id) =>
          !old?.attachments?.includes(id) &&
          !id.startsWith(`${dataset()}/${r.boat}/`),
      )
    )
      throw new Error("Invalid attachment.");
  }
  // The server, not the browser, records what changed, when and by whom.
  const at = new Date().toISOString();
  const stamped = changes.map((change) => {
    const old = existing.find((row) => row.id === change.id)?.data;
    const text = describeRecordChange(old, change.data);
    return { ...change, data: { ...change.data, sample: undefined, lastChange: text ? { text, at, by: access.email } : old?.lastChange } };
  });
  await supabase("/rest/v1/rpc/save_fleet_batch", {
    method: "POST",
    body: JSON.stringify({ p_dataset: dataset(), changes: stamped }),
  });
  return loadFleet();
}
