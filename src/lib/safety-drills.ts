import { boats, expiryDays, type RecordItem } from "./mock";

/** SEDAR's list of safety drills and how often every boat holds them. */
export type DrillCadence = "Monthly" | "Every 3 Months" | "Every 6 Months" | "Annually";

export type DrillDef = {
  id: string;
  name: string;
  cadence: DrillCadence;
  /** Months added to the last conducted date to derive the next due date. */
  months: number;
};

export const DRILL_CADENCES: DrillCadence[] = [
  "Monthly",
  "Every 3 Months",
  "Every 6 Months",
  "Annually",
];

export const SAFETY_DRILLS: DrillDef[] = [
  { id: "fire-drill", name: "Fire Drill", cadence: "Monthly", months: 1 },
  { id: "abandon-ship", name: "Abandon Ship", cadence: "Monthly", months: 1 },
  { id: "steering-gear", name: "Steering", cadence: "Every 3 Months", months: 3 },
  { id: "oil-spill", name: "Oil Spill", cadence: "Every 3 Months", months: 3 },
  { id: "pirate-attack", name: "Pirate Attack", cadence: "Every 3 Months", months: 3 },
  { id: "man-overboard", name: "Man Overboard", cadence: "Every 6 Months", months: 6 },
  { id: "collision", name: "Collision", cadence: "Every 6 Months", months: 6 },
  { id: "grounding", name: "Grounding", cadence: "Every 6 Months", months: 6 },
  { id: "total-power-blackout", name: "Total Power Blackout", cadence: "Every 6 Months", months: 6 },
  { id: "bomb-threat", name: "Bomb Threat", cadence: "Every 6 Months", months: 6 },
  { id: "unauthorized-person", name: "Unauthorized Person", cadence: "Annually", months: 12 },
];

export type DrillStatus = "Current" | "Due Soon" | "Overdue" | "Not recorded";

/** A drill inside this many days of its due date is flagged for the crew. */
const DUE_SOON_DAYS = 14;

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toYmd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Adds whole months to a `yyyy-mm-dd` date, clamping to the target month's last day. */
export function addMonths(ymd: string, months: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  const target = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toYmd(target);
}

export function drillNextDue(lastConducted: string, months: number): string {
  return addMonths(lastConducted, months);
}

export function drillStatus(nextDue: string, now = new Date()): DrillStatus {
  const today = toYmd(now);
  if (nextDue < today) return "Overdue";
  const [dueYear, dueMonth, dueDay] = nextDue.split("-").map(Number);
  const daysLeft = Math.round(
    (new Date(dueYear, dueMonth - 1, dueDay).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000,
  );
  return daysLeft <= DUE_SOON_DAYS ? "Due Soon" : "Current";
}

/** `2026-12-05` → `05 Dec 2026`. */
export function formatDrillDate(ymd: string): string {
  const [year, month, day] = ymd.split("-").map(Number);
  if (!year || !month || !day) return "—";
  return `${String(day).padStart(2, "0")} ${MONTHS_SHORT[month - 1]} ${year}`;
}

export type DrillBookEntry = {
  def: DrillDef;
  /** Both dates are empty until the boat records this drill for the first time. */
  lastConducted: string;
  nextDue: string;
  status: DrillStatus;
  logged: boolean;
};

/** One boat's drills with the latest record of each. A drill that was never recorded has no dates, rather than a guess. */
export function buildDrillBook(records: RecordItem[]): DrillBookEntry[] {
  const logs = records.filter((record) => record.section === "drills" && record.drill);
  return SAFETY_DRILLS.map((def) => {
    const log = logs
      .filter((record) => record.name === def.name)
      .sort((a, b) => (a.drill!.conductedAt < b.drill!.conductedAt ? 1 : -1))[0];
    if (!log) return { def, lastConducted: "", nextDue: "", status: "Not recorded", logged: false };
    const nextDue = log.drill!.nextDue;
    return { def, lastConducted: log.drill!.conductedAt.slice(0, 10), nextDue, status: drillStatus(nextDue), logged: true };
  });
}

export type DrillSummary = { total: number; overdue: number; dueSoon: number; current: number; unrecorded: number };

export function summarizeDrillBook(book: DrillBookEntry[]): DrillSummary {
  return {
    total: book.length,
    overdue: book.filter((entry) => entry.status === "Overdue").length,
    dueSoon: book.filter((entry) => entry.status === "Due Soon").length,
    current: book.filter((entry) => entry.status === "Current").length,
    unrecorded: book.filter((entry) => entry.status === "Not recorded").length,
  };
}

export const drillTitle = (def: DrillDef) => `${def.name.replace(/ drill$/i, "")} drill`;
/** Drills that need doing, in the shape the Overview, bell and fleet pages count. Drills never recorded are not called late. */
export function drillAlerts(records: RecordItem[]): RecordItem[] {
  return boats.flatMap((boat) => buildDrillBook(records.filter((record) => record.boat === boat)).filter((entry) => entry.status === "Overdue" || entry.status === "Due Soon").map((entry): RecordItem => ({
    id: `drill-due:${boat}:${entry.def.id}`, boat, section: "drills", name: drillTitle(entry.def), detail: `${entry.def.cadence} safety drill`, days: expiryDays(entry.nextDue), history: [],
  })));
}
export const isDrillAlert = (id: string) => id.startsWith("drill-due:");
/** The drill an alert is about. */
export const alertDrill = (id: string) => id.split(":").at(-1) || "";

export type CrewDrill = { def: DrillDef; joined?: string; missed?: string };
/** Drills where this person's attendance was ticked or unticked. `missed` is set only when they were absent from the latest one. */
export function crewDrills(records: RecordItem[], person: RecordItem): CrewDrill[] {
  const logs = records.filter((record) => record.section === "drills" && record.drill?.present).sort((a, b) => b.drill!.conductedAt.localeCompare(a.drill!.conductedAt));
  return SAFETY_DRILLS.flatMap((def) => {
    const mine = logs.filter((record) => record.name === def.name && [...record.drill!.present!, ...record.drill!.absent || []].some((item) => item.id === person.id));
    if (!mine.length) return [];
    const was = (record: RecordItem) => record.drill!.present!.some((item) => item.id === person.id), day = (record?: RecordItem) => record?.drill!.conductedAt.slice(0, 10);
    return [{ def, joined: day(mine.find(was)), missed: was(mine[0]) ? undefined : day(mine[0]) }];
  });
}
/** The attendance part of a drill record. Names are kept as they were, in case someone later leaves the boat. */
export function attendance(crew: RecordItem[], absent: string[]) {
  if (!crew.length) return {};
  const list = (gone: boolean) => crew.filter((person) => absent.includes(person.id) === gone).map(({ id, name }) => ({ id, name }));
  return { present: list(false), absent: list(true), crewCount: list(false).length };
}
