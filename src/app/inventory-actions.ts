"use server";
import { getAccess } from "@/lib/access";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { locations, openingInventory, type InventoryReview } from "@/lib/inventory-review";
import { change, isCurrent, read, type Changed } from "@/lib/inventory-store";
import { mayEdit, mayView, ownBoat, type Access } from "@/lib/permissions";
import { applyStockOperation, stockVisibleTo, type StockOperation } from "@/lib/stock-operations";
import { applySupplierOperation, initialSuppliers, withinPriceAccess, withoutPrices, type SupplierBook, type SupplierOperation } from "@/lib/suppliers";

export type { Changed } from "@/lib/inventory-store";
/** `data` is left out when the caller already has the latest revision. */
export type Loaded<T> = { revision: number; data?: T };

const unavailable = { ok: false as const, error: "Unable to save. Check your connection and try again." };

function visibleLocations(access: Access) {
  if (!mayView(access, "inventory")) return [];
  return access.assignedVessel ? locations.filter((location) => location === `Sedar ${ownBoat(access)}`) : locations;
}

/** Null means this account has no stock to see. */
export async function loadStock(known?: number): Promise<Loaded<InventoryReview> | null> {
  const access = await getAccess();
  if (!access) throw new Error("Please sign in.");
  const allowed = visibleLocations(access);
  if (!allowed.length) return null;
  if (known && await isCurrent("stock", known)) return { revision: known };
  const row = await read("stock", openingInventory);
  return { revision: row.revision, data: stockVisibleTo(row.data, allowed) };
}
export async function changeStock(operation: StockOperation): Promise<Changed<InventoryReview>> {
  try {
    const access = await getAccess();
    if (!access) return { ok: false, error: "Please sign in again." };
    const capabilities = inventoryCapabilities(access);
    const result = await change("stock", openingInventory, access.email, operation, (state) => applyStockOperation(state, operation, access.email, capabilities));
    return result.ok ? { ...result, data: stockVisibleTo(result.data, visibleLocations(access)) } : result;
  } catch { return unavailable; }
}

export async function loadSuppliers(known?: number): Promise<Loaded<SupplierBook> | null> {
  const access = await getAccess();
  if (!access) throw new Error("Please sign in.");
  if (!mayView(access, "suppliers")) return null;
  if (known && await isCurrent("suppliers", known)) return { revision: known };
  const row = await read("suppliers", () => initialSuppliers);
  return mayView(access, "supplier-prices") ? row : { ...row, data: withoutPrices(row.data) };
}
export async function changeSuppliers(operation: SupplierOperation): Promise<Changed<SupplierBook>> {
  try {
    const access = await getAccess();
    if (!access) return { ok: false, error: "Please sign in again." };
    const edit = mayEdit(access, "suppliers"), prices = mayEdit(access, "supplier-prices");
    if (!edit && !prices) return { ok: false, error: "You have read-only access." };
    const result = await change("suppliers", () => initialSuppliers, access.email, operation, (book) => applySupplierOperation(book, withinPriceAccess(book, operation, edit, prices)));
    return result.ok && !mayView(access, "supplier-prices") ? { ...result, data: withoutPrices(result.data) } : result;
  } catch { return unavailable; }
}
