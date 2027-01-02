import { createInitialEngineLogs, createInitialPmsChecklists, PMS_INTERVAL_HOURS, vesselOf } from "@/engineer/data/chiefEngineerMockData";
import { displayMeterOf, nextDueHours, pmsOdometer } from "@/engineer/utils/engineLog";
import { boatDetails, boatStatus, vesselId } from "./boats";
import type { Dispatch } from "./dispatch";
import { manilaDay, meterRowIdForEngine, seed, expiryDays, type RecordItem } from "./mock";
import { monthsAfter, oilRemarks } from "./oil-analysis";
import { attendance, drillNextDue, SAFETY_DRILLS } from "./safety-drills";

/** Demo records for one boat, different for each boat and dated around today. Only what is still missing is added, so nothing real is touched. */
export function sampleRecords(boat: number, existing: RecordItem[], today = manilaDay()): RecordItem[] {
  const ago = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
  const mine = existing.filter((record) => record.boat === boat), empty = (section: string) => !mine.some((record) => record.section === section);
  const taken = new Set(existing.map((record) => record.id)), base = seed([boat]).filter((record) => record.section !== "consumables" && empty(record.section) && !taken.has(record.id));
  const left = (record: RecordItem, index: number) => record.section === "crew" ? index % 9 === boat % 9 && boat % 3 === 0 ? 18 : 300 + index * 9 : index === boat % 14 ? 14 : index === boat * 3 % 14 && boat % 2 === 0 ? -5 : 90 + index * 23;
  // The same running hours the boat's engine log starts with, so both pages agree from the first day.
  const vessel = vesselOf(vesselId(boat)), checks = createInitialPmsChecklists(vessel);
  const hours = new Map(createInitialEngineLogs(vessel).flatMap((log) => {
    const id = meterRowIdForEngine(boat, log.engineId), due = checks.filter((check) => check.engineId === log.engineId).map((check) => nextDueHours(PMS_INTERVAL_HOURS[check.interval], check.completedOdometer));
    return id && due.length && displayMeterOf(log) > 0 ? [[id, { hours: displayMeterOf(log), next: displayMeterOf(log) + Math.min(...due) - pmsOdometer(log) }] as const] : [];
  }));
  const at: Record<string, number> = {};
  const records: RecordItem[] = base.map((record) => {
    const index = at[record.section] = (at[record.section] ?? -1) + 1;
    // Equipment stays in place because the engine log keeps its running hours there.
    return record.section === "parts" ? { ...record, ...hours.get(record.id) } : { ...record, sample: true, days: record.days === undefined ? undefined : expiryDays(ago(-left(record, index))) };
  });
  const crew = [...mine, ...records].filter((record) => record.section === "crew"), master = crew.find((person) => /captain/i.test(person.role || ""))?.name || "Captain";
  SAFETY_DRILLS.forEach((def, index) => {
    if (mine.some((record) => record.section === "drills" && record.name === def.name)) return;
    const period = def.months * 30, days = (boat + index) % 6 === 0 ? period + 6 : Math.round(period * (0.2 + ((boat * 3 + index) % 6) / 10)), day = ago(days);
    records.push({ id: `sample-drill-${boat}-${def.id}`, sample: true, boat, section: "drills", name: def.name, detail: `${def.cadence} safety drill`, history: [`${day} · ${master}`],
      drill: { conductedAt: `${day}T09:00`, nextDue: drillNextDue(day, def.months), officer: master, durationMinutes: 30, ...attendance(crew, crew.length > 2 && (boat + index) % 3 === 0 ? [crew[(boat + index) % (crew.length - 1) + 1].id] : []) } });
  });
  if (empty("oil")) (boat % 5 === 0 ? ["ME-PORT", "ME-STBD"] : ["ALL"]).forEach((engine, index) => {
    const day = ago(boat % 4 === 0 ? 97 : 25 + (boat * 11) % 50), action = boat % 7 === 3;
    records.push({ id: `sample-oil-${boat}-${engine}`, sample: true, boat, section: "oil", name: "Lube oil analysis", detail: action ? "Iron content is above the limit. Change the oil and test again." : oilRemarks, history: [],
      oil: { engine, reference: `CAC-${128 + boat * 2 + index}-${day.slice(2, 4)}`, taken: day, resultDate: ago(Math.max(1, Math.round((Date.parse(today) - Date.parse(day)) / 86400000) - 14)), result: action ? "action" : "ok", months: 3, nextDue: monthsAfter(day, 3), by: master } });
  });
  if (empty("dispatch")) {
    const list = [["Harbor assist, container vessel", "Batangas Port", "Asian Terminals"], ["Towing, fuel barge", "Subic Bay", "Petro Coastal"], ["Berthing and unberthing", "Bauan, Batangas", "JG Summit Petrochemicals"], ["Escort, LPG carrier", "Mabini, Batangas", "South Luzon Gas"]];
    const job = (index: number, id: string, dispatch: Partial<Dispatch>) => { const [name, destination, customer] = list[(boat + index) % list.length]; records.push({ id: `sample-job-${boat}-${id}`, sample: true, boat, section: "dispatch", name, detail: "", history: [], dispatch: { destination, customer, loggedBy: "Operations", ...dispatch } }); };
    job(1, "a", { started: `${ago(9)}T06:30`, finished: `${ago(8)}T17:00` }); job(2, "b", { started: `${ago(4)}T08:00`, finished: `${ago(4)}T15:30` });
    if (boatStatus(boat) === "On a job") job(0, "now", { started: `${ago(1)}T07:00`, destination: boatDetails(boat).location });
    if (boat % 3 === 0) job(3, "next", { planned: `${ago(-2)}T06:00` });
  }
  return records;
}
