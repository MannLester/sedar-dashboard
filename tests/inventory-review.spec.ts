import { test, expect } from '@playwright/test';
import { initialInventory, postMovement, stockBalance } from '../src/lib/inventory-review';
import { allocatedItems, monthlyStock, stockItems, stockCardMovement, editStockMovement, movementAmounts, stockHistory } from '../src/lib/inventory-review';
import { updateLocationStock, reachedMinimum, minimumFor, describeStockEvent } from '../src/lib/inventory-review';
import { flaggedLocations, stockLevels, stockSpread, stockStatusLabel } from '../src/lib/inventory-review';
import { stockAlerts } from '../src/lib/inventory-alerts';
import { inventoryCapabilities } from '../src/lib/inventory-access';
import { defaultPermissions, tugboatCrewPreset, mayAccess, mayEdit, type Access } from '../src/lib/permissions';
const base = { item: 'FF5206', date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }), actor: 'Stock controller', remarks: '', reference: '' };
test('transfer preserves combined stock and usage reduces onboard stock', () => {
  const transferred = postMovement(initialInventory, { ...base, type: 'Transfer', quantity: 3, from: 'Supply room', to: 'Sedar 1' });
  expect(stockBalance(transferred, base.item, 'Supply room')).toBe(17);
  expect(stockBalance(transferred, base.item, 'Sedar 1')).toBe(8);
  const used = postMovement(transferred, { ...base, type: 'Usage', quantity: 2, from: 'Sedar 1' });
  expect(stockBalance(used, base.item, 'Sedar 1')).toBe(6);
  expect(stockBalance(used, base.item, 'Supply room') + stockBalance(used, base.item, 'Sedar 1')).toBe(23);
  expect(stockBalance(initialInventory, base.item, 'Supply room')).toBe(20);
});
test('failed transfers leave both balances unchanged', () => {
  expect(() => postMovement(initialInventory, { ...base, type: 'Transfer', quantity: 21, from: 'Supply room', to: 'Sedar 1' })).toThrow('Not enough stock');
  expect(() => postMovement(initialInventory, { ...base, type: 'Transfer', quantity: 1, from: 'Supply room', to: 'Supply room' })).toThrow('different stock locations');
  expect(stockBalance(initialInventory, base.item, 'Supply room')).toBe(20);
});
test('receipts affect only destination and packaged items reject fractional quantities', () => {
  const received = postMovement(initialInventory, { ...base, type: 'Receive', quantity: 4, to: 'Sedar 1' });
  expect(stockBalance(received, base.item, 'Sedar 1')).toBe(9);
  expect(stockBalance(received, base.item, 'Supply room')).toBe(20);
  expect(() => postMovement(initialInventory, { ...base, type: 'Receive', quantity: 1.5, to: 'Supply room' })).toThrow('whole quantities');
});

test('boat profile overrides requested vessel and never grants manager controls', () => {
  const boat: Access = { id: 'boat', email: 'any@example.com', developer: false, assignedVessel: 'sedar-1', inventoryProfile: 'inventory-manager', permissions: tugboatCrewPreset() };
  expect(inventoryCapabilities(boat, 2)).toEqual({ kind: 'boat', location: 'Sedar 1', manage: false, use: true, request: true });
  boat.permissions['vessel-inventory'].allowEdits = false;
  expect(inventoryCapabilities(boat).use).toBe(false);
});
test('manager requires explicit profile or developer access, not shore permission alone', () => {
  const shore: Access = { id: 'shore', email: 'manager@example.com', developer: false, permissions: defaultPermissions(true) };
  expect(inventoryCapabilities(shore).kind).toBe('denied');
  expect(inventoryCapabilities({ ...shore, inventoryProfile: 'inventory-manager' }).manage).toBe(true);
  const readOnly = { ...shore, permissions: defaultPermissions(), inventoryProfile: 'inventory-manager' as const };
  expect(inventoryCapabilities(readOnly).manage).toBe(false);
  expect(inventoryCapabilities({ ...shore, developer: true }).kind).toBe('manager');
});
test('zero-balance allocations survive usage and receipts allocate new onboard items', () => {
  const used = postMovement(initialInventory, { ...base, type: 'Usage', from: 'Sedar 1', quantity: 5 });
  expect(stockBalance(used, 'FF5206', 'Sedar 1')).toBe(0);
  expect(allocatedItems(used, 'Sedar 1')).toContain('FF5206');
  expect(allocatedItems(initialInventory, 'Sedar 1')).not.toContain('A4');
  const received = postMovement(initialInventory, { ...base, item: 'A4', type: 'Receive', to: 'Sedar 1', quantity: 2 });
  expect(allocatedItems(received, 'Sedar 1')).toContain('A4');
});

