import type { RecordItem } from "./mock";

export function stockGroup(record: RecordItem) {
  if (!Number.isFinite(record.quantity) || record.quantity! < 0) return "Not recorded";
  if (record.quantity === 0) return "Out of stock";
  if (!Number.isFinite(record.threshold) || record.threshold! < 0) return "Not recorded";
  return record.quantity! < record.threshold! ? "Low stock" : "Enough";
}

export function compareStockUrgency(a: RecordItem, b: RecordItem) {
  const rank = { "Out of stock": 0, "Low stock": 1, "Not recorded": 2, Enough: 3 };
  return rank[stockGroup(a)] - rank[stockGroup(b)] ||
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}
