"use server";

import { getAccess } from "@/lib/access";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayAccess, mayEdit, vesselPath } from "@/lib/permissions";

export type RequisitionItem = {
  sku: string; name: string; quantity: number; unit: string; unitCost?: number; category?: string;
  current: number; minimum: number; stockRecordId?: string;
};
export type RequisitionLine = { description: string; hours: number; cost?: number; system?: string; serviceType?: string; vendor?: string };
export type RequisitionData = {
  title: string; system?: string; priority?: string; vendor?: string; justification?: string;
  pmsReference?: string; serviceType?: string; targetDate?: string; category?: string;
  deliveryPort?: string; items?: RequisitionItem[]; scope?: RequisitionLine[];
  requestingOfficer?: string; attachments?: { id: string; name: string }[];
};
export type Requisition = {
  id: number; boat: number; kind: "SJR" | "SR"; status: "Draft" | "Pending Approval" | "Approved" | "Completed";
  data: RequisitionData; requested_by: string; approved_by: string | null; completed_by: string | null;
  created_at: string; approved_at: string | null; completed_at: string | null;
};
const key = (kind: "SJR" | "SR", assignedVessel?: string | null) => assignedVessel ? "vessel-requisitions" : kind === "SJR" ? "vessel-maintenance" : "vessel-inventory";
const validString = (value: unknown, max = 250) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const validDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const validMoney = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e9;
function validateSubmission(kind: "SJR" | "SR", data: RequisitionData) {
  if (!validDate(data.targetDate)) throw new Error("A valid required date is needed before submission.");
  if (kind === "SJR") {
    if (!validString(data.system) || !validString(data.vendor) || !validString(data.justification, 2000) ||
        !["Routine", "Urgent", "Drydock"].includes(data.priority ?? "") ||
        !Array.isArray(data.scope) || !data.scope.length || data.scope.length > 20 ||
         !data.scope.every((line) => validString(line.description, 500) && validMoney(line.hours) && (line.cost === undefined || validMoney(line.cost))))
      throw new Error("Complete the job scope, vendor and justification.");
  } else if (!validString(data.category) || !validString(data.deliveryPort) ||
      !Array.isArray(data.items) || !data.items.length || data.items.length > 30 ||
      !data.items.every((item) => validString(item.sku, 80) && validString(item.name) && validString(item.unit, 40) &&
        Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100000 &&
         (item.unitCost === undefined || validMoney(item.unitCost)) && validMoney(item.current) && validMoney(item.minimum)) ||
      new Set(data.items.map((item) => item.sku)).size !== data.items.length)
    throw new Error("Complete the requested items with unique SKUs and valid quantities.");
}
async function requireAccess(boat: number, kind: "SJR" | "SR", write: boolean) {
  const access = await getAccess();
  if (!access || !Number.isInteger(boat) || boat < 1 || boat > 9 || !mayAccess(access, vesselPath(access, boat, "requisitions")) ||
      (write && (access.id === "local-demo" || !mayEdit(access, key(kind, access.assignedVessel)))))
    throw new Error("You do not have permission to change this vessel's requisitions.");
  return access;
}
export async function loadRequisitions(boat: number): Promise<Requisition[]> {
  const access = await requireAccess(boat, "SJR", false);
  if (process.env.NODE_ENV === "development" && access.id === "local-demo" &&
      (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)) return [];
  return (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}&select=id,boat,kind,status,data,requested_by,approved_by,completed_by,created_at,approved_at,completed_at&order=id.desc`)).json();
}
export async function createRequisition(boat: number, kind: "SJR" | "SR", data: RequisitionData, draft = false) {
  if (kind !== "SJR" && kind !== "SR") throw new Error("Invalid requisition type.");
  const access = await requireAccess(boat, kind, true);
  if (!data || !validString(data.title) || (!draft && !validDate(data.targetDate)) || (data.targetDate && !validDate(data.targetDate)) || JSON.stringify(data).length > 40000)
    throw new Error("Enter a title and valid target date.");
  if (data.attachments && (!Array.isArray(data.attachments) || data.attachments.length > 5 ||
      !data.attachments.every((file) => validString(file.name) && typeof file.id === "string" && file.id.startsWith(`${dataset()}/${boat}/requisitions/`))))
    throw new Error("Invalid supporting files.");
  if (!draft) validateSubmission(kind, data);
  if (kind === "SR" && !draft) {
    const stockIds = (data.items ?? []).map((item) => item.stockRecordId).filter(Boolean);
    if (stockIds.length) {
      const records = await (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&select=id,data`)).json() as { id: string; data: { boat: number; section: string } }[];
      if (stockIds.some((id) => !records.some((row) => row.id === id && row.data.boat === boat && row.data.section === "consumables")))
        throw new Error("A stock item no longer belongs to this vessel.");
    }
  }
  await supabase("/rest/v1/vessel_requisitions", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ dataset: dataset(), boat, kind, status: draft ? "Draft" : "Pending Approval", data, requested_by: access.email }),
  });
  return loadRequisitions(boat);
}
export async function advanceRequisition(boat: number, id: number, next: "Pending Approval" | "Approved" | "Completed") {
  if (!Number.isSafeInteger(id) || id < 1 || !["Pending Approval", "Approved", "Completed"].includes(next)) throw new Error("Invalid requisition.");
  const access = await getAccess();
  if (!access || !mayAccess(access, vesselPath(access, boat, "requisitions")) || access.id === "local-demo") throw new Error("Access denied.");
  const requisitions = await loadRequisitions(boat);
  const selected = requisitions.find((row) => row.id === id);
  if (!selected || !mayEdit(access, key(selected.kind, access.assignedVessel))) throw new Error("Requisition unavailable or read-only.");
  if ((next === "Pending Approval" && selected.status !== "Draft") || (next === "Approved" && selected.status !== "Pending Approval") || (next === "Completed" && selected.status !== "Approved"))
    throw new Error("This requisition has changed. Reload and try again.");
  if (next === "Pending Approval") validateSubmission(selected.kind, selected.data);
  await supabase("/rest/v1/rpc/advance_vessel_requisition", {
    method: "POST",
    body: JSON.stringify({ p_dataset: dataset(), p_id: id, p_status: next, p_actor: access.email }),
  });
  return loadRequisitions(boat);
}
