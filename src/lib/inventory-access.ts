import { mayEdit, mayView, type Access } from './permissions';
export type InventoryCapabilities = { kind: 'boat' | 'manager' | 'denied'; location?: string; manage: boolean; use: boolean; request: boolean };
export function inventoryCapabilities(access: Access, boat?: number): InventoryCapabilities {
  if (access.assignedVessel || boat) {
    const location = access.assignedVessel ? `Sedar ${Number(access.assignedVessel.replace('sedar-', ''))}` : `Sedar ${boat}`;
    return { kind: 'boat', location, manage: false, use: !!access.assignedVessel && mayEdit(access, 'inventory'), request: !!access.assignedVessel && mayEdit(access, 'requests') };
  }
  const edit = mayEdit(access, 'inventory');
  return { kind: mayView(access, 'inventory') ? 'manager' : 'denied', manage: edit, use: edit, request: edit };
}