test('persisted manager profile cannot inherit non-inventory routes or mutation rights', () => {
  const access: Access = { id: 'manager', email: 'inventory@sedar.com', developer: false, inventoryProfile: 'inventory-manager', permissions: defaultPermissions(true) };
  expect(mayAccess(access, '/inventory')).toBe(true);
  for (const path of ['/dev', '/boats/1', '/documents', '/chief-engineer/monitoring']) expect(mayAccess(access, path)).toBe(false);
  expect(mayEdit(access, 'inventory')).toBe(true);
  expect(mayEdit(access, 'maintenance')).toBe(false);
});

test('monthly IN and OUT are visible figures that reconcile transfers and usage', () => {
  const transferred = postMovement(initialInventory, { ...base, type: 'Transfer', quantity: 3, from: 'Supply room', to: 'Sedar 1' });
  const used = postMovement(transferred, { ...base, type: 'Usage', quantity: 2, from: 'Sedar 1' });
  const month = base.date.slice(0,7);
  expect(monthlyStock(used, 'FF5206', 'Sedar 1', month)).toMatchObject({ opening: 5, incoming: 3, outgoing: 2, balance: 6 });
  expect(monthlyStock(used, 'FF5206', 'All locations', month)).toMatchObject({ opening: 25, incoming: 3, outgoing: 5, balance: 23 });
});
test('Excel catalogue preserves all latest stock cards and distinct variants', () => {
  expect(stockItems).toHaveLength(105);
  expect(new Set(stockItems.map(i => i.id)).size).toBe(105);
  expect(stockItems.filter(i => i.category === 'Filters')).toHaveLength(25);
  expect(stockItems.filter(i => i.category === 'PPE')).toHaveLength(24);
  expect(stockItems.filter(i => i.category === 'Office Supplies')).toHaveLength(38);
  expect(stockItems.filter(i => i.category === 'Tugboat Maintenance Supplies')).toHaveLength(18);
  expect(stockItems.filter(i => i.name.startsWith('Sedar Jacket'))).toHaveLength(3);
  expect(stockItems.every(i => i.sourceFile && i.sourceSheet && i.sourceCell)).toBe(true);
});

test('Excel stock-card IN and OUT map to receipts, usage and paired transfers', () => {
  const entry = { ...base, location: 'Supply room', details: 'Sedar 1', incoming: 0, outgoing: 3 };
  expect(stockCardMovement(entry, true)).toMatchObject({ type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 3 });
  expect(stockCardMovement({ ...entry, details: 'Supply room', incoming: 4, outgoing: 0 },true)).toMatchObject({ type: 'Receive', to: 'Supply room', quantity: 4 });
  expect(stockCardMovement({ ...entry, incoming: 1 },true)).toMatchObject({ type: 'Stock card', card: { incoming: 1, outgoing: 3 } });
  expect(() => stockCardMovement({ ...entry, outgoing: 0 },true)).toThrow('positive IN or OUT');
  expect(() => stockCardMovement(entry,false)).toThrow('own onboard usage');
  expect(stockCardMovement({ ...entry, location: 'Sedar 1', details: 'Sedar 1' },false)).toMatchObject({ type: 'Usage', from: 'Sedar 1', quantity: 3 });
});

test('correcting a transfer updates both locations and retains an audit copy', () => {
  const moved = postMovement(initialInventory, { ...base, type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 3 });
  const id = moved.movements.at(-1)!.id;
  const corrected = editStockMovement(moved, id, { ...base, type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 2 }, 'Quantity was entered incorrectly');
  expect(stockBalance(corrected, 'FF5206', 'Supply room')).toBe(18);
  expect(stockBalance(corrected, 'FF5206', 'Sedar 1')).toBe(7);
  expect(corrected.movements.at(-1)!.edits?.[0].previous.quantity).toBe(3);
  expect(corrected.movements.at(-1)!.id).toBe(id);
  expect(stockBalance(moved, 'FF5206', 'Supply room')).toBe(17);
});
test('reducing an earlier receipt cannot invalidate a later usage entry', () => {
  const received = postMovement(initialInventory, { ...base, type: 'Receive', to: 'Sedar 1', quantity: 4 });
  const id = received.movements.at(-1)!.id;
  const used = postMovement(received, { ...base, type: 'Usage', from: 'Sedar 1', quantity: 9 });
  expect(() => editStockMovement(used, id, { ...base, type: 'Receive', to: 'Sedar 1', quantity: 1 }, 'Correct receipt')).toThrow('negative');
  expect(() => editStockMovement(received, id, { ...base, type: 'Receive', to: 'Sedar 1', quantity: 3 }, '')).toThrow('reason');
  expect(() => postMovement(initialInventory, { ...base, type: 'Usage', from: 'Supply room', quantity: 21 })).toThrow('Not enough');
});

