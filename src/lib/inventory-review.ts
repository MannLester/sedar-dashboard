import { locations } from "./boats";
import catalogue from "@/data/inventory-catalogue.json";
export type StockItem = { id: string; name: string; category: string; unit: string; sourceFile?: string; sourceSheet?: string; sourceCell?: string; unitNeedsReview?: boolean };
export type StockRowSnapshot = { date: string; details: string; incoming: number; outgoing: number; balance?: number; remarks: string; reference: string };
export type StockMovement = { id: string; item: string; type: 'Opening' | 'Receive' | 'Transfer' | 'Usage' | 'Correction' | 'Stock card'; card?: { location: string; details: string; incoming: number; outgoing: number }; quantity: number; createdAt?: string; createdSnapshots?: Record<string, StockRowSnapshot>; from?: string; to?: string; date: string; actor: string; remarks: string; reference: string; edits?: { previous: Omit<StockMovement, 'edits'>; actor: string; reason: string; at: string; snapshots?: Record<string, { before: StockRowSnapshot; after: StockRowSnapshot }> }[] };
export type StockRequest = { id: string; item: string; location: string; quantity: number; status: 'Pending' | 'Approved' | 'Completed' };
/** One change to the reorder minimum of an item at one location. Undefined means no minimum. */
export type MinimumEdit = { id: string; item: string; location: string; from?: number; to?: number; actor: string; at: string };
export type InventoryReview = { movements: StockMovement[]; requests: StockRequest[]; allocations?: Record<string, string[]>; minimums?: Record<string, number>; minimumEdits?: MinimumEdit[];
  /** Finished supply requests move stock by themselves unless this is false. */
  deliveriesMoveStock?: boolean };
