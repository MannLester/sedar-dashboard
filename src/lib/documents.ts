import { today, type RecordItem } from "./mock";

export type DocumentFilter = "All" | "Expired" | "Expiring soon" | "Valid" | "No expiry";
export function documentGroup(record: RecordItem): Exclude<DocumentFilter, "All"> {
  if (record.days === undefined) return "No expiry";
  if (record.days < 0) return "Expired";
  if (record.days <= 30) return "Expiring soon";
  return "Valid";
}

export function documentExpiry(record: RecordItem): Date | undefined {
  if (record.days === undefined) return undefined;
  return new Date(today.getTime() + record.days * 86400000);
}
