import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { quantityProblem, requestStep } from "../src/lib/captain-requests";

const row = (kind: "SR" | "SJR", status: string, data = {}) => ({ id: 1, boat: 1, kind, status, data: { title: "x", ...data } }) as Requisition;
const form = { materialForm: { purpose: "x" } }, receipt = { materialReceipt: { at: "2026-12-30T00:00:00Z" } };
test("a captain can confirm an arrival or repair only once the office has acted", () => {
  const step = (item: Requisition) => [requestStep(item).step, !!requestStep(item).confirm];
  expect(step(row("SR", "Pending Approval", form))).toEqual(["waiting", false]);
  expect(step(row("SR", "Pending Approval", { ...form, ...receipt }))).toEqual(["waiting", false]);
  expect(step(row("SR", "Approved", { ...form, ...receipt }))).toEqual(["open", false]);
  expect(step(row("SJR", "Pending Approval"))).toEqual(["waiting", false]);
  expect(step(row("SJR", "Approved"))).toEqual(["open", true]);
  expect(step(row("SR", "Completed", { ...form, ...receipt }))).toEqual(["done", false]);
  expect(step(row("SJR", "Draft"))).toEqual(["draft", false]);
});
test("counted goods need whole numbers; liters do not", () => {
  expect([quantityProblem("", "pcs"), quantityProblem("0", "L"), quantityProblem("1.5", "pcs")].every(Boolean)).toBe(true);
  expect([quantityProblem("2", "pcs"), quantityProblem("1.5", "L")]).toEqual([null, null]);
});
