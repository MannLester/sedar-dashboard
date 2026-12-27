import { flaggedLocations, stockItems, type InventoryReview } from "./inventory-review";

export const inventoryStorageKey = "sedar-inventory-review-v1";
/** Browsers only announce storage changes to other tabs, so tell this one too. */
export const inventoryChangeEvent = "sedar-inventory-change";
export const inventoryChanged = () => window.dispatchEvent(new Event(inventoryChangeEvent));
export const requestsChangeEvent = "sedar-requests-change";
export const requestsChanged = () => window.dispatchEvent(new Event(requestsChangeEvent));

export type StockAlert = { id: string; item: string; name: string; location: string; balance: number; unit: string; status: "Out of stock" | "Low stock" };
/** One alert per item and location that reached its minimum: empty ones first, then lowest first. */
export function stockAlerts(state: InventoryReview, month: string): StockAlert[] {
  return stockItems.flatMap((item) => flaggedLocations(state, item.id, month).map(({ location, balance }): StockAlert => ({
    id: `${item.id}:${location}`, item: item.id, name: item.name, location, balance, unit: item.unit, status: balance <= 0 ? "Out of stock" : "Low stock",
  }))).sort((a, b) => a.balance - b.balance || a.name.localeCompare(b.name));
}
