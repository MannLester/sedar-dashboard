"use server";

import { deliveryComplete, givenSignatures, itemState, onForm, problemValid, signaturesFor, readyToReport, stillToCome, signatureComplete, type DeliveredItem, type Delivery, type DeliveryAnswer, type ItemProblem, type JobForm, type JobPlan, type MaterialForm, type OfficeSignature, type PastSentBack, type RequestSignature, type SentBack, type Signed } from "@/lib/material-request";
import { getAccess } from "@/lib/access";
import { isBoat } from "@/lib/boats";
import { dataset, supabase } from "@/lib/fleet-store";
import { applyDelivery, type DeliveryStock, type StockLine } from "@/lib/delivery-stock";
import { openingInventory, type InventoryReview } from "@/lib/inventory-review";
import { change as changeInventory } from "@/lib/inventory-store";
import { mayAccess, mayEdit, vesselPath } from "@/lib/permissions";
import { personName, signTurn, type SignTurn } from "@/lib/signing";
import { loadSigning, signsForOffice, withTurns } from "@/lib/signing-store";

export type RequisitionItem = {
  sku: string; name: string; quantity: number; unit: string; unitCost?: number; category?: string;
  remarks?: string; current: number; minimum: number; stockRecordId?: string;
};
export type RequisitionLine = { description: string; hours: number; cost?: number; system?: string; serviceType?: string; vendor?: string };
export type RequisitionData = {
  jobForm?: JobForm; jobPlan?: JobPlan; jobReceipt?: Signed; jobVerification?: Signed; jobNote?: Signed; jobApproval?: Signed;
  materialReceipt?: Signed; materialVerification?: Signed; materialApproval?: Signed; delivery?: Delivery; returned?: SentBack; returns?: PastSentBack[]; round?: number; stock?: DeliveryStock; materialForm?: MaterialForm; title: string; system?: string; priority?: string; vendor?: string; justification?: string;
  pmsReference?: string; serviceType?: string; targetDate?: string; category?: string;
  deliveryPort?: string; items?: RequisitionItem[]; scope?: RequisitionLine[];
  requestingOfficer?: string; attachments?: { id: string; name: string }[];
};
export type Requisition = {
  id: number; boat: number; kind: "SJR" | "SR"; status: "Draft" | "Pending Approval" | "Approved" | "Completed";
  data: RequisitionData; requested_by: string; approved_by: string | null; completed_by: string | null;
  created_at: string; approved_at: string | null; completed_at: string | null;
  /** Whose signature is next. Worked out when the request is loaded, never saved. */
  turn?: SignTurn;
};
const key = (kind: "SJR" | "SR", assignedVessel?: string | null) => assignedVessel ? "vessel-requisitions" : kind === "SJR" ? "vessel-maintenance" : "vessel-inventory";
const validString = (value: unknown, max = 250) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const validDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const validMoney = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e9;
function validateSubmission(kind: "SJR" | "SR", data: RequisitionData) {
  if (!validDate(data.targetDate)) throw new Error("A valid required date is needed before submission.");
  if (kind === "SJR" && data.jobForm) {
    const form = data.jobForm, optional = (value: unknown, max: number) => value === undefined || typeof value === "string" && value.length <= max;
    if (!validString(data.system) || !["Routine", "Urgent", "Drydock"].includes(data.priority ?? "") || !validString(data.justification, 2000) || !validDate(form.requestDate) || !validString(form.department) || !validString(form.location) ||
        !validString(form.requesterName) || !optional(form.workSpec, 4000) || !optional(form.remarks, 2000) || !optional(form.suggested, 250) || !signatureComplete(form.signature))
      throw new Error("Complete the department, location, problem, name and Requested by signature.");
  } else if (kind === "SJR") {
    if (!validString(data.system) || !validString(data.vendor) || !validString(data.justification, 2000) ||
        !["Routine", "Urgent", "Drydock"].includes(data.priority ?? "") ||
        !Array.isArray(data.scope) || !data.scope.length || data.scope.length > 20 ||
         !data.scope.every((line) => validString(line.description, 500) && validMoney(line.hours) && (line.cost === undefined || validMoney(line.cost))))
      throw new Error("Complete the job scope, vendor and justification.");
  } else if (data.materialForm) {
    const form = data.materialForm;
    if (!validDate(form.requestDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.requestTime) || !validString(form.department) || !validString(form.addressedTo) || !validString(form.purpose, 2000) || !signatureComplete(form.signature) || !Array.isArray(data.items) || !data.items.length || data.items.length > 30 || !data.items.every(item => validString(item.name) && validString(item.sku,80) && validString(item.unit,40) && Number.isFinite(item.quantity) && item.quantity > 0 && validMoney(item.current) && (item.remarks === undefined || typeof item.remarks === 'string' && item.remarks.length <= 1000))) throw new Error('Complete the requisition fields, requested items, ROB and Requested by signature.');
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
  if (!access || !isBoat(boat) || !mayAccess(access, vesselPath(access, boat, "requisitions")) ||
      (write && (access.id === "local-demo" || !mayEdit(access, key(kind, access.assignedVessel)))))
    throw new Error("You do not have permission to change this vessel's requisitions.");
  return access;
}
export async function loadRequisitions(boat: number): Promise<Requisition[]> {
  const access = await requireAccess(boat, "SJR", false);
  return withTurns(await readRequisitions(boat, access), access.email);
}
async function readRequisitions(boat: number, access: Awaited<ReturnType<typeof requireAccess>>): Promise<Requisition[]> {
  if (process.env.NODE_ENV === "development" && access.id === "local-demo" &&
      (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)) return [];
  return (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}&select=id,boat,kind,status,data,requested_by,approved_by,completed_by,created_at,approved_at,completed_at&order=id.desc`)).json();
}
/** Checks what was typed and returns only what the sender is allowed to set. */
async function checkedData(access: { email: string }, boat: number, kind: "SJR" | "SR", data: RequisitionData, draft: boolean): Promise<RequisitionData> {
  if (!data || !validString(data.title) || (!draft && !validDate(data.targetDate)) || (data.targetDate && !validDate(data.targetDate)) || JSON.stringify(data).length > 250000)
    throw new Error("Enter a title and valid target date.");
  if (data.attachments && (!Array.isArray(data.attachments) || data.attachments.length > 5 ||
      !data.attachments.every((file) => validString(file.name) && typeof file.id === "string" && file.id.startsWith(`${dataset()}/${boat}/requisitions/`))))
    throw new Error("Invalid supporting files.");
  if (data.materialForm) data = { ...data, materialForm: { ...data.materialForm, requestedBy: access.email } };
  data = kind === "SJR" ? { ...data, materialForm: undefined } : { ...data, jobForm: undefined };
  if (data.jobForm) data = { ...data, jobForm: { ...data.jobForm, requestedBy: access.email } };
  // Signatures and deliveries are only ever added by their own actions.
  data = { ...data, jobPlan: undefined, jobReceipt: undefined, jobVerification: undefined, jobNote: undefined, jobApproval: undefined, materialReceipt: undefined, materialVerification: undefined, materialApproval: undefined, delivery: undefined, returned: undefined, returns: undefined, round: undefined, stock: undefined };
  if (!draft) validateSubmission(kind, data);
  if (kind === "SR" && !draft) {
    const stockIds = (data.items ?? []).map((item) => item.stockRecordId).filter(Boolean);
    if (stockIds.length) {
      const records = await (await supabase(`/rest/v1/fleet_records?dataset=eq.${encodeURIComponent(dataset())}&select=id,data`)).json() as { id: string; data: { boat: number; section: string } }[];
      if (stockIds.some((id) => !records.some((row) => row.id === id && row.data.boat === boat && row.data.section === "consumables")))
        throw new Error("A stock item no longer belongs to this vessel.");
    }
  }
  return data;
}
export async function createRequisition(boat: number, kind: "SJR" | "SR", data: RequisitionData, draft = false) {
  if (kind !== "SJR" && kind !== "SR") throw new Error("Invalid requisition type.");
  const access = await requireAccess(boat, kind, true);
  if (kind === "SJR" && !data?.jobForm) throw new Error("Use the Ship Job Requisition Form. Reload the page and try again.");
  data = await checkedData(access, boat, kind, data, draft);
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
  if (selected.data.jobForm && next === "Approved") throw new Error("Repair requests are approved by their signatures.");
  if (selected.data.materialForm && next !== "Pending Approval") throw new Error("Material request verification and approval are handled separately from vessel submission.");
  if ((next === "Pending Approval" && selected.status !== "Draft") || (next === "Approved" && selected.status !== "Pending Approval") || (next === "Completed" && selected.status !== "Approved"))
    throw new Error("This requisition has changed. Reload and try again.");
  if (next === "Pending Approval") validateSubmission(selected.kind, selected.data);
  await supabase("/rest/v1/rpc/advance_vessel_requisition", {
    method: "POST",
    body: JSON.stringify({ p_dataset: dataset(), p_id: id, p_status: next, p_actor: access.email }),
  });
  return loadRequisitions(boat);
}

async function requireInventoryInbox(write = false) {
  const access = await getAccess();
  if (!access || access.assignedVessel || (!access.developer && access.inventoryProfile !== 'inventory-manager') || !mayAccess(access, '/inventory') || (write && !mayEdit(access,'inventory'))) throw new Error('Inventory Manager access required.');
  return access;
}
export async function loadMaterialInbox(): Promise<Requisition[]> {
  const access = await requireInventoryInbox();
  return withTurns(await readInbox(), access.email);
}
async function readInbox(): Promise<Requisition[]> {
  return (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&kind=eq.SR&status=neq.Draft&select=*&order=id.desc`)).json();
}
export type ToSign = { signer: boolean; roles: string[]; rows: Requisition[] };
/** What is waiting for this account's signature, with the roles it holds. Any signed-in account may ask. */
export async function loadToSign(): Promise<ToSign> {
  const access = await getAccess();
  if (!access || access.id === "local-demo") return { signer: false, roles: [], rows: [] };
  const { setup, people } = await loadSigning();
  const roles = setup.roles.filter((role) => people[access.id] && Object.values(setup.holders[role.id] || {}).some((ids) => ids.includes(access.id))).map((role) => role.name);
  const signer = roles.length > 0 || signsForOffice(setup, people[access.id]);
  if (!signer) return { signer, roles, rows: [] };
  const rows = await (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&status=eq.Pending%20Approval&select=*&order=id.asc`)).json() as Requisition[];
  return { signer, roles, rows: rows.map((row) => ({ ...row, turn: signTurn(row, setup, people, access.email) })).filter((row) => row.turn?.mine) };
}
/** The request, if it is this account's turn to sign exactly the version it was shown. */
async function requireTurn(id: number, box: OfficeSignature, round: number) {
  const access = await getAccess();
  if (!access || access.id === "local-demo" || !Number.isSafeInteger(id) || id < 1) throw new Error("Access denied.");
  const { setup, people } = await loadSigning();
  const row = (await (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&id=eq.${id}&select=*`)).json() as Requisition[]).find((item) => item.id === id);
  const turn = row && signTurn(row, setup, people, access.email);
  if (!row || !turn?.mine || turn.key !== box || (row.data.round || 0) !== round) throw new Error("This request has changed. Reload and try again.");
  const query = new URLSearchParams({ dataset: `eq.${dataset()}`, id: `eq.${id}`, kind: `eq.${row.kind}`, status: "eq.Pending Approval", [`data->${box}`]: "is.null", "data->returned": "is.null", "data->>round": round ? `eq.${round}` : "is.null" });
  return { row, turn, query, email: access.email, name: personName(people[access.id]) };
}
export type PlanInput = { doneBy: string; releaseDate: string };
/** Adds this account's signature. The last one approves the request. A repair also takes who does the job and the tentative release date. */
export async function signRequest(id: number, box: OfficeSignature, round: number, signature: RequestSignature, plan?: PlanInput): Promise<void> {
  if (!signatureComplete(signature)) throw new Error("Sign before saving.");
  const { row, turn, query, email, name } = await requireTurn(id, box, round);
  const signed: Signed = { actor: email, name, role: turn.any ? undefined : turn.role, at: new Date().toISOString(), signature };
  const jobPlan = row.data.jobForm && plan ? checkedPlan(plan, row.data.jobPlan, email) : row.data.jobPlan;
  await patchOne(query, { data: { ...row.data, [box]: signed, jobPlan }, ...(box === signaturesFor(row).at(-1)!.key ? { status: "Approved", approved_by: email, approved_at: signed.at } : {}) });
}
function checkedPlan(plan: PlanInput, before: JobPlan | undefined, by: string): JobPlan | undefined {
  const doneBy = typeof plan.doneBy === "string" ? plan.doneBy.trim() : "", releaseDate = plan.releaseDate || "";
  if (doneBy.length > 250 || releaseDate && !validDate(releaseDate)) throw new Error("Check who will do the job and the release date.");
  if (doneBy === (before?.doneBy || "") && releaseDate === (before?.releaseDate || "")) return before;
  return { doneBy, releaseDate, by, at: new Date().toISOString() };
}
/** Dates slip, so the office can move the tentative release date after the last signature. Who does the job stays as it was signed. */
export async function saveReleaseDate(boat: number, id: number, releaseDate: string): Promise<Requisition[]> {
  const access = await requireAccess(boat, "SJR", true);
  const row = (await readRequisitions(boat, access)).find((item) => item.id === id);
  if (access.assignedVessel || !row?.data.jobForm || row.status !== "Approved") throw new Error("This request has changed. Reload and try again.");
  const jobPlan = checkedPlan({ doneBy: row.data.jobPlan?.doneBy || "", releaseDate }, row.data.jobPlan, access.email);
  const query = new URLSearchParams({ dataset: `eq.${dataset()}`, id: `eq.${id}`, boat: `eq.${boat}`, kind: "eq.SJR", status: "eq.Approved", "data->jobPlan->>at": row.data.jobPlan ? `eq.${row.data.jobPlan.at}` : "is.null" });
  await patchOne(query, { data: { ...row.data, jobPlan } });
  return loadRequisitions(boat);
}
/** Returns the request to the boat with a reason. Nobody can sign it until the boat sends it again. */
export async function sendBackRequest(id: number, box: OfficeSignature, round: number, note: string): Promise<void> {
  if (!validString(note, 500)) throw new Error("Write what needs to change.");
  const { row, turn, query, email, name } = await requireTurn(id, box, round);
  const returned: SentBack = { note: note.trim(), by: email, name, role: turn.any ? "" : turn.role, box: turn.label, at: new Date().toISOString() };
  await patchOne(query, { data: { ...row.data, returned } });
}
/** The corrected request. Every signature starts over, because the request is no longer the one that was signed. */
export async function resendRequest(boat: number, id: number, input: RequisitionData): Promise<Requisition[]> {
  const kind = input?.jobForm ? "SJR" : "SR", access = await requireAccess(boat, kind, true);
  const row = (await readRequisitions(boat, access)).find((item) => item.id === id && item.kind === kind), returned = row?.data.returned;
  if (!row || !returned || row.status !== "Pending Approval" || !onForm({ data: input }) || !onForm(row)) throw new Error("This request has changed. Reload and try again.");
  if (access.assignedVessel !== `sedar-${boat}` && row.requested_by !== access.email) throw new Error("Only the sender can correct this request.");
  const data = await checkedData(access, boat, kind, input, false);
  const signed = givenSignatures(row).map(({ label, given }) => ({ box: label, name: given.name || given.actor, at: given.at }));
  const query = new URLSearchParams({ dataset: `eq.${dataset()}`, id: `eq.${id}`, boat: `eq.${boat}`, kind: `eq.${kind}`, status: "eq.Pending Approval", "data->returned->>at": `eq.${returned.at}` });
  await patchOne(query, { data: { ...data, round: (row.data.round || 0) + 1, returns: [...row.data.returns || [], { ...returned, resentAt: new Date().toISOString(), signed }] } });
  return loadRequisitions(boat);
}
/** Saves only if the request is still as we read it, so two people can never overwrite each other. */
async function patchOne(query: URLSearchParams, body: unknown) {
  const saved = await (await supabase(`/rest/v1/vessel_requisitions?${query}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)})).json() as unknown[];
  if (!saved.length) throw new Error('This request has changed. Reload and try again.');
}
const deliveryVersion = (row: Requisition) => row.data.delivery ? `eq.${row.data.delivery.version}` : 'is.null';
async function requireDelivery(boat: number, id: number) {
  const access = await requireAccess(boat,'SR',true);
  if (access.assignedVessel !== `sedar-${boat}` || !Number.isSafeInteger(id) || id < 1) throw new Error('Only the assigned tugboat account can confirm a delivery.');
  const row = (await readRequisitions(boat, access)).find(r=>r.id===id && r.kind==='SR');
  if (!row?.data.materialForm) throw new Error('Request unavailable.');
  const query = new URLSearchParams({dataset:`eq.${dataset()}`,id:`eq.${id}`,boat:`eq.${boat}`,kind:'eq.SR',status:'eq.Approved','data->delivery->>version':deliveryVersion(row)});
  return { access, row, query };
}
export type DeliveryChange = { received?: boolean; photo?: string; problem?: ItemProblem | null };
const withItems = (row: Requisition, items: Record<string, DeliveredItem>) => ({ data: { ...row.data, delivery: { version: (row.data.delivery?.version || 0) + 1, items: { ...row.data.delivery?.items, ...items } } } });
/** The boat ticks one item, adds its photo or writes down a problem. Each item is saved on its own, so a delivery can be checked in parts. */
export async function saveDeliveredItem(boat: number, id: number, index: number, change: DeliveryChange): Promise<Requisition[]> {
  const { access, row, query } = await requireDelivery(boat, id);
  if (row.status !== 'Approved') throw new Error('Every signatory must sign before the delivery can be checked.');
  if (!Number.isInteger(index) || index < 0 || index >= (row.data.items?.length || 0)) throw new Error('Item unavailable.');
  if (['reported', 'closed'].includes(itemState(row, index))) throw new Error('The office already has this item.');
  if (change.problem && !problemValid(change.problem, stillToCome(row, index))) throw new Error('Describe the problem before saving.');
  if (change.photo !== undefined && !(typeof change.photo === 'string' && /^[\w-]+$/.test(change.photo.slice(change.photo.lastIndexOf('/') + 1)) && change.photo.startsWith(`${dataset()}/${boat}/requisitions/delivery-`))) throw new Error('Invalid photo.');
  const before = row.data.delivery?.items[index];
  // An item either arrived in order or has a problem, never both.
  const problem = change.received ? undefined : change.problem === undefined ? before?.problem : change.problem ? { type: change.problem.type, note: change.problem.note.trim(), count: change.problem.count } : undefined;
  const item: DeliveredItem = { received: !problem && (typeof change.received === 'boolean' ? change.received : !!before?.received), photo: change.photo ?? before?.photo, at: new Date().toISOString(), by: access.email, problem, past: before?.past };
  await patchOne(query, withItems(row, { [index]: item }));
  return loadRequisitions(boat);
}
/** Sends every problem the boat wrote down to the office, once the whole delivery has been checked. */
export async function reportDeliveryProblems(boat: number, id: number): Promise<Requisition[]> {
  const { row, query } = await requireDelivery(boat, id);
  if (!readyToReport(row)) throw new Error('Check every item before sending the problems.');
  const reportedAt = new Date().toISOString(), items = row.data.delivery!.items;
  await patchOne(query, withItems(row, Object.fromEntries(Object.keys(items).filter(index => itemState(row, Number(index)) === 'problem').map(index => [index, { ...items[index], reportedAt }]))));
  return loadRequisitions(boat);
}
/** The office answers one problem: send the item again, which the boat then checks afresh, or close it with a reason. */
export async function answerDeliveryProblem(id: number, index: number, action: DeliveryAnswer, note: string): Promise<Requisition[]> {
  const access = await requireInventoryInbox(true);
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isInteger(index) || !['resend', 'close'].includes(action) || typeof note !== 'string' || note.length > 300 || action === 'close' && !note.trim()) throw new Error('Write why this item will not be delivered.');
  const row = (await readInbox()).find(r=>r.id===id);
  if (!row || row.status !== 'Approved' || itemState(row, index) !== 'reported') throw new Error('This request has changed. Reload and try again.');
  const item = row.data.delivery!.items[index], reply = { action, note: note.trim(), at: new Date().toISOString(), by: access.email };
  const next: DeliveredItem = action === 'close' ? { ...item, reply } : { received: false, at: item.at, by: item.by, past: [...item.past || [], { problem: item.problem!, photo: item.photo, reportedAt: item.reportedAt!, reply }] };
  const query = new URLSearchParams({dataset:`eq.${dataset()}`,id:`eq.${id}`,kind:'eq.SR',status:'eq.Approved','data->delivery->>version':deliveryVersion(row)});
  await patchOne(query, withItems(row, { [index]: next }));
  return loadMaterialInbox();
}
export async function completeMaterialRequest(boat: number, id: number): Promise<Requisition[]> {
  const { access, row, query } = await requireDelivery(boat, id);
  if (!deliveryComplete(row)) throw new Error('Every item must arrive with a photo, or be closed by the office, before completing this request.');
  // The request is finished first, so a problem with the stock never holds up the boat.
  const at = new Date().toISOString(), stock: DeliveryStock = { state: 'pending', at, by: access.email };
  const finished = { ...row, status: 'Completed' as const, data: { ...row.data, stock } };
  await patchOne(query, { status: 'Completed', completed_by: access.email, completed_at: at, data: finished.data });
  try { await moveDeliveryStock(finished, access.email, false); } catch { /* Stays pending, and the office is told. */ }
  return loadRequisitions(boat);
}
/** Counts a finished delivery into the stock. Safe to repeat: what was already counted is not counted again. */
async function moveDeliveryStock(row: Requisition, actor: string, asked: boolean) {
  let lines: StockLine[] = [], off = false;
  const result = await changeInventory<InventoryReview>('stock', openingInventory, actor, { type: 'delivery', request: row.id, boat: row.boat }, (state) => {
    off = !asked && state.deliveriesMoveStock === false;
    if (off) return state;
    const moved = applyDelivery(state, row, actor);
    lines = moved.lines;
    return moved.state;
  });
  if (!result.ok) throw new Error(result.error);
  const stock: DeliveryStock = { state: off ? 'off' : 'done', at: new Date().toISOString(), by: actor, ...(off ? {} : { lines }) };
  const query = new URLSearchParams({ dataset: `eq.${dataset()}`, id: `eq.${row.id}`, kind: 'eq.SR', status: 'eq.Completed', 'data->stock->>state': `eq.${row.data.stock!.state}` });
  await patchOne(query, { data: { ...row.data, stock } });
}
/** The office updates the stock for a finished request that was not counted yet. */
export async function updateDeliveryStock(id: number): Promise<Requisition[]> {
  const access = await requireInventoryInbox(true);
  const row = (await readInbox()).find((item) => item.id === id);
  if (!row || row.status !== 'Completed' || !row.data.stock || row.data.stock.state === 'done') throw new Error('This request has changed. Reload and try again.');
  await moveDeliveryStock(row, access.email, true);
  return loadMaterialInbox();
}
