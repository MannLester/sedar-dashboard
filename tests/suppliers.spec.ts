import { fillMinimums, openingInventory, stockBalance } from "../src/lib/inventory-review";
import { refreshStartingSuppliers } from "../src/lib/suppliers";
import { test, expect } from "@playwright/test";
import { stockItems } from "../src/lib/inventory-review";
import { initialSuppliers, itemsForSupplier, linkItems, lowestPrice, removeLink, removeSupplier, saveLink, saveSupplier, suppliersForItem, setPreferred, type SupplierBook } from "../src/lib/suppliers";

const supplier = (id: string, name: string) => ({ id, name, contact: "", phone: "", email: "", address: "", notes: "" });
const [first, second] = stockItems;
const book: SupplierBook = { suppliers: [supplier("a", "Alpha"), supplier("b", "Bravo"), supplier("c", "Charlie")], links: [] };

test("one item can have several suppliers, preferred first and then cheapest", () => {
  let next = saveLink(book, "a", first.id, { price: 850, leadDays: 3, preferred: true });
  next = saveLink(next, "c", first.id, { price: 810, leadDays: 5, preferred: false });
  next = saveLink(next, "b", first.id, { price: 790, leadDays: 10, preferred: false });
  expect(suppliersForItem(next, first.id).map((row) => row.supplier.id)).toEqual(["a", "b", "c"]);
  expect(lowestPrice(next, first.id)).toBe(790);
  expect(suppliersForItem(next, second.id)).toEqual([]);
});

test("an item keeps at most one preferred supplier without affecting other items", () => {
  let next = saveLink(book, "a", first.id, { preferred: true });
  next = saveLink(next, "a", second.id, { preferred: true });
  next = saveLink(next, "b", first.id, { preferred: true });
  const preferred = (state: SupplierBook, item: string) => state.links.filter((l) => l.itemId === item && l.preferred).map((l) => l.supplierId);
  expect(preferred(next, first.id)).toEqual(["b"]);
  expect(preferred(next, second.id)).toEqual(["a"]);
  next = setPreferred(next, "a", first.id, true);
  expect(preferred(next, first.id)).toEqual(["a"]);
  expect(preferred(setPreferred(next, "a", first.id, false), first.id)).toEqual([]);
});

test("adding items in bulk keeps the prices already recorded", () => {
  const priced = saveLink(book, "a", first.id, { price: 100, preferred: true });
  const next = linkItems(priced, "a", [first.id, second.id, second.id]);
  expect(itemsForSupplier(next, "a").map((row) => row.item.id)).toEqual([first.id, second.id]);
  expect(next.links[0]).toEqual(priced.links[0]);
});

test("removing a link or supplier leaves the rest in place", () => {
  const next = linkItems(linkItems(book, "a", [first.id, second.id]), "b", [first.id]);
  expect(itemsForSupplier(removeLink(next, "a", first.id), "a").map((row) => row.item.id)).toEqual([second.id]);
  const removed = removeSupplier(next, "a");
  expect(removed.suppliers.map((s) => s.id)).toEqual(["b", "c"]);
  expect(removed.links.map((l) => l.supplierId)).toEqual(["b"]);
});

test("blank or duplicate names and invalid terms are rejected", () => {
  expect(() => saveSupplier(book, supplier("d", "  "))).toThrow("supplier name");
  expect(() => saveSupplier(book, supplier("d", " alpha "))).toThrow("already on the list");
  expect(() => saveLink(book, "a", first.id, { price: -1, preferred: false })).toThrow("valid price");
  expect(() => saveLink(book, "a", first.id, { leadDays: 1.5, preferred: false })).toThrow("whole days");
  expect(() => saveLink(book, "a", "missing", { preferred: false })).toThrow("from the list");
});

test("sample data is labelled and only refers to catalogue items", () => {
  expect(initialSuppliers.suppliers.every((s) => s.sample && s.email.endsWith(".example"))).toBe(true);
  expect(initialSuppliers.links.every((l) => stockItems.some((i) => i.id === l.itemId))).toBe(true);
  expect(suppliersForItem(initialSuppliers, stockItems.find((i) => i.category === "Filters")!.id).length).toBe(2);
});

test("old placeholder supplier names are replaced, edited ones are kept", () => {
  const old = { ...initialSuppliers, suppliers: initialSuppliers.suppliers.map((s, i) => ({ ...s, name: i ? `Sample ${i}` : "Our Own Supplier" })) };
  const fresh = refreshStartingSuppliers(old);
  expect(fresh.suppliers.map((s) => s.name)).toEqual(["Our Own Supplier", ...initialSuppliers.suppliers.slice(1).map((s) => s.name)]);
  expect(refreshStartingSuppliers(fresh)).toBe(fresh);
});
test("starting minimums leave existing ones alone and flag only a few items", () => {
  const state = { ...openingInventory(), minimums: { "FF5206:Sedar 1": 99 } }, filled = fillMinimums(state);
  expect(filled.minimums!["FF5206:Sedar 1"]).toBe(99);
  expect(fillMinimums(filled)).toBe(filled);
  const low = Object.entries(filled.minimums!).filter(([key, minimum]) => { const [item, location] = key.split(":"); return stockBalance(filled, item, location) <= minimum; }).length;
  expect(low).toBeGreaterThan(0); expect(low).toBeLessThan(Object.keys(filled.minimums!).length / 4);
});
