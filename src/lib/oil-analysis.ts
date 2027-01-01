import { boats, boatStatus } from "./boats";
import { expiryDays, type OilTest, type RecordItem } from "./mock";

/** A sample can cover the whole boat or one engine, so a boat can use whichever it needs. */
export const oilEngines: { id: string; name: string; short: string }[] = [
  { id: "ALL", name: "Main engine oil, whole boat", short: "Whole boat" },
  { id: "ME-PORT", name: "Port main engine oil", short: "Port main engine" }, { id: "ME-STBD", name: "Starboard main engine oil", short: "Starboard main engine" },
  { id: "AUX-1", name: "Generator 1 oil", short: "Generator 1" }, { id: "AUX-2", name: "Generator 2 oil", short: "Generator 2" }, { id: "AUX-3", name: "Generator 3 oil", short: "Generator 3" },
];
export const oilEngine = (id: string) => oilEngines.find((engine) => engine.id === id) || oilEngines[0];
export const defaultOilMonths = 3;
export const oilRemarks = "Data are all within acceptable limits of SAE 40 motor oil";

/** The same day some months later, or the last day of a shorter month. */
export function monthsAfter(day: string, months: number) {
  const [year, month, date] = day.split("-").map(Number), last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last))).toISOString().slice(0, 10);
}
const isDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
/** Why a test cannot be saved, or "" when it is complete. */
export function oilProblem(oil: OilTest | undefined): "" | "engine" | "taken" | "result" | "months" {
  if (!oil || !oilEngines.some((engine) => engine.id === oil.engine)) return "engine";
  if (!isDay(oil.taken)) return "taken";
  if (!["waiting", "ok", "action"].includes(oil.result) || oil.result !== "waiting" && !isDay(oil.resultDate) || oil.resultDate && (!isDay(oil.resultDate) || oil.resultDate < oil.taken)) return "result";
  if (!Number.isInteger(oil.months) || oil.months < 1 || oil.months > 24 || oil.nextDue !== monthsAfter(oil.taken, oil.months)) return "months";
  return "";
}
export type OilRecord = RecordItem & { oil: OilTest };
export const oilHistory = (records: RecordItem[], boat: number) => records.filter((record): record is OilRecord => record.boat === boat && record.section === "oil" && !!record.oil)
  .sort((a, b) => b.oil.taken.localeCompare(a.oil.taken) || (b.lastChange?.at || "").localeCompare(a.lastChange?.at || ""));
/** The tests that count now: the newest for each engine, without those a newer whole-boat sample (or both newer main engine samples) replaced. */
export function currentOil(records: RecordItem[], boat: number): OilRecord[] {
  const newest = new Map<string, OilRecord>();
  for (const record of oilHistory(records, boat)) if (!newest.has(record.oil.engine)) newest.set(record.oil.engine, record);
  const whole = newest.get("ALL"), mains = ["ME-PORT", "ME-STBD"].map((id) => newest.get(id));
  if (whole && mains.every((main) => main && main.oil.taken > whole.oil.taken)) newest.delete("ALL");
  else if (whole) for (const main of mains) if (main && main.oil.taken <= whole.oil.taken) newest.delete(main.oil.engine);
  return oilEngines.flatMap((engine) => newest.get(engine.id) || []);
}
/** What needs doing, in the shape the Overview, bell and Today count. A boat in dry dock is not late for a sample. */
export function oilAlerts(records: RecordItem[]): RecordItem[] {
  return boats.flatMap((boat) => currentOil(records, boat).flatMap((record): RecordItem[] => {
    const alert = (kind: string, extra: Partial<RecordItem>): RecordItem => ({ id: `oil-${kind}:${boat}:${record.oil.engine}`, boat, section: "oil", name: oilEngine(record.oil.engine).name, detail: "Lube oil analysis", history: [], ...extra });
    if (record.oil.result === "action") return [alert("action", { issues: [record.detail || "The laboratory result needs action"] })];
    return boatStatus(boat) === "In dry dock" ? [] : [alert("due", { days: expiryDays(record.oil.nextDue) })];
  }));
}
export const isOilAlert = (id: string) => /^oil-(due|action):/.test(id);
