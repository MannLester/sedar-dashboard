import { allocatedItems, flaggedLocations, locations, minimumFor, stockBalance, stockItems, type InventoryReview } from "./inventory-review";
import type { RecordItem } from "./mock";

/** Tells the bell and sidebar on this tab that a request was just received. */
export const requestsChangeEvent = "sedar-requests-change";
export const requestsChanged = () => window.dispatchEvent(new Event(requestsChangeEvent));

export type StockAlert = { id: string; item: string; name: string; location: string; balance: number; unit: string; status: "Out of stock" | "Low stock" };
/** One alert per item and location that reached its minimum: empty ones first, then lowest first. */
export function stockAlerts(state: InventoryReview, month: string): StockAlert[] {
  return stockItems.flatMap((item) => flaggedLocations(state, item.id, month).map(({ location, balance }): StockAlert => ({
    id: `${item.id}:${location}`, item: item.id, name: item.name, location, balance, unit: item.unit, status: balance <= 0 ? "Out of stock" : "Low stock",
  }))).sort((a, b) => a.balance - b.balance || a.name.localeCompare(b.name));
}

/** Each boat's stock in the shape the fleet pages count, so every page reads the same shared inventory. */
export function boatStockRecords(state: InventoryReview): RecordItem[] {
  return locations.filter((location) => location !== "Supply room").flatMap((location) => {
    const boat = Number(location.replace("Sedar ", ""));
    const carried = new Set(allocatedItems(state, location));
    return stockItems.filter((item) => carried.has(item.id) || minimumFor(state, item.id, location) !== undefined).map((item): RecordItem => ({
      id: `stock:${boat}:${item.id}`, boat, section: "consumables", name: item.name, detail: item.unit,
      quantity: stockBalance(state, item.id, location), threshold: minimumFor(state, item.id, location), history: [],
    }));
  });
}
export const stockRecordItem = (id: string) => id.startsWith("stock:") ? id.split(":").slice(2).join(":") : null;
