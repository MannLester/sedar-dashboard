import type { Requisition } from '@/app/requisition-actions';
export type RequestSignature = number[][][];
export type MaterialForm = { requestDate: string; requestTime: string; department: string; addressedTo: string; purpose: string; requestedBy: string; signature: RequestSignature };
/** Ship Job Requisition Form SM-024. The problem itself is the request's title and justification, and photos are its attachments. */
export type JobForm = { requestDate: string; department: string; location: string; workSpec?: string; remarks?: string; suggested?: string; requesterName: string; requestedBy: string; signature: RequestSignature };
/** What the office fills in while signing: who does the job, and the tentative date of release. */
export type JobPlan = { doneBy: string; releaseDate: string; by: string; at: string };
export function signatureComplete(strokes: RequestSignature) {
  if (!Array.isArray(strokes) || strokes.length > 100 || strokes.some(s => !Array.isArray(s) || s.length > 2000 || s.some(p => !Array.isArray(p) || p.length !== 2 || p.some(n => !Number.isFinite(n)) || p[0] < 0 || p[0] > 400 || p[1] < 0 || p[1] > 140))) return false;
  return strokes.reduce((total, stroke) => total + stroke.slice(1).reduce((distance, p, i) => distance + Math.hypot(p[0] - stroke[i][0], p[1] - stroke[i][1]), 0), 0) >= 20;
}

/** The office signatures on form SM-023, in the order they are given. The last one approves the request. */
export const officeSignatures = [
  { key: 'materialReceipt', label: 'Received by', done: 'Received' },
  { key: 'materialVerification', label: 'Verified by', done: 'Verified' },
  { key: 'materialApproval', label: 'Approved by', done: 'Approved' },
] as const;
/** The office signatures on form SM-024. */
export const jobSignatures = [
  { key: 'jobReceipt', label: 'Received by', done: 'Received' },
  { key: 'jobVerification', label: 'Verified by', done: 'Verified' },
  { key: 'jobNote', label: 'Noted by', done: 'Noted' },
  { key: 'jobApproval', label: 'Approved for payment by', done: 'Approved' },
] as const;
export type OfficeSignature = typeof officeSignatures[number]['key'] | typeof jobSignatures[number]['key'];
export type SignatureBox = { key: OfficeSignature; label: string; done: string };
export const signaturesFor = (row: Pick<Requisition, 'data'>): readonly SignatureBox[] => row.data.jobForm ? jobSignatures : officeSignatures;
export const givenSignatures = (row: Pick<Requisition, 'data'>) => signaturesFor(row).flatMap(box => { const given = row.data[box.key]; return given ? [{ ...box, given }] : []; });
/** True for requests on an official form, which the office signs box by box. */
export const onForm = (row: Pick<Requisition, 'data'>) => !!(row.data.materialForm || row.data.jobForm);
/** The whole "Description of Problems", without repeating a title that is only its first words. */
export const jobProblem = (data: Requisition['data']) => { const title = data.title.trim(), more = (data.justification || '').trim(); return more.startsWith(title) ? more : more ? `${title}. ${more}` : title; };
export type Signed = { actor: string; name?: string; role?: string; at: string; signature: RequestSignature };
/** Why a signatory sent the request back. Once the boat sends it again this moves to the history, with who had signed. */
export type SentBack = { note: string; by: string; name: string; role: string; box: string; at: string };
export type PastSentBack = SentBack & { resentAt: string; signed: { box: string; name: string; at: string }[] };
export const problemTypes = ['missing','count','broken','wrong'] as const;
export type ProblemType = typeof problemTypes[number];
export type ItemProblem = { type: ProblemType; count?: number; note: string };
export type DeliveryAnswer = 'resend' | 'close';
export type OfficeReply = { action: DeliveryAnswer; note: string; at: string; by: string };
/** What the boat recorded for one requested item when the delivery came. `past` keeps each problem that was sent again. */
export type DeliveredItem = { received: boolean; photo?: string; at: string; by: string; problem?: ItemProblem; reportedAt?: string; reply?: OfficeReply; past?: { problem: ItemProblem; photo?: string; reportedAt: string; reply: OfficeReply }[] };
export type Delivery = { version: number; items: Record<string, DeliveredItem> };

