import { test, expect } from "@playwright/test";
import { boatStockRecords, stockRecordItem } from "../src/lib/inventory-alerts";
import { initialInventory, locations, stockBalance, stockHistory, type InventoryReview } from "../src/lib/inventory-review";
import { label, status } from "../src/lib/mock";
import { applyStockOperation, stockVisibleTo, type StockOperation } from "../src/lib/stock-operations";
import { applySupplierOperation, initialSuppliers, suppliersForItem } from "../src/lib/suppliers";

const manager = { kind: "manager", manage: true, use: true, request: true } as const;
const crew = { kind: "boat", location: "Sedar 1", manage: false, use: true, request: true } as const;
const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const entry = { type: "entry", item: "FF5206", location: "Supply room", details: "Sedar 1", incoming: 0, outgoing: 4, date: day, remarks: "On stock", reference: "" } as const;
const act = (state: InventoryReview, operation: StockOperation, who: typeof manager | typeof crew = manager) => applyStockOperation(state, operation, who === manager ? "manager@example.com" : "crew@example.com", who);
const at = (state: InventoryReview, location: string) => stockBalance(state, "FF5206", location);

test("a transfer moves both locations and records who did it", () => {
  const next = act(initialInventory, entry);
  expect([at(next, "Supply room"), at(next, "Sedar 1")]).toEqual([16, 9]);
  expect(next.movements.at(-1)!.actor).toBe("manager@example.com");
});

test("crew can only record their own boat's usage", () => {
  const usage = { ...entry, location: "Sedar 1", details: "Sedar 1", outgoing: 2 };
  expect(at(act(initialInventory, usage, crew), "Sedar 1")).toBe(3);
  expect(() => act(initialInventory, { ...usage, location: "Sedar 2", details: "Sedar 2" }, crew)).toThrow("read-only");
  expect(() => act(initialInventory, entry, crew)).toThrow("read-only");
  expect(() => act(initialInventory, { ...usage, incoming: 5 }, crew)).toThrow("own onboard usage");
  expect(() => act(initialInventory, { ...usage, details: "Supply room" }, crew)).toThrow("own onboard usage");
  expect(() => act(initialInventory, { type: "location", item: "FF5206", location: "Sedar 1", seen: 5, count: 9, reason: "Found" }, crew)).toThrow("read-only");
  const saved = act(initialInventory, usage, crew);
  expect(() => act(saved, { ...usage, type: "edit", id: saved.movements.at(-1)!.id, version: 0, reason: "x" }, crew)).toThrow("read-only");
});

test("two people using the last stock cannot take it below zero", () => {
  const first = act(initialInventory, { ...entry, outgoing: 15 });
  expect(() => act(first, { ...entry, outgoing: 15 })).toThrow("Not enough stock");
});

test("stale screens cannot undo someone else's change", () => {
  const moved = act(initialInventory, entry);
  // Only the minimum was meant to change, but the screen still showed the old balance of 5.
  expect(() => act(moved, { type: "location", item: "FF5206", location: "Sedar 1", seen: 5, count: 5, minimum: 2, reason: "" })).toThrow("changed to 9");
  const id = moved.movements.at(-1)!.id;
  const edited = act(moved, { ...entry, type: "edit", id, version: 0, outgoing: 3, reason: "Miscounted" });
  expect(at(edited, "Sedar 1")).toBe(8);
  expect(() => act(edited, { ...entry, type: "edit", id, version: 0, outgoing: 1, reason: "Old screen" })).toThrow("Someone else changed");
});

test("malformed requests are refused", () => {
  expect(() => act(initialInventory, { ...entry, remarks: "x".repeat(5000) })).toThrow("too long");
  expect(() => act(initialInventory, { ...entry, date: "yesterday" })).toThrow("valid date");
  expect(() => act(initialInventory, { type: "wipe" } as unknown as StockOperation)).toThrow("Unknown");
});

test("a boat sees its own stock and history but no other location's balances", () => {
  const moved = act(act(initialInventory, entry), { type: "location", item: "FF5206", location: "Supply room", seen: 16, count: 16, minimum: 10, reason: "" });
  const mine = stockVisibleTo(moved, ["Sedar 1"]);
  expect(at(mine, "Sedar 1")).toBe(9);
  expect(stockHistory(mine, "FF5206", "Sedar 1").length).toBe(1);
  expect(JSON.stringify(mine.minimums)).toBe("{}");
  expect(mine.movements.every((row) => [row.from, row.to].includes("Sedar 1"))).toBe(true);
  expect(Object.keys(mine.movements.at(-1)!.createdSnapshots!)).toEqual(["Sedar 1"]);
  expect(stockVisibleTo(moved, locations)).toBe(moved);
});

test("fleet pages count shortages from the shared stock", () => {
  const boat1 = (state: InventoryReview) => boatStockRecords(state).filter((row) => row.boat === 1);
  expect(boat1(initialInventory).length).toBe(6);
  expect(boat1(initialInventory).filter((row) => status(row) !== "green")).toEqual([]);
  const low = boat1(act(initialInventory, { type: "location", item: "FF5206", location: "Sedar 1", seen: 5, count: 5, minimum: 5, reason: "" })).filter((row) => status(row) !== "green");
  expect(low.map((row) => [label(row), stockRecordItem(row.id)])).toEqual([["Low stock", "FF5206"]]);
});

test("supplier changes keep only known details and protect the sample label", () => {
  const input = { id: "new-1", name: " Real Parts ", contact: "", phone: "", email: "", address: "", notes: "", sample: true, secret: "x" };
  const book = applySupplierOperation(initialSuppliers, { type: "link", supplierId: "", itemId: "FF5206", terms: { price: 700, preferred: true }, newSupplier: input });
  const [top] = suppliersForItem(book, "FF5206");
  expect(top.supplier).toEqual({ id: "new-1", name: "Real Parts", contact: "", phone: "", email: "", address: "", notes: "" });
  expect(() => applySupplierOperation(book, { type: "items", supplierId: "gone", itemIds: ["FF5206"] })).toThrow("no longer");
  expect(() => applySupplierOperation(book, { type: "supplier", supplier: { ...input, notes: "x".repeat(300) } })).toThrow("too long");
});
