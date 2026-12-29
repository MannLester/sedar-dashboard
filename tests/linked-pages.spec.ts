import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { initialInventory, stockBalance, stockItems } from "../src/lib/inventory-review";
import { openRequestFor, remainingOnboard, requestItemsUrl, requestUrl, suppliesOnboard, taskSupplies } from "../src/lib/linked-pages";

const crew = { assignedVessel: "sedar-1" } as const;
const item = stockItems[0];
const row = (id: number, status: string, sku = item.id, name = item.name) => ({ id, boat: 1, kind: "SR", status, data: { title: "x", items: [{ sku, name, quantity: 1, unit: "pcs", current: 0, minimum: 0 }] } }) as Requisition;

test("links carry the items and the request they are about", () => {
  expect(requestItemsUrl(crew, 1, ["FF5206", "A4"])).toBe("/boats/sedar-1/requisitions/new?type=SR&item=FF5206&item=A4");
  expect(requestUrl(crew, 1, "SR", 12)).toBe("/boats/sedar-1/requisitions?type=SR&request=12");
});
test("an item counts as requested until it arrives, by code or by typed name", () => {
  expect(openRequestFor([row(1, "Draft"), row(2, "Completed")], item)).toBeUndefined();
  expect(openRequestFor([row(3, "Pending Approval"), row(5, "Approved"), row(4, "Pending Approval")], item)?.id).toBe(5);
  expect(openRequestFor([row(6, "Pending Approval", "REQUEST-1", item.name.toUpperCase())], item)?.id).toBe(6);
  expect(openRequestFor([row(7, "Pending Approval", "A4", "Bondpaper A4")], item)).toBeUndefined();
});
test("remaining on board comes from that boat, and stays blank when unknown", () => {
  expect(remainingOnboard(initialInventory, item.id, 1)).toBe(String(stockBalance(initialInventory, item.id, "Sedar 1")));
  expect(remainingOnboard(initialInventory, "not-listed", 1)).toBe("");
  expect(remainingOnboard(null, item.id, 1)).toBe("");
});
test("only tasks that use filters or oil list supplies, and only the right kind", () => {
  expect(taskSupplies("Test low lube oil pressure alarm")).toBeNull();
  expect(taskSupplies("Drain and inspect lube oil suction strainer")).toBeNull();
  const kinds = (task: string) => stockItems.filter(taskSupplies(task)!.matches).map((entry) => entry.name);
  const oil = kinds("Change main engine lube oil filter elements");
  expect(oil).toEqual(expect.arrayContaining(["Sakura- Oil Filter C-5715", "Sakura-Oil Filter O-5215", "Lube oil Fliter C-1026 - Sakura", "C-101"]));
  expect(oil.filter((name) => /fuel|hydraulic|air|#/i.test(name))).toEqual([]);
  expect(kinds("Inspect generator air filter and clean")).toEqual(["Sakura-air Filter A-8505"]);
  expect(kinds("Change generator lube oil and filter elements")).toContain("Lube oil # 40 / USA");
  expect(suppliesOnboard(initialInventory, "Change main engine lube oil filter elements", 1).map((entry) => entry.item.name)).toEqual(["Sakura- Oil Filter C-5715"]);
});