test('successive managers retain separate edit identities and original snapshots', () => {
  const moved = postMovement(initialInventory, { ...base, type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 3 });
  const id = moved.movements.at(-1)!.id;
  const first = editStockMovement(moved,id,{ ...base, actor: 'manager.one@sedar.com', type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 2 },'Correct issue');
  const second = editStockMovement(first,id,{ ...base, actor: 'manager.two@sedar.com', type: 'Transfer', from: 'Supply room', to: 'Sedar 1', quantity: 1 },'Verified actual issue');
  const audits = second.movements.at(-1)!.edits!;
  expect(audits.map(e => e.actor)).toEqual(['manager.one@sedar.com','manager.two@sedar.com']);
  expect(audits.map(e => e.previous.quantity)).toEqual([3,2]);
  expect(audits.every(e => e.reason && e.at)).toBe(true);
});


test('a single stock-card row retains gross IN and OUT and reconciles local stock', () => {
  const movement = stockCardMovement({ ...base, location: 'Supply room', details: 'Supply room', incoming: 4, outgoing: 3 }, true);
  const posted = postMovement(initialInventory, movement);
  expect(posted.movements).toHaveLength(initialInventory.movements.length + 1);
  expect(stockBalance(posted, base.item, 'Supply room')).toBe(21);
  expect(monthlyStock(posted, base.item, 'Supply room', base.date.slice(0,7))).toMatchObject({ opening: 20, incoming: 4, outgoing: 3, balance: 21 });
  expect(monthlyStock(posted, base.item, 'All locations', base.date.slice(0,7))).toMatchObject({ incoming: 4, outgoing: 3, balance: 26 });
  const equal = postMovement(initialInventory, stockCardMovement({ ...base, location: 'Supply room', details: 'Supply room', incoming: 3, outgoing: 3 }, true));
  expect(stockBalance(equal, base.item, 'Supply room')).toBe(20);
  expect(monthlyStock(equal, base.item, 'Supply room', base.date.slice(0,7))).toMatchObject({ incoming: 3, outgoing: 3 });
});

test('mixed transfers mirror both quantities without changing combined stock', () => {
  const posted = postMovement(initialInventory, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 4, outgoing: 3 }, true));
  const row = posted.movements.at(-1)!;
  expect(movementAmounts(row, 'Supply room')).toEqual({ incoming: 4, outgoing: 3 });
  expect(movementAmounts(row, 'Sedar 1')).toEqual({ incoming: 3, outgoing: 4 });
  expect(stockBalance(posted, base.item, 'Supply room')).toBe(21);
  expect(stockBalance(posted, base.item, 'Sedar 1')).toBe(4);
  expect(monthlyStock(posted, base.item, 'All locations', base.date.slice(0,7))).toMatchObject({ incoming: 7, outgoing: 7, balance: 25 });
});

test('mixed rows validate each quantity and both location balances', () => {
  const entry = { ...base, location: 'Supply room', details: 'Supply room', incoming: 4, outgoing: 23 };
  expect(stockBalance(postMovement(initialInventory, stockCardMovement(entry, true)), base.item, 'Supply room')).toBe(1);
  expect(() => postMovement(initialInventory, stockCardMovement({ ...entry, outgoing: 25 }, true))).toThrow('Not enough stock');
  expect(() => postMovement(initialInventory, stockCardMovement({ ...entry, details: 'Sedar 1', incoming: 10, outgoing: 1 }, true))).toThrow('Not enough stock');
  expect(() => postMovement(initialInventory, stockCardMovement({ ...entry, incoming: 0.5, outgoing: 0.5 }, true))).toThrow('valid IN and OUT');
  expect(() => stockCardMovement({ ...entry, incoming: -1 }, true)).toThrow('positive IN or OUT');
  expect(() => stockCardMovement({ ...entry, incoming: NaN }, true)).toThrow('positive IN or OUT');
  expect(() => stockCardMovement({ ...entry, location: 'Sedar 1', details: 'Sedar 1' }, false)).toThrow('own onboard usage');
});

