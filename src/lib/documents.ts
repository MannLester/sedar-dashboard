import { daysLeft, expiryBase, type RecordItem } from "./mock";

export type DocumentFilter = "All" | "Expired" | "Expiring soon" | "Valid" | "No expiry";
export function documentGroup(record: RecordItem, day?: string): Exclude<DocumentFilter, "All"> {
  const left = daysLeft(record, day);
  if (left === undefined) return "No expiry";
  if (left < 0) return "Expired";
  if (left <= 30) return "Expiring soon";
  return "Valid";
}

export function documentExpiry(record: RecordItem): Date | undefined {
  if (record.days === undefined) return undefined;
  return new Date(Date.parse(`${expiryBase}T12:00:00Z`) + record.days * 86400000);
}