export { locations };
export const stockItems: StockItem[] = catalogue;
const date = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
/** Placeholder opening balances, dated the day they are first saved. */
export const openingInventory = (): InventoryReview => ({ allocations: Object.fromEntries(locations.map((l,j) => [l, stockItems.filter((_,i) => j === 0 || i < 6).map(i => i.id)])), requests: [], movements: stockItems.flatMap((item, i) => locations.map((location, j) => ({ id: `opening-${i}-${j}`, item: item.id, type: 'Opening' as const, quantity: j > 0 && i >= 6 ? 0 : i === 0 ? (j === 0 ? 20 : j === 1 ? 5 : 0) : j === 0 ? 10 + i * 3 : (i + j) % 7, to: location, date: date(), actor: 'Stock controller', remarks: 'Opening balance', reference: '' }))) });
/** Gives a boat that joined the fleet the same starting items as the others. Does nothing for a boat that already has stock. */
export function openBoatStock(state: InventoryReview, boat: number, actor: string): InventoryReview {
  const location = `Sedar ${boat}`;
  if (state.allocations?.[location] || state.movements.some(m => m.from === location || m.to === location)) return state;
  const items = stockItems.slice(0, 6);
  return { ...state, allocations: { ...state.allocations, [location]: items.map(item => item.id) }, movements: [...state.movements, ...items.map((item, i) => ({ id: `opening-${i}-${location}`, item: item.id, type: 'Opening' as const, quantity: 2 + (i + boat) % 7, to: location, date: date(), actor, remarks: 'Opening balance', reference: '' }))] };
}
/** Gives every stocked item that has none a reorder minimum. Most have enough, and a few are at their minimum. */
export function fillMinimums(state: InventoryReview): InventoryReview {
  const minimums = { ...state.minimums };
  for (const [l, location] of locations.entries()) for (const id of state.allocations?.[location] || []) {
    const key = `${id}:${location}`, index = stockItems.findIndex(item => item.id === id), balance = stockBalance(state, id, location);
    if (minimums[key] === undefined && balance > 0) minimums[key] = (index * 3 + l * 7) % 23 === 5 ? balance : Math.max(1, Math.floor(balance / 3));
  }
  return Object.keys(minimums).length === Object.keys(state.minimums || {}).length ? state : { ...state, minimums };
}
export const initialInventory = openingInventory();
// Quantities are kept separately so a row never loses its gross IN/OUT values.
export function movementAmounts(movement: Omit<StockMovement, 'id'>, location: string) {
  const card = movement.card;
  if (card) {
    if (location === 'All locations') return card.details === card.location
      ? { incoming: card.incoming, outgoing: card.outgoing }
      : { incoming: card.incoming + card.outgoing, outgoing: card.incoming + card.outgoing };
    if (location === card.location) return { incoming: card.incoming, outgoing: card.outgoing };
    if (location === card.details) return { incoming: card.outgoing, outgoing: card.incoming };
    return { incoming: 0, outgoing: 0 };
  }
  return { incoming: movement.to && (location === 'All locations' || movement.to === location) ? movement.quantity : 0,
    outgoing: movement.from && (location === 'All locations' || movement.from === location) ? movement.quantity : 0 };
}
export function movementDetails(movement: Omit<StockMovement, 'id'>, location: string) {
  return movement.card ? movement.card.location === location ? movement.card.details : movement.card.location : (movement.from === location ? movement.to : movement.from) || location;
}
export function stockRowSnapshot(state: InventoryReview, row: StockMovement, location: string): StockRowSnapshot {
  const ordered = state.movements.filter(m => m.item === row.item).sort((a, b) => a.date.localeCompare(b.date));
  const index = ordered.findIndex(m => m.id === row.id);
  const balance = ordered.slice(0, index + 1).reduce((total, m) => {
    const amount = movementAmounts(m, location);
    return total + amount.incoming - amount.outgoing;
  }, 0);
  return { date: row.date, details: movementDetails(row, location), ...movementAmounts(row, location), balance, remarks: row.remarks, reference: row.reference };
}
export function stockBalance(state: InventoryReview, item: string, location: string) {
  return state.movements.filter(m => m.item === item).reduce((sum, m) => {
    const { incoming, outgoing } = movementAmounts(m, location);
    return sum + incoming - outgoing;
  }, 0);
}
function buildMovement(state: InventoryReview, movement: Omit<StockMovement, 'id'>, validateBalances: boolean): InventoryReview {
  const item = stockItems.find(i => i.id === movement.item);
  if (!item || !Number.isFinite(movement.quantity) || movement.quantity <= 0 || (['pcs', 'pairs', 'reams', 'drums', 'units'].includes(item.unit) && !Number.isInteger(movement.quantity))) throw Error('Enter a positive quantity in the item’s unit. Packaged items require whole quantities.');
  if (!movement.date || movement.date > date() || !movement.actor.trim()) throw Error('Enter a valid date and recorded-by name.');
  if (movement.card) {
    const { location, details, incoming, outgoing } = movement.card;
    const whole = item && ['pcs', 'pairs', 'reams', 'drums', 'units'].includes(item.unit);
    if (movement.type !== 'Stock card' || !locations.includes(location) || !locations.includes(details) || ![incoming, outgoing].every(n => Number.isFinite(n) && n > 0 && (!whole || Number.isInteger(n))) || movement.quantity !== incoming + outgoing || movement.to !== location || movement.from !== (details === location ? undefined : details)) throw Error('Enter valid IN and OUT quantities and locations.');
  } else if (movement.type === 'Stock card') throw Error('Stock card quantities are required.');
  if ((!movement.to && !movement.from) || (movement.to && !locations.includes(movement.to)) || (movement.from && !locations.includes(movement.from)) || movement.from === movement.to) throw Error('Choose valid, different stock locations.');
  if (validateBalances && locations.some(location => { const amount = movementAmounts(movement, location); return stockBalance(state, item.id, location) + amount.incoming - amount.outgoing < 0; })) throw Error('Not enough stock at the source location.');
  const allocations = { ...state.allocations };
  for (const location of locations.filter(l => movementAmounts(movement, l).incoming > 0)) allocations[location] = [...new Set([...allocatedItems(state, location), movement.item])];
  const next = { ...state, allocations, movements: [...state.movements, { ...movement, id: crypto.randomUUID() }] };
  if (validateBalances) validateStockHistory(next, movement.item);
  return next;
}

export function postMovement(state: InventoryReview, movement: Omit<StockMovement, 'id'>): InventoryReview {
  const next = buildMovement(state, movement, true);
  const row = next.movements.at(-1)!;
  row.createdAt = new Date().toISOString();
  row.createdSnapshots = Object.fromEntries(locations.filter(location => row.from === location || row.to === location).map(location => [location, stockRowSnapshot(next, row, location)]));
  return next;
}

export const minimumFor = (state: InventoryReview, item: string, location: string): number | undefined => state.minimums?.[`${item}:${location}`];
/** Stock is low as soon as it reaches the minimum. Without a minimum there is nothing to compare with. */
export const reachedMinimum = (balance: number, minimum?: number) => minimum !== undefined && balance <= minimum;

