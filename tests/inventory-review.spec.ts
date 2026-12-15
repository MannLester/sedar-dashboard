import { test, expect } from '@playwright/test';
import { initialInventory, postMovement, stockBalance } from '../src/lib/inventory-review';
import { allocatedItems, monthlyStock, stockItems } from '../src/lib/inventory-review';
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
