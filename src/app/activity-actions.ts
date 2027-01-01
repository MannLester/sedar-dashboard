"use server";
import { isBoat } from "@/lib/boats";
import { getAccess } from "@/lib/access";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayAccess, vesselPath } from "@/lib/permissions";
import type { RecordItem } from "@/lib/mock";
import { vesselActivity, type VesselActivity } from "@/lib/vessel-activity";
import { loadFleet } from "./fleet-actions";
import { loadStock } from "./inventory-actions";
import { loadRequisitions } from "./requisition-actions";

/** Recent events on one boat, from every part of the app this account may open. */
export async function loadVesselActivity(boat: number): Promise<{ events: VesselActivity[]; partial: boolean }> {
  const access = await getAccess();
  if (!access || !isBoat(boat) || !mayAccess(access, vesselPath(access, boat))) throw new Error("Vessel unavailable.");
  let partial = false;
  // One unavailable part should not hide the rest.
  const part = async <T,>(section: string, load: () => Promise<T>): Promise<T | undefined> => {
    if (!mayAccess(access, vesselPath(access, boat, section))) return undefined;
    try { return await load(); } catch { partial = true; return undefined; }
  };
  const [records, engine, requisitions, stock] = await Promise.all([
    part("", async (): Promise<RecordItem[]> => (await loadFleet()).map((row) => row.data)),
    part("parts", async () => (await (await supabase(`/rest/v1/engineer_state?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}&select=history:data->history`)).json())[0]?.history || []),
    part("requisitions", () => loadRequisitions(boat)),
    part("consumables", async () => (await loadStock())?.data),
  ]);
  return { events: vesselActivity(boat, { records, engine, requisitions, stock }), partial };
}
