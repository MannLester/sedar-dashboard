import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { applyDelivery } from "../src/lib/delivery-stock";
import { initialInventory, stockBalance, stockHistory, type InventoryReview } from "../src/lib/inventory-review";
import { deliveredAmount, deliveryComplete, stillToCome } from "../src/lib/material-request";
import { applyStockOperation } from "../src/lib/stock-operations";

const filter = { sku: "FF5206", name: "Fleet Guard - FF5206", quantity: 5, unit: "units", current: 0, minimum: 0, remarks: "" };
const came = { received: true, photo: "x", at: "2026-12-20T01:00:00Z", by: "crew" };
const reply = (action: "resend" | "close") => ({ action, note: "n", at: "2026-12-20T02:00:00Z", by: "office" });
const count = (n: number) => ({ type: "count" as const, count: n, note: "n" });
const request = (items: object[], delivered: object[], id = 12) => ({ id, boat: 1, kind: "SR", status: "Approved", data: { title: "x", items, materialForm: {}, delivery: { version: 1, items: Object.fromEntries(delivered.map((item, index) => [index, item])) } } }) as unknown as Requisition;
const at = (state: InventoryReview) => ["Supply room", "Sedar 1", "Sedar 2"].map((place) => stockBalance(state, "FF5206", place));

test("a delivery leaves the Supply room, reaches the boat, and is never counted twice", () => {
  const row = request([filter], [came]), first = applyDelivery(initialInventory, row, "crew@sedar.com");
  expect([at(initialInventory), at(first.state)]).toEqual([[20, 5, 0], [15, 10, 0]]);
  expect(first.lines).toEqual([{ index: 0, supply: 5, direct: 0 }]);
  expect(stockHistory(first.state, "FF5206", "Sedar 1")[0].after).toMatchObject({ incoming: 5, reference: "SR-12", remarks: "Supply request delivered" });
  const again = applyDelivery(first.state, row, "office@sedar.com");
  expect(again.state).toBe(first.state);
  expect(again.lines).toEqual(first.lines);
});
test("when the Supply room shows too few, the boat still gets everything and the rest is reported", () => {
  const { state, lines } = applyDelivery(initialInventory, request([{ ...filter, quantity: 23 }], [came]), "crew");
  expect([at(state), lines]).toEqual([[0, 28, 0], [{ index: 0, supply: 20, direct: 3 }]]);
  expect(applyDelivery(state, request([{ ...filter, quantity: 23 }], [came]), "crew").lines).toEqual(lines);
});
test("only what really arrived is counted, across every round", () => {
  const resent = { received: false, at: "", by: "", past: [{ problem: count(3), reportedAt: "", reply: reply("resend") }] };
  const amount = (item: object) => deliveredAmount(request([filter], [item]), 0);
  expect(stillToCome(request([filter], [resent]), 0)).toBe(2);
  expect(amount(resent)).toBe(3);
  expect(amount({ ...resent, ...came })).toBe(5);
  expect(amount({ ...resent, problem: count(1), reportedAt: "x", reply: reply("close") })).toBe(4);
  expect(amount({ received: false, problem: { type: "broken", note: "n" }, photo: "x", reportedAt: "x", reply: reply("close") })).toBe(0);
  expect(amount({ received: false, problem: count(7), photo: "x", reportedAt: "x", reply: reply("close") })).toBe(7);
  expect(deliveryComplete(request([filter], [resent]))).toBe(false);
});
test("lines that cannot be counted are reported and do not stop the others", () => {
  const { state, lines } = applyDelivery(initialInventory, request([{ ...filter, sku: "REQUEST-1", name: "Ladder" }, { ...filter, unit: "drums" }, { ...filter, quantity: 1.5 }, { ...filter, sku: "", unit: "PCS" }], [came, came, came, came]), "crew");
  expect(lines.map((line) => line.skipped || line.supply)).toEqual(["not-listed", "unit", "amount", 5]);
  expect(at(state)).toEqual([15, 10, 0]);
});
test("only the office can switch automatic updates", () => {
  const office = { kind: "manager", manage: true, use: true, request: true } as const, boat = { kind: "boat", location: "Sedar 1", manage: false, use: true, request: true } as const;
  expect(applyStockOperation(initialInventory, { type: "deliveries", on: false }, "a", office).deliveriesMoveStock).toBe(false);
  expect(() => applyStockOperation(initialInventory, { type: "deliveries", on: false }, "a", boat)).toThrow("read-only");
  expect(() => applyStockOperation(initialInventory, { type: "delivery", request: 12 } as never, "a", office)).toThrow("Unknown");
});
