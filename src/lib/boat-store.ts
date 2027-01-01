import "server-only";
import { setBoats, type Boat } from "./boats";
import { dataset, supabase } from "./fleet-store";

/** The boats in use, or null while the boat list cannot be read or is not set up yet. */
export async function readBoats(): Promise<Boat[] | null> {
  try {
    return await (await supabase(`/rest/v1/boats?dataset=eq.${encodeURIComponent(dataset())}&active=eq.true&select=number,status,details&order=number`)).json();
  } catch { return null; }
}
/** Run for every signed-in request. When the list cannot be read the last one stays in use. */
export async function loadBoats() {
  const list = await readBoats();
  if (list?.length) setBoats(list);
}
/** Changes a boat's status and where it is, and keeps its other details. */
export async function placeBoat(number: number, status: Boat["status"], location: string, by: string) {
  const boat = (await readBoats())?.find((item) => item.number === number);
  if (!boat) throw new Error("Boat unavailable.");
  await supabase(`/rest/v1/boats?dataset=eq.${encodeURIComponent(dataset())}&number=eq.${number}`, { method: "PATCH", body: JSON.stringify({ status, details: { ...boat.details, location }, updated_by: by, updated_at: new Date().toISOString() }) });
  await loadBoats();
}
