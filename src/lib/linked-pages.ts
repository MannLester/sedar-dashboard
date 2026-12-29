import type { Requisition } from "@/app/requisition-actions";
import { allocatedItems, minimumFor, reachedMinimum, stockBalance, stockItems, type InventoryReview, type StockItem } from "./inventory-review";
import { vesselPath, type Access } from "./permissions";

type Who = Pick<Access, "assignedVessel">;
/** Opens the request form with these items already on it. */
export const requestItemsUrl = (access: Who, boat: number, items: string[]) => `${vesselPath(access as Access, boat, "requisitions")}/new?${new URLSearchParams([["type", "SR"], ...items.map((item) => ["item", item])])}`;
/** Opens one saved request. */
export const requestUrl = (access: Who, boat: number, kind: string, id: number | string) => `${vesselPath(access as Access, boat, "requisitions")}?${new URLSearchParams({ type: kind, request: String(id) })}`;
export const boatItemUrl = (access: Who, boat: number, item: string) => `${vesselPath(access as Access, boat, "consumables")}?${new URLSearchParams({ item })}`;

/** The newest request that already covers an item and has not arrived yet, so nobody asks twice. */
export function openRequestFor(rows: Requisition[], item: StockItem): Requisition | undefined {
  return rows.filter((row) => row.kind === "SR" && row.status !== "Draft" && row.status !== "Completed" &&
    row.data.items?.some((line) => line.sku === item.id || line.name.trim().toLowerCase() === item.name.trim().toLowerCase()))
    .sort((a, b) => b.id - a.id)[0];
}

/** Stock onboard as the request form shows it. Blank when the item is not in the list or stock is not loaded. */
export function remainingOnboard(stock: InventoryReview | null, item: string, boat: number): string {
  return stock && stockItems.some((entry) => entry.id === item) ? String(stockBalance(stock, item, `Sedar ${boat}`)) : "";
}

const isOilFilter = (item: StockItem) => item.category === "Filters" && !/fuel|hydraulic|air/i.test(item.name) && /oil fi?l|\bC-\d{3,4}\b/i.test(item.name);
const isAirFilter = (item: StockItem) => item.category === "Filters" && /air filter/i.test(item.name);
const isLubeOil = (item: StockItem) => /^lube oil #/i.test(item.name);
/** What a checklist task may use up. The list does not say which engine a part fits, so the crew still checks the part number. */
export function taskSupplies(task: string): { label: string; labelFilipino: string; matches: (item: StockItem) => boolean } | null {
  const changes = /\b(change|renew|replace)\b/i.test(task);
  if (changes && /lube oil and filter/i.test(task)) return { label: "oil filters or lube oil", labelFilipino: "oil filter o lube oil", matches: (item) => isOilFilter(item) || isLubeOil(item) };
  if (changes && /lube oil filter/i.test(task)) return { label: "oil filters", labelFilipino: "oil filter", matches: isOilFilter };
  if (/air filter|turbocharger suction filter/i.test(task)) return { label: "air filters", labelFilipino: "air filter", matches: isAirFilter };
  return null;
}
export type SupplyOnboard = { item: StockItem; balance: number; low: boolean };
export function suppliesOnboard(stock: InventoryReview, task: string, boat: number): SupplyOnboard[] {
  const supplies = taskSupplies(task), location = `Sedar ${boat}`;
  if (!supplies) return [];
  const carried = new Set(allocatedItems(stock, location));
  return stockItems.filter((item) => supplies.matches(item) && (carried.has(item.id) || minimumFor(stock, item.id, location) !== undefined)).map((item) => {
    const balance = stockBalance(stock, item.id, location);
    return { item, balance, low: balance <= 0 || reachedMinimum(balance, minimumFor(stock, item.id, location)) };
  });
}