test('corrections retain both quantities in one audited row and protect later stock', () => {
  const moved = postMovement(initialInventory, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 0, outgoing: 3 }, true));
  const id = moved.movements.at(-1)!.id;
  const mixed = editStockMovement(moved, id, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 1, outgoing: 3 }, true), 'Include returned stock');
  expect(mixed.movements).toHaveLength(moved.movements.length);
  expect(mixed.movements.at(-1)!.id).toBe(id);
  expect(mixed.movements.at(-1)!.edits![0].previous.quantity).toBe(3);
  const corrected = editStockMovement(mixed, id, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 2, outgoing: 3 }, true), 'Verified return');
  expect(corrected.movements.at(-1)!.edits![1].previous.card).toMatchObject({ incoming: 1, outgoing: 3 });
  expect(stockBalance(corrected, base.item, 'Supply room')).toBe(19);
  expect(stockBalance(corrected, base.item, 'Sedar 1')).toBe(6);
  const used = postMovement(mixed, { ...base, type: 'Usage', from: 'Sedar 1', quantity: 7 });
  expect(() => editStockMovement(used, id, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 2, outgoing: 3 }, true), 'Verified return')).toThrow('negative');
});


test('audit snapshots retain the row and running balance at each edit', () => {
  const moved = postMovement(initialInventory, stockCardMovement({ ...base, location: 'Supply room', details: 'Sedar 1', incoming: 0, outgoing: 3 }, true));
  const id = moved.movements.at(-1)!.id;
  const first = editStockMovement(moved, id, stockCardMovement({ ...base, actor: 'manager.one@sedar.com', location: 'Supply room', details: 'Sedar 1', incoming: 1, outgoing: 3 }, true), 'Record returned stock');
  const snapshot = first.movements.at(-1)!.edits![0].snapshots!;
  expect(snapshot['Supply room'].before).toMatchObject({ incoming: 0, outgoing: 3, balance: 17, details: 'Sedar 1' });
  expect(snapshot['Supply room'].after).toMatchObject({ incoming: 1, outgoing: 3, balance: 18 });
  expect(snapshot['Sedar 1'].before).toMatchObject({ incoming: 3, outgoing: 0, balance: 8 });
  expect(snapshot['Sedar 1'].after).toMatchObject({ incoming: 3, outgoing: 1, balance: 7 });
  const second = editStockMovement(first, id, stockCardMovement({ ...base, actor: 'manager.two@sedar.com', location: 'Supply room', details: 'Sedar 1', incoming: 2, outgoing: 3 }, true), 'Verify returned quantity');
  const audits = second.movements.at(-1)!.edits!;
  expect(audits[0].snapshots).toEqual(snapshot);
  expect(audits[1].snapshots!['Supply room'].before.balance).toBe(18);
  expect(audits[1].snapshots!['Supply room'].after.balance).toBe(19);
  expect(audits.map(edit => edit.actor)).toEqual(['manager.one@sedar.com','manager.two@sedar.com']);
});


