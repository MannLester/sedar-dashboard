import type { Requisition } from '@/app/requisition-actions';
export type RequestSignature = number[][][];
export type MaterialForm = { requestDate: string; requestTime: string; department: string; addressedTo: string; purpose: string; requestedBy: string; signature: RequestSignature };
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
export type OfficeSignature = typeof officeSignatures[number]['key'];
export type Signed = { actor: string; name?: string; at: string; signature: RequestSignature };
/** What the boat recorded for one requested item when the delivery came. */
export type DeliveredItem = { received: boolean; photo?: string; at: string; by: string };
export type Delivery = { version: number; items: Record<string, DeliveredItem> };

/** The signature the office still has to give, or undefined once every signatory has signed. */
export function nextSignature(row: Requisition) {
  if (!row.data.materialForm || row.status !== 'Pending Approval') return undefined;
  return officeSignatures.find(step => !row.data[step.key]);
}
export const itemDelivered = (row: Requisition, index: number) => { const item = row.data.delivery?.items[index]; return !!item?.received && !!item.photo; };
export const deliveredCount = (row: Requisition) => (row.data.items || []).filter((_, index) => itemDelivered(row, index)).length;
/** A request can only be completed when it is approved and every item is ticked and has a photo. */
export const deliveryComplete = (row: Requisition) => row.status === 'Approved' && !!row.data.items?.length && deliveredCount(row) === row.data.items.length;

export const materialRequestStatuses = ['Draft','Submitted','Received','Verified','Approved','Completed'] as const;
export function materialRequestStatus(row: Requisition): typeof materialRequestStatuses[number] {
  if (row.status === 'Draft') return 'Draft';
  if (row.status === 'Completed') return 'Completed';
  if (row.status === 'Approved') return 'Approved';
  return row.data.materialVerification ? 'Verified' : row.data.materialReceipt ? 'Received' : 'Submitted';
}
export function matchesMaterialRequest(row: Requisition, filters: { query?: string; status?: string; vessel?: string; from?: string; to?: string }) {
  const day = new Date(row.created_at).toLocaleDateString('en-CA',{timeZone:'Asia/Manila'});
  const text = [`SR-${row.id}`,`SR-${new Date(row.created_at).getFullYear()}-${String(row.id).padStart(3,'0')}`,`Sedar ${row.boat}`, row.requested_by, row.data.title, row.data.materialForm?.purpose, row.data.materialForm?.department, row.data.materialForm?.addressedTo,...(row.data.items || []).flatMap(i=>[i.name,i.sku,i.remarks])].join(' ').toLowerCase();
  return (!filters.query || text.includes(filters.query.trim().toLowerCase())) && (!filters.status || filters.status === 'All' || materialRequestStatus(row) === filters.status) && (!filters.vessel || String(row.boat) === filters.vessel) && (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
}
