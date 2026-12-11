import type { RecordItem } from "./mock";

export function remainingHours(record: RecordItem): number | undefined {
  if (!Number.isFinite(record.hours) || !Number.isFinite(record.next)) return undefined;
  return record.next! - record.hours!;
}

export function maintenanceGroup(record: RecordItem) {
  if(record.issues?.length)return "Issue found";
  const remaining = remainingHours(record);
  if (remaining === undefined) return "Not recorded";
  if (remaining <= 0) return "Due now";
  return remaining <= 50 ? "Due soon" : "Not due";
}