test('new entries record immutable creation snapshots before later edits',()=>{
  const posted=postMovement(initialInventory,stockCardMovement({...base,actor:'creator@sedar.com',location:'Supply room',details:'Sedar 1',incoming:0,outgoing:3},true));
  const row=posted.movements.at(-1)!;
  expect(row.createdAt).toBeTruthy();
  expect(stockHistory(posted,base.item,'Supply room')).toMatchObject([{kind:'added',actor:'creator@sedar.com',at:row.createdAt,after:{outgoing:3,balance:17}}]);
  const changed=editStockMovement(posted,row.id,stockCardMovement({...base,actor:'editor@sedar.com',location:'Supply room',details:'Sedar 1',incoming:0,outgoing:2},true),'Correct issue');
  const history=stockHistory(changed,base.item,'Supply room');
  expect(history.map(event=>event.kind)).toEqual(['edited','added']);
  expect(history.find(event=>event.kind==='added')).toMatchObject({actor:'creator@sedar.com',at:row.createdAt,after:{outgoing:3,balance:17}});
  expect(history.find(event=>event.kind==='edited')).toMatchObject({actor:'editor@sedar.com',before:{outgoing:3},after:{outgoing:2,balance:18}});
  expect(stockHistory(changed,base.item,'Sedar 1').find(event=>event.kind==='added')?.after).toMatchObject({incoming:3,balance:8});
});
test('legacy creation uses earliest saved values without inventing time or balance',()=>{
  const old={...initialInventory,movements:[...initialInventory.movements,{...base,id:'legacy',type:'Receive' as const,to:'Supply room',quantity:4,actor:'original@sedar.com'}]};
  const edited=editStockMovement(old,'legacy',{...base,type:'Receive',to:'Supply room',quantity:2,actor:'editor@sedar.com'},'Correct receipt');
  const creation=stockHistory(edited,base.item,'Supply room').find(event=>event.kind==='added')!;
  expect(creation.actor).toBe('original@sedar.com');expect(creation.after.incoming).toBe(4);expect(creation.at).toBeUndefined();expect(creation.after.balance).toBeUndefined();
  expect(stockHistory(initialInventory,base.item,'Supply room')).toEqual([]);
});
test('creation stays scoped to original transfer locations and failed additions add no activity',()=>{
  const posted=postMovement(initialInventory,{...base,type:'Transfer',from:'Supply room',to:'Sedar 1',quantity:2});
  const changed=editStockMovement(posted,posted.movements.at(-1)!.id,{...base,type:'Transfer',from:'Supply room',to:'Sedar 2',quantity:2},'Wrong destination');
  expect(stockHistory(changed,base.item,'Sedar 1').map(event=>event.kind)).toEqual(['edited','added']);
  expect(stockHistory(changed,base.item,'Sedar 2').map(event=>event.kind)).toEqual(['edited']);
  expect(()=>postMovement(initialInventory,{...base,type:'Usage',from:'Supply room',quantity:21})).toThrow();
  expect(stockHistory(initialInventory,base.item,'Supply room')).toEqual([]);
});

const locationEdit = { item: 'FF5206', location: 'Sedar 1', actor: 'manager@example.com' };
test('stock is low when it reaches the minimum, and never without one', () => {
  expect(reachedMinimum(6, 5)).toBe(false);
  expect(reachedMinimum(5, 5)).toBe(true);
  expect(reachedMinimum(0, 5)).toBe(true);
  expect(reachedMinimum(0, undefined)).toBe(false);
});
test('a count update posts a logged correction for that location only', () => {
  const next = updateLocationStock(initialInventory, { ...locationEdit, count: 3, reason: 'Physical count' });
  expect(stockBalance(next, 'FF5206', 'Sedar 1')).toBe(3);
  expect(stockBalance(next, 'FF5206', 'Supply room')).toBe(20);
  const [event] = stockHistory(next, 'FF5206', 'Sedar 1');
  expect(event.actor).toBe('manager@example.com');
  expect(describeStockEvent(event, 'Sedar 1', 'units')).toEqual({ title: 'Count corrected', detail: '5 → 3 units (−2) · Physical count' });
  expect(stockHistory(next, 'FF5206', 'Supply room')).toEqual([]);
});
test('minimum changes are logged and can be cleared without moving stock', () => {
  const set = updateLocationStock(initialInventory, { ...locationEdit, count: 5, minimum: 5, reason: '' });
  expect(minimumFor(set, 'FF5206', 'Sedar 1')).toBe(5);
  expect(set.movements).toEqual(initialInventory.movements);
  const cleared = updateLocationStock(set, { ...locationEdit, count: 5, minimum: undefined, reason: '' });
  expect(minimumFor(cleared, 'FF5206', 'Sedar 1')).toBeUndefined();
  expect(cleared.minimumEdits?.map(e => [e.from, e.to])).toEqual([[undefined, 5], [5, undefined]]);
  expect(stockHistory(cleared, 'FF5206', 'Sedar 1').length).toBe(2);
});
test('location updates reject missing reasons, invalid numbers and empty changes', () => {
  expect(() => updateLocationStock(initialInventory, { ...locationEdit, count: 3, reason: ' ' })).toThrow('reason');
  expect(() => updateLocationStock(initialInventory, { ...locationEdit, count: -1, reason: 'Lost' })).toThrow('whole number');
  expect(() => updateLocationStock(initialInventory, { ...locationEdit, count: 1.5, reason: 'Lost' })).toThrow('whole number');
  expect(() => updateLocationStock(initialInventory, { ...locationEdit, count: 5, minimum: -2, reason: '' })).toThrow('minimum');
  expect(() => updateLocationStock(initialInventory, { ...locationEdit, count: 5, reason: '' })).toThrow('Nothing has changed');
});
test('transfers read as sent and received from each side', () => {
  const next = postMovement(initialInventory, { ...base, type: 'Transfer', quantity: 3, from: 'Supply room', to: 'Sedar 1' });
  const title = (location: string) => describeStockEvent(stockHistory(next, 'FF5206', location)[0], location, 'units').title;
  expect(title('Supply room')).toBe('Sent 3 units to Sedar 1');
  expect(title('Sedar 1')).toBe('Received 3 units from Supply room');
});

