import { expiryDays, type RecordItem } from "./mock";

/** Mandated onboard safety drills for M/TUG Sedar 1 and their SMS cadence. */
export type DrillCadence = "Monthly" | "Every 3 Months" | "Every 6 Months" | "Annually";

export type DrillDef = {
  id: string;
  name: string;
  cadence: DrillCadence;
  /** Months added to the last conducted date to derive the next due date. */
  months: number;
  /** Days since the seeded record book says the drill was last conducted. */
  seededDaysAgo: number;
};

export const DRILL_CADENCES: DrillCadence[] = [
  "Monthly",
  "Every 3 Months",
  "Every 6 Months",
  "Annually",
];

export const SAFETY_DRILLS: DrillDef[] = [
  { id: "fire-drill", name: "Fire Drill", cadence: "Monthly", months: 1, seededDaysAgo: 12 },
  { id: "abandon-ship", name: "Abandon Ship", cadence: "Monthly", months: 1, seededDaysAgo: 40 },
  { id: "steering-gear", name: "Steering", cadence: "Every 3 Months", months: 3, seededDaysAgo: 40 },
  { id: "oil-spill", name: "Oil Spill", cadence: "Every 3 Months", months: 3, seededDaysAgo: 60 },
  { id: "pirate-attack", name: "Pirate Attack", cadence: "Every 3 Months", months: 3, seededDaysAgo: 84 },
  { id: "man-overboard", name: "Man Overboard", cadence: "Every 6 Months", months: 6, seededDaysAgo: 90 },
  { id: "collision", name: "Collision", cadence: "Every 6 Months", months: 6, seededDaysAgo: 100 },
  { id: "grounding", name: "Grounding", cadence: "Every 6 Months", months: 6, seededDaysAgo: 120 },
  { id: "total-power-blackout", name: "Total Power Blackout", cadence: "Every 6 Months", months: 6, seededDaysAgo: 150 },
  { id: "bomb-threat", name: "Bomb Threat", cadence: "Every 6 Months", months: 6, seededDaysAgo: 176 },
  { id: "unauthorized-person", name: "Unauthorized Person", cadence: "Annually", months: 12, seededDaysAgo: 180 },
];

export type DrillStatus = "Current" | "Due Soon" | "Overdue";

/** A drill inside this many days of its due date is flagged for the crew. */
const DUE_SOON_DAYS = 14;

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toYmd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toYmd(date);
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
  lastConducted: string;
  nextDue: string;
  status: DrillStatus;
  logged: boolean;
};

/**
 * The 11 mandated drills with the latest recorded log applied on top of the
 * seeded record book, so logging a drill moves its dates and status.
 */
export function buildDrillBook(records: RecordItem[]): DrillBookEntry[] {
  const logs = records.filter((record) => record.section === "drills" && record.drill);
  return SAFETY_DRILLS.map((def) => {
    const log = logs
      .filter((record) => record.name === def.name)
      .sort((a, b) => (a.drill!.conductedAt < b.drill!.conductedAt ? 1 : -1))[0];
    const lastConducted = log ? log.drill!.conductedAt.slice(0, 10) : daysAgo(def.seededDaysAgo);
    const nextDue = log ? log.drill!.nextDue : drillNextDue(lastConducted, def.months);
    return { def, lastConducted, nextDue, status: drillStatus(nextDue), logged: Boolean(log) };
  });
}

export type DrillSummary = { total: number; overdue: number; dueSoon: number; current: number };

export function summarizeDrillBook(book: DrillBookEntry[]): DrillSummary {
  return {
    total: book.length,
    overdue: book.filter((entry) => entry.status === "Overdue").length,
    dueSoon: book.filter((entry) => entry.status === "Due Soon").length,
    current: book.filter((entry) => entry.status === "Current").length,
  };
}

/** Drills that need doing, in the shape the Overview, bell and fleet pages count. Only M/TUG Sedar 1 keeps a drill book so far. */
export function drillAlerts(records: RecordItem[]): RecordItem[] {
  return buildDrillBook(records.filter((record) => record.boat === 1)).filter((entry) => entry.status !== "Current").map((entry): RecordItem => ({
    id: `drill-due:${entry.def.id}`, boat: 1, section: "drills", name: `${entry.def.name.replace(/ drill$/i, "")} drill`, detail: `${entry.def.cadence} safety drill`, days: expiryDays(entry.nextDue), history: [],
  }));
}
export const isDrillAlert = (id: string) => id.startsWith("drill-due:");
