import type { InventoryCapabilities } from "./inventory-access";
import { editStockMovement, locations, postMovement, stockBalance, stockCardMovement, updateLocationStock, type InventoryReview, type StockMovement } from "./inventory-review";

type Entry = { item: string; location: string; details: string; incoming: number; outgoing: number; date: string; remarks: string; reference: string };
/** What a screen asks for. The server decides who did it and whether it is allowed. */
export type StockOperation =
  | ({ type: "entry" } & Entry)
  /** `version` is how many edits the person saw, so two people cannot overwrite each other's correction. */
  | ({ type: "edit"; id: string; version: number; reason: string } & Entry)
  /** Whether finished supply requests update the stock by themselves. */
  | { type: "deliveries"; on: boolean }
  /** `seen` is the balance on screen, so a stale count never undoes a movement made meanwhile. */
  | { type: "location"; item: string; location: string; seen: number; count: number; minimum?: number; reason: string };

const text = (value: unknown, max: number) => {
  if (typeof value !== "string" || value.length > max) throw Error("Some details are missing or too long. Check the entry and try again.");
  return value;
};

export function applyStockOperation(state: InventoryReview, operation: StockOperation, actor: string, capabilities: InventoryCapabilities): InventoryReview {
  if (operation.type === "deliveries") {
    if (!capabilities.manage) throw Error("You have read-only access.");
    return { ...state, deliveriesMoveStock: operation.on === true };
  }
  if (operation.type === "location") {
    if (!capabilities.manage) throw Error("You have read-only access.");
    const balance = stockBalance(state, text(operation.item, 80), text(operation.location, 40));
    if (balance !== operation.seen) throw Error(`Stock here changed to ${balance} while you were editing. Check the number and save again.`);
    return updateLocationStock(state, { item: operation.item, location: operation.location, count: operation.count, minimum: operation.minimum, reason: text(operation.reason, 200), actor });
  }
  if (operation.type !== "entry" && operation.type !== "edit") throw Error("Unknown stock change.");
  if (!(capabilities.manage || operation.type === "entry" && capabilities.use && operation.location === capabilities.location)) throw Error("You have read-only access.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(operation.date)) throw Error("Enter a valid date.");
  const movement = stockCardMovement({
    item: text(operation.item, 80), location: operation.location, details: operation.details, incoming: operation.incoming, outgoing: operation.outgoing,
    date: operation.date, actor, remarks: text(operation.remarks, 200), reference: text(operation.reference, 120),
  }, capabilities.manage);
  if (operation.type === "entry") return postMovement(state, movement);
  if ((state.movements.find((row) => row.id === operation.id)?.edits?.length || 0) !== operation.version) throw Error("Someone else changed this entry. Review the latest version before editing it.");
  return editStockMovement(state, operation.id, movement, text(operation.reason, 300));
}

const pick = <T,>(record: Record<string, T> | undefined, keep: (key: string) => boolean) => Object.fromEntries(Object.entries(record || {}).filter(([key]) => keep(key)));
/** Only what an account may see: a boat gets its own stock and history, not other locations' balances. */
export function stockVisibleTo(state: InventoryReview, allowed: string[]): InventoryReview {
  if (locations.every((location) => allowed.includes(location))) return state;
  const mine = (row: Pick<StockMovement, "from" | "to">) => [row.from, row.to].some((location) => !!location && allowed.includes(location));
  return {
    requests: [],
    allocations: pick(state.allocations, (location) => allowed.includes(location)),
    minimums: pick(state.minimums, (key) => allowed.includes(key.slice(key.lastIndexOf(":") + 1))),
    minimumEdits: (state.minimumEdits || []).filter((edit) => allowed.includes(edit.location)),
    movements: state.movements.filter((row) => mine(row) || row.edits?.some((edit) => mine(edit.previous))).map((row) => ({
      ...row,
      ...(row.createdSnapshots && { createdSnapshots: pick(row.createdSnapshots, (location) => allowed.includes(location)) }),
      ...(row.edits && { edits: row.edits.map((edit) => ({ ...edit, previous: { ...edit.previous, ...(edit.previous.createdSnapshots && { createdSnapshots: pick(edit.previous.createdSnapshots, (location) => allowed.includes(location)) }) }, ...(edit.snapshots && { snapshots: pick(edit.snapshots, (location) => allowed.includes(location)) }) })) }),
    })),
  };
}
