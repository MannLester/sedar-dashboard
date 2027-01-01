"use server";
import { getAccess } from "@/lib/access";
import { placeBoat, readBoats } from "@/lib/boat-store";
import { boatList, boatStatus, isBoat, type Boat } from "@/lib/boats";
import { boatJobs, moveDispatch, newDispatch, type DispatchInput, type DispatchRecord } from "@/lib/dispatch";
import { dataset, supabase } from "@/lib/fleet-store";
import type { RecordItem } from "@/lib/mock";
import { mayDispatch, mayReportJob } from "@/lib/permissions";
import { loadFleet, type FleetRow } from "./fleet-actions";

export type JobSaved = { rows: FleetRow[]; boats: Boat[]; error?: undefined } | { error: string };
async function jobs(boat: number) {
  return (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&data->>section=eq.dispatch&data->>boat=eq.${boat}&select=id,data,revision`)).json() as Promise<{ id: string; data: RecordItem; revision: number }[]>;
}
async function save(record: DispatchRecord, revision: number, text: string, by: string) {
  const data = { ...record, lastChange: { text, at: new Date().toISOString(), by } };
  await supabase("/rest/v1/rpc/save_fleet_batch", { method: "POST", body: JSON.stringify({ p_dataset: dataset(), changes: [{ id: record.id, data, revision }] }) });
}
const failed = "Not saved. Check the connection and try again.";
const plain = (cause: unknown) => cause instanceof Error ? cause.message : failed;
/** The boat follows its job. If only this part fails the job itself is kept, and the status can be set by hand. */
async function follow(boat: number, status: Boat["status"], place: string, by: string): Promise<JobSaved> {
  try { await placeBoat(boat, status, place, by); } catch { return { error: "The job was saved, but the boat's status was not updated. Set it in Edit Specs." }; }
  return done();
}
const done = async (): Promise<JobSaved> => ({ rows: await loadFleet(), boats: boatList() });

export async function logDispatch(boat: number, input: DispatchInput): Promise<JobSaved> {
  const access = await getAccess();
  if (!access || access.id === "local-demo" || !mayDispatch(access) || !isBoat(boat)) return { error: "You have read-only access." };
  let record: DispatchRecord;
  try { record = newDispatch(input, boat, crypto.randomUUID(), access.email); } catch (cause) { return { error: plain(cause) }; }
  try {
    if (!await readBoats()) return { error: failed };
    if (input.now) {
      if (boatStatus(boat) === "In dry dock") return { error: `Sedar ${boat} is in dry dock. Change its status in Edit Specs first, or plan the job for later.` };
      const running = boatJobs((await jobs(boat)).map((row) => row.data), boat).running;
      if (running) return { error: `Sedar ${boat} is still on “${running.name}”. Finish that job first, or plan this one for later.` };
    }
    await save(record, 0, input.now ? "Job started" : "Job planned", access.email);
    return input.now ? await follow(boat, "On a job", record.dispatch.destination, access.email) : await done();
  } catch { return { error: failed }; }
}
/** The office, or the boat itself, starts or finishes a job. Only the office cancels one. */
export async function moveJob(boat: number, id: string, step: "start" | "finish" | "cancel", place = ""): Promise<JobSaved> {
  const access = await getAccess();
  if (!access || access.id === "local-demo" || !isBoat(boat) || !["start", "finish", "cancel"].includes(step) || typeof place !== "string" || !(mayDispatch(access) || step !== "cancel" && mayReportJob(access, boat))) return { error: "You have read-only access." };
  try {
    const rows = await jobs(boat), row = rows.find((item) => item.id === id), running = boatJobs(rows.map((item) => item.data), boat).running;
    if (!row?.data.dispatch) return { error: "This job is no longer here." };
    if (step === "start" && boatStatus(boat) === "In dry dock") return { error: `Sedar ${boat} is in dry dock. The office must change its status first.` };
    if (step === "start" && running) return { error: `Finish “${running.name}” first.` };
    let next: DispatchRecord;
    try { next = moveDispatch(row.data as DispatchRecord, step, place); } catch (cause) { return { error: plain(cause) }; }
    await save(next, row.revision, { start: "Job started", finish: "Job finished", cancel: "Job cancelled" }[step], access.email);
    if (step === "cancel") return await done();
    return await follow(boat, step === "start" ? "On a job" : boatStatus(boat) === "On a job" ? "Available" : boatStatus(boat), next.dispatch.endedAt || next.dispatch.destination, access.email);
  } catch { return { error: failed }; }
}
