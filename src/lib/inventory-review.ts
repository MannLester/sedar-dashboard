import catalogue from "@/data/inventory-catalogue.json";
export type StockItem = { id: string; name: string; category: string; unit: string; sourceFile?: string; sourceSheet?: string; sourceCell?: string; unitNeedsReview?: boolean };
export type StockMovement = { id: string; item: string; type: 'Opening' | 'Receive' | 'Transfer' | 'Usage' | 'Correction'; quantity: number; from?: string; to?: string; date: string; actor: string; remarks: string; reference: string };
export type StockRequest = { id: string; item: string; location: string; quantity: number; status: 'Pending' | 'Approved' | 'Completed' };
export type InventoryReview = { movements: StockMovement[]; requests: StockRequest[]; allocations?: Record<string, string[]>; minimums?: Record<string, number> };
export const locations = ['Supply room', ...Array.from({ length: 9 }, (_, i) => `Sedar ${i + 1}`)];
export const stockItems: StockItem[] = catalogue;
const date = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
export const initialInventory: InventoryReview = { allocations: Object.fromEntries(locations.map((l,j) => [l, stockItems.filter((_,i) => j === 0 || i < 6).map(i => i.id)])), requests: [], movements: stockItems.flatMap((item, i) => locations.map((location, j) => ({ id: `opening-${i}-${j}`, item: item.id, type: 'Opening' as const, quantity: j > 0 && i >= 6 ? 0 : i === 0 ? (j === 0 ? 20 : j === 1 ? 5 : 0) : j === 0 ? 10 + i * 3 : (i + j) % 7, to: location, date: date(), actor: 'Stock controller', remarks: 'Opening balance', reference: '' }))) };
export function stockBalance(state: InventoryReview, item: string, location: string) {
  return state.movements.filter(m => m.item === item).reduce((sum, m) => sum + (m.to === location ? m.quantity : 0) - (m.from === location ? m.quantity : 0), 0);
}
export function postMovement(state: InventoryReview, movement: Omit<StockMovement, 'id'>): InventoryReview {
  const item = stockItems.find(i => i.id === movement.item);
  if (!item || !Number.isFinite(movement.quantity) || movement.quantity <= 0 || (['pcs', 'pairs', 'reams', 'drums', 'units'].includes(item.unit) && !Number.isInteger(movement.quantity))) throw Error('Enter a positive quantity in the item’s unit. Packaged items require whole quantities.');
  if (!movement.date || movement.date > date() || !movement.actor.trim()) throw Error('Enter a valid date and recorded-by name.');
  if ((!movement.to && !movement.from) || (movement.to && !locations.includes(movement.to)) || (movement.from && !locations.includes(movement.from)) || movement.from === movement.to) throw Error('Choose valid, different stock locations.');
  if (movement.from && stockBalance(state, item.id, movement.from) < movement.quantity) throw Error('Not enough stock at the source location.');
  const allocations = { ...state.allocations };
  if (movement.to) allocations[movement.to] = [...new Set([...allocatedItems(state, movement.to), movement.item])];
  return { ...state, allocations, movements: [...state.movements, { ...movement, id: crypto.randomUUID() }] };
}

export function allocatedItems(state: InventoryReview, location: string): string[] {
  return [...new Set([...(state.allocations?.[location] ?? []), ...state.movements.filter(m => (m.to === location || m.from === location) && m.quantity > 0).map(m => m.item)])];
}

export function monthlyStock(state: InventoryReview, item: string, location: string, month: string) {
  const relevant = state.movements.filter(m => m.item === item && (location === 'All locations' || m.from === location || m.to === location));
  const sign = (m: StockMovement) => (m.to && (location === 'All locations' || m.to === location) ? m.quantity : 0) - (m.from && (location === 'All locations' || m.from === location) ? m.quantity : 0);
  const opening = relevant.filter(m => m.date.slice(0,7) < month || m.type === 'Opening' && m.date.slice(0,7) === month).reduce((n,m) => n + sign(m), 0);
  const rows = relevant.filter(m => m.date.slice(0,7) === month && m.type !== 'Opening');
  const incoming = rows.filter(m => m.to && (location === 'All locations' || m.to === location)).reduce((n,m) => n + m.quantity, 0);
  const outgoing = rows.filter(m => m.from && (location === 'All locations' || m.from === location)).reduce((n,m) => n + m.quantity, 0);
  const last = [...rows].sort((a,b) => b.date.localeCompare(a.date) || relevant.indexOf(b)-relevant.indexOf(a))[0];
  return { opening, incoming, outgoing, balance: opening + incoming - outgoing, last };
}
