import { mayEdit, type Access } from './permissions';
export type InventoryAccountProfile = 'inventory-manager';
export type InventoryCapabilities = { kind: 'boat' | 'manager' | 'denied'; location?: string; manage: boolean; use: boolean; request: boolean };
export function inventoryCapabilities(access: Access, boat?: number): InventoryCapabilities {
  if (access.assignedVessel || boat) {
    const location = access.assignedVessel ? `Sedar ${Number(access.assignedVessel.replace('sedar-', ''))}` : `Sedar ${boat}`;
    return { kind: 'boat', location, manage: false, use: !!access.assignedVessel && mayEdit(access, 'vessel-inventory'), request: !!access.assignedVessel && mayEdit(access, 'vessel-requisitions') };
  }
  if (access.developer || access.inventoryProfile === 'inventory-manager') {
    const edit = mayEdit(access, 'inventory');
    return { kind: 'manager', manage: edit, use: edit, request: edit };
  }
  return { kind: 'denied', manage: false, use: false, request: false };
}