const month = base.date.slice(0, 7);
const withMinimum = (state: typeof initialInventory, location: string, minimum: number, count = stockBalance(state, 'FF5206', location)) =>
  updateLocationStock(state, { item: 'FF5206', location, count, minimum, reason: 'Physical count', actor: 'manager@example.com' });
test('stock levels cover every item and find a problem at any single location', () => {
  const levels = (state: typeof initialInventory, location = 'All locations') => stockLevels(state, 'FF5206', location, month);
  expect(levels(initialInventory)).toEqual(['Minimum not set']);
  // A boat that does not carry the item is not a shortage until someone sets a minimum there.
  expect(levels(initialInventory, 'Sedar 2')).toEqual(['Minimum not set']);
  expect(levels(withMinimum(initialInventory, 'Sedar 1', 2))).toEqual(['Enough']);
  expect(levels(withMinimum(initialInventory, 'Sedar 1', 5))).toEqual(['Low stock']);
  const empty = withMinimum(initialInventory, 'Sedar 2', 1);
  expect(levels(empty)).toEqual(['Out of stock', 'Low stock']);
  expect(levels(empty, 'Sedar 2')).toEqual(['Out of stock', 'Low stock']);
  expect(levels(empty, 'Sedar 1')).toEqual(['Minimum not set']);
  expect(flaggedLocations(empty, 'FF5206', month)).toEqual([{ location: 'Sedar 2', balance: 0 }]);
  expect(stockLevels(initialInventory, 'FF5206', 'All locations', '2000-01')).toEqual(['Not recorded']);
});
test('an item that is gone everywhere is out of stock without a minimum', () => {
  let state = initialInventory;
  for (const location of ['Supply room', 'Sedar 1']) state = updateLocationStock(state, { item: 'FF5206', location, count: 0, reason: 'Physical count', actor: 'manager' });
  expect(stockLevels(state, 'FF5206', 'All locations', month)).toEqual(['Out of stock']);
});
test('the bell lists each location at its minimum, empty ones first', () => {
  expect(stockAlerts(initialInventory, month)).toEqual([]);
  const state = withMinimum(withMinimum(initialInventory, 'Sedar 1', 5), 'Sedar 2', 1);
  expect(stockAlerts(state, month).map(a => [a.location, a.balance, a.status])).toEqual([['Sedar 2', 0, 'Out of stock'], ['Sedar 1', 5, 'Low stock']]);
});
test('list rows show where stock is and name the location that needs attention', () => {
  expect(stockSpread(initialInventory, 'FF5206')).toEqual({ supply: 20, boats: 5, carrying: 1, total: 25 });
  for (const item of stockItems) expect(stockSpread(initialInventory, item.id).total).toBe(stockBalance(initialInventory, item.id, 'All locations'));
  const text = (state: typeof initialInventory, location = 'All locations') => stockStatusLabel(state, 'FF5206', location, month);
  expect(text(initialInventory)).toEqual({ text: 'No minimum set', alert: false });
  expect(text(withMinimum(initialInventory, 'Sedar 1', 2))).toEqual({ text: 'Enough', alert: false });
  const low = withMinimum(initialInventory, 'Sedar 1', 5);
  expect(text(low)).toEqual({ text: 'Low: Sedar 1', alert: true });
  expect(text(low, 'Sedar 1')).toEqual({ text: 'Low stock', alert: true });
  expect(text(withMinimum(low, 'Supply room', 20)).text).toBe('Low: 2 locations');
  expect(text(withMinimum(low, 'Sedar 2', 1)).text).toBe('1 out, 1 low');
  expect(text(withMinimum(initialInventory, 'Sedar 2', 1)).text).toBe('Out: Sedar 2');
});