/** The signature the office still has to give, or undefined once every signatory has signed. */
export function nextSignature(row: Requisition) {
  if (!onForm(row) || row.status !== 'Pending Approval' || row.data.returned) return undefined;
  return signaturesFor(row).find(step => !row.data[step.key]);
}
export function problemValid(problem: ItemProblem, quantity: number) {
  return !!problem && problemTypes.includes(problem.type) && typeof problem.note === 'string' && !!problem.note.trim() && problem.note.length <= 300
    && (problem.type === 'count' ? Number.isFinite(problem.count) && problem.count! > 0 && problem.count !== quantity : problem.count === undefined);
}
/** unchecked: still to do. problem: written down, not sent. reported: with the office. closed: the office will not deliver it. */
export function itemState(row: Requisition, index: number): 'unchecked' | 'arrived' | 'problem' | 'reported' | 'closed' {
  const item = row.data.delivery?.items[index];
  if (item?.reply?.action === 'close') return 'closed';
  if (item?.problem) return item.reportedAt ? 'reported' : item.photo || item.problem.type === 'missing' ? 'problem' : 'unchecked';
  return item?.received && item.photo ? 'arrived' : 'unchecked';
}
const states = (row: Requisition) => (row.data.items || []).map((_, index) => itemState(row, index));
export const checkedCount = (row: Requisition) => states(row).filter(state => state !== 'unchecked').length;
/** Problems go to the office together, once the whole delivery has been checked. */
export const readyToReport = (row: Requisition) => row.status === 'Approved' && states(row).includes('problem') && !states(row).includes('unchecked');
export const problemReported = (row: Requisition) => row.status === 'Approved' && states(row).includes('reported');
/** False while there is nothing left for the boat to do until the office answers. */
export const deliveryNeedsBoat = (row: Requisition) => row.status === 'Approved' && !!row.data.materialForm && (!problemReported(row) || states(row).some(state => state === 'unchecked' || state === 'problem'));
/** How many are still expected: what was asked for, less what came in earlier rounds with a wrong count. */
export const stillToCome = (row: Requisition, index: number) => Math.max(0, (row.data.items?.[index]?.quantity || 0) - (row.data.delivery?.items[index]?.past || []).reduce((total, round) => total + (round.problem.type === 'count' ? round.problem.count || 0 : 0), 0));
/** How many usable ones reached the boat in all. Broken and wrong items are not counted. */
export function deliveredAmount(row: Requisition, index: number) {
  const item = row.data.delivery?.items[index], state = itemState(row, index);
  const earlier = (item?.past || []).reduce((total, round) => total + (round.problem.type === 'count' ? round.problem.count || 0 : 0), 0);
  return earlier + (state === 'arrived' ? stillToCome(row, index) : state === 'closed' && item?.problem?.type === 'count' ? item.problem.count || 0 : 0);
}
/** A finished request whose stock could not be updated. The office can run it again safely. */
export const stockWaiting = (row: Requisition) => row.status === 'Completed' && row.data.stock?.state === 'pending';
export const itemDelivered = (row: Requisition, index: number) => itemState(row, index) === 'arrived';
export const deliveredCount = (row: Requisition) => (row.data.items || []).filter((_, index) => itemDelivered(row, index)).length;
/** A request can only be completed when it is approved and every item has arrived with a photo or was closed by the office. */
export const deliveryComplete = (row: Requisition) => row.status === 'Approved' && !!row.data.items?.length && states(row).every(state => state === 'arrived' || state === 'closed');

export const materialRequestStatuses = ['Draft','Sent back','Submitted','Received','Verified','Approved','Problem reported','Completed'] as const;
export function materialRequestStatus(row: Requisition): typeof materialRequestStatuses[number] {
  if (row.status === 'Draft') return 'Draft';
  if (row.status === 'Completed') return 'Completed';
  if (row.status === 'Approved') return problemReported(row) ? 'Problem reported' : 'Approved';
  if (row.data.returned) return 'Sent back';
  return row.data.materialVerification ? 'Verified' : row.data.materialReceipt ? 'Received' : 'Submitted';
}
export const repairStatuses = ['Draft','Sent back','Submitted','Received','Verified','Noted','Approved','Completed'] as const;
/** The status shown for any request. Repairs sent before form SM-024 was used keep their own single approval. */
export function requestStatus(row: Requisition): string {
  if (row.kind === 'SR') return materialRequestStatus(row);
  if (row.status !== 'Pending Approval') return row.status;
  return row.data.returned ? 'Sent back' : givenSignatures(row).at(-1)?.done || 'Submitted';
}
export function matchesMaterialRequest(row: Requisition, filters: { query?: string; status?: string; vessel?: string; from?: string; to?: string }) {
  const day = new Date(row.created_at).toLocaleDateString('en-CA',{timeZone:'Asia/Manila'});
  const text = [`SR-${row.id}`,`SR-${new Date(row.created_at).getFullYear()}-${String(row.id).padStart(3,'0')}`,`Sedar ${row.boat}`, row.requested_by, row.data.title, row.data.materialForm?.purpose, row.data.materialForm?.department, row.data.materialForm?.addressedTo,...(row.data.items || []).flatMap(i=>[i.name,i.sku,i.remarks])].join(' ').toLowerCase();
  return (!filters.query || text.includes(filters.query.trim().toLowerCase())) && (!filters.status || filters.status === 'All' || materialRequestStatus(row) === filters.status) && (!filters.vessel || String(row.boat) === filters.vessel) && (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
}
