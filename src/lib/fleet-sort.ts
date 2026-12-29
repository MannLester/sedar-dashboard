import { daysLeft, status, type RecordItem } from "./mock";

export type FleetSort = "name" | "urgent";
type SortableVessel = { name: string; issues: RecordItem[] };

export function compareFleetVessels(a: SortableVessel, b: SortableVessel, sort: FleetSort): number {
  const byName = () => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  if (sort === "name") return byName();

  const urgency = (vessel: SortableVessel) => {
    const expired = vessel.issues.filter((record) => status(record) === "red");
    return {
      severity: expired.length ? 0 : vessel.issues.length ? 1 : 2,
      oldestExpiry: expired.length ? Math.min(...expired.map((record) => daysLeft(record) ?? 0)) : 0,
    };
  };
  const first = urgency(a);
  const second = urgency(b);
  // Days and engine hours are different units: only compare dates for expired
  // records. Otherwise prioritize the number of outstanding items, then name.
  return first.severity - second.severity ||
    first.oldestExpiry - second.oldestExpiry ||
    b.issues.length - a.issues.length ||
    byName();
}
