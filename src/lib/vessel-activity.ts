import type { Requisition } from "@/app/requisition-actions";
import { describeStockEvent, stockHistory, stockItems, type InventoryReview } from "./inventory-review";
import { givenSignatures } from "./material-request";
import { engineForMeterRow, type RecordItem } from "./mock";

export type VesselActivity = { id: string; at: string; text: string; subject: string; by: string; section: "documents" | "crew" | "parts" | "drills" | "oil" | "dispatch" | "consumables" | "requisitions" };
type EngineEvent = { id: string; kind: string; at: string; actor?: string; record: { interval?: string; engineId?: string; preparedBy?: string; verifiedBy?: string; signoff?: { verifiedBy?: string } } };

/** What a save did to a document, crew or drill record, worked out on the server from the before and after. */
export function describeRecordChange(old: RecordItem | undefined, next: RecordItem): string | null {
  if (!["documents", "crew", "drills", "oil"].includes(next.section)) return null;
  if (next.section === "oil") return !old ? "Oil sample recorded" : old.oil?.result === "waiting" && next.oil?.result !== "waiting" ? "Oil result recorded" : "Oil test updated";
  if (!old) return next.section === "drills" ? "Safety drill recorded" : next.section === "crew" ? "Crew member added" : "Document added";
  if (old.boat !== next.boat) return `Moved to Sedar ${next.boat}`;
  if ((next.attachments?.length || 0) > (old.attachments?.length || 0)) return "New copy uploaded";
  if (next.renewal && !old.renewal) return "Renewal started";
  return null;
}

const engineNames: Record<string, string> = { "ME-PORT": "Port main engine", "ME-STBD": "Starboard main engine", "AUX-1": "Generator 1", "AUX-2": "Generator 2", "AUX-3": "Generator 3" };

/** Everything that really happened on one boat, newest first. Nothing is shown without a recorded time. */
export function vesselActivity(boat: number, source: { records?: RecordItem[]; engine?: EngineEvent[]; requisitions?: Requisition[]; stock?: InventoryReview }, limit = 8): VesselActivity[] {
  const location = `Sedar ${boat}`;
  const list: VesselActivity[] = [];
  for (const record of source.records || []) {
    if (record.boat !== boat || !["documents", "crew", "drills", "oil", "dispatch"].includes(record.section)) continue;
    const section = record.section as "documents" | "crew" | "drills" | "oil" | "dispatch";
    if (record.lastChange) list.push({ id: `record-${record.id}`, ...record.lastChange, subject: record.name, section });
    else if (record.drill) list.push({ id: `record-${record.id}`, at: record.drill.conductedAt, text: "Safety drill recorded", subject: record.name, by: record.drill.officer, section });
    else if (record.oil) list.push({ id: `record-${record.id}`, at: `${record.oil.resultDate || record.oil.taken}T10:00`, text: record.oil.resultDate ? "Oil result recorded" : "Oil sample recorded", subject: record.name, by: record.oil.by, section });
    else if (record.dispatch && (record.dispatch.finished || record.dispatch.started)) list.push({ id: `record-${record.id}`, at: record.dispatch.finished || record.dispatch.started!, text: record.dispatch.finished ? "Job finished" : "Job started", subject: record.name, by: record.dispatch.loggedBy, section });
  }
  for (const event of source.engine || []) list.push({
    id: `engine-${event.id}`, at: event.at, section: "parts", by: event.record.verifiedBy || event.record.signoff?.verifiedBy || event.record.preparedBy || event.actor || "",
    text: event.kind === "pms" ? "Maintenance checklist signed" : "Daily engine log signed",
    subject: event.kind === "pms" ? `${engineNames[event.record.engineId || ""] || "Engine"} · ${Number((event.record.interval || "").replace("H", "")).toLocaleString()}-hour routine` : "All engines",
  });
  for (const row of source.requisitions || []) {
    if (row.boat !== boat || row.status === "Draft") continue;
    const repair = row.kind === "SJR", subject = `${row.data.materialForm?.purpose || row.data.title} · ${row.kind}-${row.id}`;
    const add = (step: string, at: string | null | undefined, text: string, by: string | null) => { if (at) list.push({ id: `${row.kind}-${row.id}-${step}`, at, text, subject, by: by || "", section: "requisitions" }); };
    add("sent", row.created_at, repair ? "Repair request sent" : "Material request sent", row.requested_by);
    add("received", row.data.materialReceipt?.at, "Office received the request", row.data.materialReceipt?.name || row.data.materialReceipt?.actor || "");
    add("verified", row.data.materialVerification?.at, "Request verified", row.data.materialVerification?.name || row.data.materialVerification?.actor || "");
    if (row.data.jobForm) for (const { key, done, given } of givenSignatures(row).slice(0, 3)) add(key, given.at, done === "Received" ? "Office received the request" : `Request ${done.toLowerCase()}`, given.name || given.actor);
    add("approved", row.approved_at, "Request approved", (row.data.materialApproval || row.data.jobApproval)?.name || row.approved_by);
    for (const back of [...(row.data.returns || []), ...(row.data.returned ? [row.data.returned] : [])]) add(`back-${back.at}`, back.at, "Request sent back", back.name);
    for (const back of row.data.returns || []) add(`again-${back.resentAt}`, back.resentAt, "Request corrected and sent again", row.requested_by);
    const checks = Object.values(row.data.delivery?.items || {}).flatMap((item) => [...(item.past || []), ...(item.reportedAt ? [{ reportedAt: item.reportedAt, reply: item.reply }] : [])]);
    for (const at of new Set(checks.map((check) => check.reportedAt))) add(`problem-${at}`, at, "Delivery problem reported", row.requested_by);
    for (const reply of checks.flatMap((check) => check.reply || [])) add(`reply-${reply.at}`, reply.at, "Office answered a delivery problem", reply.by);
    add("completed", row.completed_at, repair ? "Repair completed" : "Items arrived onboard", row.completed_by);
  }
  if (source.stock) for (const item of stockItems) for (const event of stockHistory(source.stock, item.id, location)) if (event.at) {
    const { title, detail } = describeStockEvent(event, location, item.unit);
    list.push({ id: `stock-${event.id}`, at: event.at, text: event.kind === "minimum" ? `${title}: ${detail}` : title, subject: item.name, by: event.actor, section: "consumables" });
  }
  return list.filter((entry) => Number.isFinite(Date.parse(entry.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

/** Engines first in the order crews know them, for the running-hours panel. */
export const engineRows = (records: RecordItem[], boat: number) => records.filter((record) => record.boat === boat && record.section === "parts" && engineForMeterRow(record.id));