/** Sets the counted stock and minimum of one location. A count change is posted as a logged correction, never an overwrite. */
export function updateLocationStock(state: InventoryReview, input: { item: string; location: string; count: number; minimum?: number; reason: string; actor: string }): InventoryReview {
  const { item, location, count, minimum, actor } = input;
  const stock = stockItems.find(i => i.id === item);
  if (!stock || !locations.includes(location)) throw Error('Choose an item and location from the list.');
  const whole = ['pcs', 'pairs', 'reams', 'drums', 'units'].includes(stock.unit);
  const valid = (value: number) => Number.isFinite(value) && value >= 0 && (!whole || Number.isInteger(value));
  if (!valid(count)) throw Error(`Enter the count as ${whole ? 'a whole number' : 'a number'}, 0 or more.`);
  if (minimum !== undefined && !valid(minimum)) throw Error(`Enter the minimum as ${whole ? 'a whole number' : 'a number'}, 0 or more, or leave it blank.`);
  const balance = stockBalance(state, item, location);
  const previous = minimumFor(state, item, location);
  if (count === balance && minimum === previous) throw Error('Nothing has changed yet.');
  let next = state;
  if (count !== balance) {
    if (!input.reason.trim()) throw Error('Choose a reason for changing the count.');
    next = postMovement(next, { item, type: 'Correction', quantity: Math.abs(count - balance), from: count < balance ? location : undefined, to: count > balance ? location : undefined, date: date(), actor, remarks: input.reason.trim(), reference: '' });
  }
  if (minimum !== previous) {
    const minimums = { ...next.minimums };
    if (minimum === undefined) delete minimums[`${item}:${location}`]; else minimums[`${item}:${location}`] = minimum;
    next = { ...next, minimums, minimumEdits: [...(next.minimumEdits || []), { id: crypto.randomUUID(), item, location, from: previous, to: minimum, actor, at: new Date().toISOString() }] };
  }
  return next;
}

function validateStockHistory(state: InventoryReview, item: string) {
  const balances: Record<string, number> = {};
  for (const movement of state.movements.filter(m => m.item === item).sort((a,b) => a.date.localeCompare(b.date))) {
    for (const location of locations) {
      const { incoming, outgoing } = movementAmounts(movement, location);
      balances[location] = (balances[location] || 0) + incoming - outgoing;
      if (balances[location] < 0) throw Error('Insufficient stock. This change would make a running balance negative.');
    }
  }
}

export function editStockMovement(state: InventoryReview, id: string, replacement: Omit<StockMovement, 'id' | 'edits'>, reason: string): InventoryReview {
  const old = state.movements.find(m => m.id === id);
  if (!old || old.type === 'Opening' || old.type === 'Correction') throw Error('Use stock-count correction for opening balances and count corrections.');
  if (state.requests.some(r => r.id === old.reference)) throw Error('This entry is linked to a fulfilled request and cannot be edited independently.');
  if (!reason.trim()) throw Error('Enter a reason for the correction.');
  if (replacement.item !== old.item) throw Error('The item cannot be changed.');
  const without = { ...state, movements: state.movements.filter(m => m.id !== id) };
  // Validate replacement fields and source availability without committing changes.
  const candidate = buildMovement(without, replacement, false);
  const { edits, ...previous } = old;
  const updated: StockMovement = { ...replacement, id, createdAt: old.createdAt, createdSnapshots: old.createdSnapshots, edits: [...(edits || []), { previous, actor: replacement.actor, reason: reason.trim(), at: new Date().toISOString() }] };
  const next = { ...candidate, movements: state.movements.map(m => m.id === id ? updated : m) };
  validateStockHistory(next, old.item);
  updated.edits!.at(-1)!.snapshots = Object.fromEntries(locations.filter(location => [old.from, old.to, updated.from, updated.to].includes(location)).map(location => [location, {
    before: stockRowSnapshot(state, old, location), after: stockRowSnapshot(next, updated, location),
  }]));
  return next;
}

export function allocatedItems(state: InventoryReview, location: string): string[] {
  return [...new Set([...(state.allocations?.[location] ?? []), ...state.movements.filter(m => (m.to === location || m.from === location) && m.quantity > 0).map(m => m.item)])];
}

