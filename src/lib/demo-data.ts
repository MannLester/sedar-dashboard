import "server-only";
import { boats } from "./boats";
import { dataset, supabase } from "./fleet-store";
import { fillMinimums, openBoatStock, openingInventory } from "./inventory-review";
import { change } from "./inventory-store";
import type { RecordItem } from "./mock";
import { sampleRecords } from "./sample-data";
import { initialSuppliers, refreshStartingSuppliers } from "./suppliers";

type Row = { id: string; data: RecordItem; revision: number };
/** Remembers that the starting records were added, or taken out for real use, so they are never added twice or brought back by themselves. */
const marker = "setup:starting-records";
export const isSetup = (row: { id: string }) => row.id === marker;
const note = (on: boolean): RecordItem => ({ id: marker, boat: 0, section: "setup", name: "Starting records", detail: on ? "on" : "off", history: [] });
export const startingRecordsOn = (rows: Row[]) => rows.find(isSetup)?.data.detail === "on";

export async function fleetRows(): Promise<Row[]> {
  return (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&select=id,data,revision&order=id`)).json();
}
async function save(changes: Row[]) {
  await supabase("/rest/v1/rpc/save_fleet_batch", { method: "POST", body: JSON.stringify({ p_dataset: dataset(), changes }) });
}
/** Gives these boats everything a working boat has, wherever that part is still empty. Running it again adds nothing. */
export async function fillBoats(numbers: number[], rows: Row[]) {
  const stock = await change("stock", openingInventory, "system", { type: "starting-stock", boats: numbers }, (state) => fillMinimums(numbers.reduce((next, boat) => openBoatStock(next, boat, "system"), state)));
  if (!stock.ok) throw new Error(stock.error);
  const existing = rows.map((row) => row.data), added = numbers.flatMap((boat) => sampleRecords(boat, existing)).map((data) => ({ id: data.id, data, revision: 0 }));
  const seen = rows.find(isSetup);
  await save([...added, ...(seen?.data.detail === "on" ? [] : [{ id: marker, data: note(true), revision: seen?.revision || 0 }])]);
}
/** The first time the demo is opened it fills itself. If two people arrive together, one of them does it and both see the result. */
export async function readyRows(): Promise<Row[]> {
  const rows = await fleetRows();
  if (dataset() !== "demo" || rows.some(isSetup)) return rows;
  try {
    const suppliers = await change("suppliers", () => initialSuppliers, "system", { type: "starting-suppliers" }, refreshStartingSuppliers);
    if (!suppliers.ok) throw new Error(suppliers.error);
    await fillBoats([...boats], rows);
  } catch { /* Someone else just did it, or it is tried again on the next visit. */ }
  return fleetRows();
}
/** Takes out the starting records nobody has saved over, for when the real ones are entered. */
export async function clearStartingRecords() {
  const rows = await fleetRows(), seen = rows.find(isSetup);
  await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&data->>sample=eq.true`, { method: "DELETE" });
  await save([{ id: marker, data: note(false), revision: seen?.revision || 0 }]);
}
