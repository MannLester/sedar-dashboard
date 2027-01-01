import type { Requisition } from "@/app/requisition-actions";
import { postMovement, stockBalance, stockItems, type InventoryReview, type StockItem } from "./inventory-review";
import { deliveredAmount } from "./material-request";

/** What one requested item did to the stock. `direct` came to the boat but was never counted in the Supply room. */
export type StockLine = { index: number; supply: number; direct: number; skipped?: "not-listed" | "unit" | "amount" };
/** pending: still to be moved. off: automatic updates were switched off. done: counted, and never counted again. */
export type DeliveryStock = { state: "pending" | "off" | "done"; at: string; by: string; lines?: StockLine[] };

const pieces = ["pc", "pcs", "piece", "pieces", "unit", "units"];
const plain = (unit: string) => { const text = unit.trim().toLowerCase().replace(/\.$/, ""); return pieces.includes(text) ? "pcs" : text.replace(/s$/, ""); };
/** The stock item a request line means, by its code or its exact name. */
export function stockItemFor(line: { sku: string; name: string }): StockItem | undefined {
  const name = line.name.trim().toLowerCase();
  return stockItems.find((item) => item.id === line.sku) || stockItems.find((item) => item.name.trim().toLowerCase() === name);
}
const day = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

/**
 * Takes what arrived out of the Supply room and adds it to the boat. The boat has the items either way, so when the
 * Supply room shows too few, the rest is added to the boat on its own and reported for the office to check.
 * Running it twice changes nothing the second time, because each line leaves a movement with a fixed id.
 */
export function applyDelivery(state: InventoryReview, row: Requisition, actor: string): { state: InventoryReview; lines: StockLine[] } {
  const boat = `Sedar ${row.boat}`, lines: StockLine[] = [];
  let next = state;
  (row.data.items || []).forEach((line, index) => {
    const amount = deliveredAmount(row, index);
    if (amount <= 0) return;
    const key = `delivery-${row.id}-${index}`, before = state.movements.filter((movement) => movement.id.startsWith(`${key}-`));
    if (before.length) {
      const moved = (kind: string) => before.find((movement) => movement.id === `${key}-${kind}`)?.quantity || 0;
      return lines.push({ index, supply: moved("supply"), direct: moved("direct") });
    }
    const item = stockItemFor(line);
    if (!item) return lines.push({ index, supply: 0, direct: 0, skipped: "not-listed" });
    if (plain(item.unit) !== plain(line.unit)) return lines.push({ index, supply: 0, direct: 0, skipped: "unit" });
    const supply = Math.min(amount, Math.max(0, stockBalance(next, item.id, "Supply room"))), direct = amount - supply;
    const post = (from: InventoryReview, kind: "supply" | "direct", quantity: number) => {
      if (!quantity) return from;
      const posted = postMovement(from, { item: item.id, quantity, type: kind === "supply" ? "Transfer" : "Receive", from: kind === "supply" ? "Supply room" : undefined, to: boat, date: day(), actor, remarks: kind === "supply" ? "Supply request delivered" : "Supply request delivered, not from Supply room count", reference: `SR-${row.id}` });
      return { ...posted, movements: posted.movements.map((movement, at) => at === posted.movements.length - 1 ? { ...movement, id: `${key}-${kind}` } : movement) };
    };
    // One line that cannot be counted must not stop the others.
    try { next = post(post(next, "supply", supply), "direct", direct); lines.push({ index, supply, direct }); }
    catch { lines.push({ index, supply: 0, direct: 0, skipped: "amount" }); }
  });
  return { state: next, lines };
}
