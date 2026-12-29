"use server";
import { getAccess } from "@/lib/access";
import { dataset, supabase } from "@/lib/fleet-store";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { locations, openingInventory, type InventoryReview } from "@/lib/inventory-review";
import { mayAccess, vesselPath, type Access } from "@/lib/permissions";
import { applyStockOperation, stockVisibleTo, type StockOperation } from "@/lib/stock-operations";
import { applySupplierOperation, initialSuppliers, type SupplierBook, type SupplierOperation } from "@/lib/suppliers";

type Kind = "stock" | "suppliers";
type Row<T> = { data: T; revision: number };
/** `data` is left out when the caller already has the latest revision. */
export type Loaded<T> = { revision: number; data?: T };
export type Changed<T> = { ok: true; revision: number; data: T } | { ok: false; error: string };

const address = (kind: Kind, select: string) => `/rest/v1/inventory_state?dataset=eq.${encodeURIComponent(dataset())}&kind=eq.${kind}&select=${select}`;
async function save(kind: Kind, revision: number, data: unknown, actor: string, operation: unknown): Promise<number> {
  return (await supabase("/rest/v1/rpc/save_inventory_state", {
    method: "POST",
    body: JSON.stringify({ p_dataset: dataset(), p_kind: kind, p_revision: revision, p_data: data, p_actor: actor, p_operation: operation }),
  })).json();
}
async function read<T>(kind: Kind, start: () => T): Promise<Row<T>> {
  const find = async () => (await (await supabase(address(kind, "data,revision"))).json() as Row<T>[])[0];
  const row = await find();
  if (row) return row;
  // First use: store the starting list once. If two people arrive together, one insert wins and both read it.
  await save(kind, 0, start(), "system", { type: "start" });
  return find();
}
async function isCurrent(kind: Kind, known?: number) {
  if (!known) return false;
  const [row] = await (await supabase(address(kind, "revision"))).json() as { revision: number }[];
  return row?.revision === known;
}
async function change<T>(kind: Kind, start: () => T, actor: string, operation: unknown, apply: (data: T) => T): Promise<Changed<T>> {
  if (JSON.stringify(operation).length > 20000) return { ok: false, error: "This change is too large." };
  // Someone may save between our read and write. Re-check the change against the newest copy each time.
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await read(kind, start);
    let data: T;
    try { data = apply(row.data); } catch (cause) { return { ok: false, error: cause instanceof Error ? cause.message : "Unable to save this change." }; }
    const revision = await save(kind, row.revision, data, actor, operation);
    if (revision > 0) return { ok: true, revision, data };
  }
  return { ok: false, error: "Others are saving at the same time. Please try again." };
}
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