export function monthlyStock(state: InventoryReview, item: string, location: string, month: string) {
  const relevant = state.movements.filter(m => m.item === item && (location === 'All locations' || m.from === location || m.to === location));
  const sign = (m: StockMovement) => { const amount = movementAmounts(m, location); return amount.incoming - amount.outgoing; };
  const opening = relevant.filter(m => m.date.slice(0,7) < month || m.type === 'Opening' && m.date.slice(0,7) === month).reduce((n,m) => n + sign(m), 0);
  const rows = relevant.filter(m => m.date.slice(0,7) === month && m.type !== 'Opening');
  const incoming = rows.reduce((n,m) => n + movementAmounts(m, location).incoming, 0);
  const outgoing = rows.reduce((n,m) => n + movementAmounts(m, location).outgoing, 0);
  const last = [...rows].sort((a,b) => b.date.localeCompare(a.date) || relevant.indexOf(b)-relevant.indexOf(a))[0];
  return { opening, incoming, outgoing, balance: opening + incoming - outgoing, last };
}

/** Where an item is right now: the supply room, all tugboats together, and how many boats carry it. */
export function stockSpread(state: InventoryReview, item: string) {
  const onboard = locations.filter(l => l !== 'Supply room').map(l => stockBalance(state, item, l));
  const supply = stockBalance(state, item, 'Supply room'), boats = onboard.reduce((sum, n) => sum + n, 0);
  return { supply, boats, carrying: onboard.filter(n => n > 0).length, total: supply + boats };
}
/** Short status for a list row. Across all locations it names the one that needs attention. */
export function stockStatusLabel(state: InventoryReview, item: string, location: string, month: string): { text: string; alert: boolean } {
  const levels = stockLevels(state, item, location, month);
  if (levels[0] === 'Minimum not set') return { text: 'No minimum set', alert: false };
  if (levels[0] === 'Enough' || levels[0] === 'Not recorded') return { text: levels[0], alert: false };
  const flagged = location === 'All locations' ? flaggedLocations(state, item, month) : [];
  if (!flagged.length) return { text: levels[0], alert: true };
  const out = flagged.filter(f => f.balance <= 0).length, low = flagged.length - out;
  if (out && low) return { text: `${out} out, ${low} low`, alert: true };
  return { text: `${out ? 'Out' : 'Low'}: ${flagged.length === 1 ? flagged[0].location : `${flagged.length} locations`}`, alert: true };
}

export type StockLevel = 'Out of stock' | 'Low stock' | 'Enough' | 'Minimum not set' | 'Not recorded';
/** Where an item has reached its minimum, at the end of a month. Locations without a minimum are never flagged. */
export function flaggedLocations(state: InventoryReview, item: string, month: string, scope: string[] = locations) {
  return scope.filter(l => minimumFor(state, item, l) !== undefined).map(l => ({ location: l, balance: monthlyStock(state, item, l, month).balance }))
    .filter(({ location, balance }) => reachedMinimum(balance, minimumFor(state, item, location)));
}
/** Every level that applies to an item at one location, or across all of them. An item can be out on one boat and low on another. */
export function stockLevels(state: InventoryReview, item: string, location: string, month: string): StockLevel[] {
  const all = location === 'All locations';
  if (!state.movements.some(m => m.item === item && m.date.slice(0,7) <= month && (all || m.from === location || m.to === location))) return ['Not recorded'];
  const scope = all ? locations : [location];
  const flagged = flaggedLocations(state, item, month, scope);
  const levels: StockLevel[] = [];
  // Nothing left anywhere is out of stock even when nobody has set a minimum.
  if (flagged.some(f => f.balance <= 0) || (all && monthlyStock(state, item, location, month).balance <= 0)) levels.push('Out of stock');
  if (flagged.length) levels.push('Low stock');
  if (levels.length) return levels;
  return [scope.some(l => minimumFor(state, item, l) !== undefined) ? 'Enough' : 'Minimum not set'];
}

export function stockCardMovement(input: { item: string; location: string; details: string; incoming: number; outgoing: number; date: string; actor: string; remarks: string; reference: string }, manager: boolean): Omit<StockMovement, 'id'> {
  const { incoming, outgoing, location, details, ...rest } = input;
  if (!Number.isFinite(incoming) || !Number.isFinite(outgoing) || incoming < 0 || outgoing < 0 || incoming + outgoing <= 0) throw Error('Enter a positive IN or OUT quantity. Both may be entered on the same row.');
  if (!locations.includes(details) || !locations.includes(location)) throw Error('Choose a valid location.');
  if (!manager && (incoming > 0 || details !== location)) throw Error('Boat accounts can only record their own onboard usage.');
  if (incoming > 0 && outgoing > 0) return { ...rest, type: 'Stock card', quantity: incoming + outgoing, from: details === location ? undefined : details, to: location, card: { location, details, incoming, outgoing } };
  const transfer = details !== location;
  return { ...rest, quantity: incoming || outgoing, type: transfer ? 'Transfer' : incoming > 0 ? 'Receive' : 'Usage', from: incoming > 0 ? transfer ? details : undefined : location, to: incoming > 0 ? location : transfer ? details : undefined };
}

