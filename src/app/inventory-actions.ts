"use server";
import { getAccess } from "@/lib/access";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { locations, openingInventory, type InventoryReview } from "@/lib/inventory-review";
import { change, isCurrent, read, type Changed } from "@/lib/inventory-store";
import { mayAccess, vesselPath, type Access } from "@/lib/permissions";
import { applyStockOperation, stockVisibleTo, type StockOperation } from "@/lib/stock-operations";
import { applySupplierOperation, initialSuppliers, type SupplierBook, type SupplierOperation } from "@/lib/suppliers";

export type { Changed } from "@/lib/inventory-store";
/** `data` is left out when the caller already has the latest revision. */
export type Loaded<T> = { revision: number; data?: T };

const unavailable = { ok: false as const, error: "Unable to save. Check your connection and try again." };

function visibleLocations(access: Access) {
  if (inventoryCapabilities(access).kind === "manager") return locations;
  return locations.filter((location) => location !== "Supply room" && mayAccess(access, vesselPath(access, Number(location.replace("Sedar ", "")), "consumables")));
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
  // Prices and contacts are for the office only.
  if (inventoryCapabilities(access).kind !== "manager") return null;
  if (known && await isCurrent("suppliers", known)) return { revision: known };
  return read("suppliers", () => initialSuppliers);
}
export async function changeSuppliers(operation: SupplierOperation): Promise<Changed<SupplierBook>> {
  try {
    const access = await getAccess();
    if (!access) return { ok: false, error: "Please sign in again." };
    if (!inventoryCapabilities(access).manage) return { ok: false, error: "You have read-only access." };
    return await change("suppliers", () => initialSuppliers, access.email, operation, (book) => applySupplierOperation(book, operation));
  } catch { return unavailable; }
}
