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