export type StockHistoryEvent = { id: string; kind: 'added' | 'edited' | 'minimum'; type?: StockMovement['type']; minimum?: { from?: number; to?: number }; actor: string; at?: string; date: string; before?: StockRowSnapshot; after: StockRowSnapshot; reason?: string };
export function stockHistory(state: InventoryReview, item: string, location: string): StockHistoryEvent[] {
  const touches = (row: Omit<StockMovement,'edits'>) => row.from === location || row.to === location;
  const fields = (row: Omit<StockMovement,'edits'>): StockRowSnapshot => ({date:row.date,details:movementDetails(row,location),...movementAmounts(row,location),remarks:row.remarks,reference:row.reference});
  const minimumEvents: StockHistoryEvent[] = (state.minimumEdits || []).filter(edit=>edit.item===item && edit.location===location)
    .map(edit=>({id:`${edit.id}:minimum`,kind:'minimum',actor:edit.actor,at:edit.at,date:edit.at.slice(0,10),minimum:{from:edit.from,to:edit.to},after:{date:edit.at.slice(0,10),details:location,incoming:0,outgoing:0,remarks:'',reference:''}}));
  return [...state.movements.filter(row=>row.item===item).flatMap(row=>{
    const original = row.edits?.[0]?.previous || row;
    const events: StockHistoryEvent[] = [];
    if (touches(original) && (original.type !== 'Opening' || row.createdAt)) events.push({id:`${row.id}:added`,kind:'added',type:original.type,actor:original.actor,at:row.createdAt,date:original.date,after:row.createdSnapshots?.[location] || fields(original)});
    (row.edits || []).forEach((edit,index)=>{
      const after = row.edits?.[index+1]?.previous || row;
      if (!touches(edit.previous) && !touches(after)) return;
      events.push({id:`${row.id}:edit:${index}`,kind:'edited',type:after.type,actor:edit.actor,at:edit.at,date:edit.at.slice(0,10),reason:edit.reason,before:edit.snapshots?.[location]?.before || fields(edit.previous),after:edit.snapshots?.[location]?.after || fields(after)});
    });
    return events;
  }),...minimumEvents].reverse().sort((a,b)=>new Date(b.at || `${b.date}T00:00:00+08:00`).getTime()-new Date(a.at || `${a.date}T00:00:00+08:00`).getTime());
}

/** Plain-language title and detail for one history event, seen from its location. */
export function describeStockEvent(event: StockHistoryEvent, location: string, unit: string): { title: string; detail: string } {
  if (event.kind === 'minimum') {
    const text = (value?: number) => value === undefined ? 'not set' : `${value} ${unit}`;
    return { title: 'Minimum changed', detail: `${text(event.minimum?.from)} → ${text(event.minimum?.to)}` };
  }
  const { incoming, outgoing, details, balance, remarks, reference } = event.after;
  const note = [remarks, reference].filter(Boolean).join(' · ');
  if (event.type === 'Correction') {
    const change = incoming - outgoing;
    const counts = balance === undefined ? '' : `${balance - change} → ${balance} ${unit} (${change > 0 ? '+' : '−'}${Math.abs(change)})`;
    return { title: 'Count corrected', detail: [counts, note].filter(Boolean).join(' · ') };
  }
  const other = details !== location;
  const moves = [incoming ? `${other ? 'Received' : 'Stock in'} ${incoming} ${unit}${other ? ` from ${details}` : ''}` : '', outgoing ? `${other ? 'Sent' : 'Used'} ${outgoing} ${unit}${other ? ` to ${details}` : ''}` : ''].filter(Boolean).join(', ');
  return { title: event.kind === 'edited' ? `Entry edited: ${moves}` : moves, detail: [balance === undefined ? '' : `Balance ${balance}`, note, event.reason && `Reason: ${event.reason}`].filter(Boolean).join(' · ') };
}
