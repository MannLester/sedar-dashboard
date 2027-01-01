import { boats, boatStatus } from "./boats";
/** One lube oil sample sent to the laboratory. `engine` is "ALL" when one sample covers the boat. */
export type OilTest = { engine: string; reference?: string; taken: string; resultDate?: string; result: "waiting" | "ok" | "action"; months: number; nextDue: string; by: string };
export type RecordItem = {
  id: string;
  boat: number;
  section: string;
  name: string;
  detail: string;
  days?: number;
  quantity?: number;
  threshold?: number;
  hours?: number;
  next?: number;
  role?: string;
  history: string[];
  issues?: string[];
  attachments?: string[];
  renewal?: boolean;
  ordered?: boolean;
  pms?: {
    kind: "meter" | "planned" | "corrective";
    system?: string;
    equipment?: string;
    intervalHours?: number;
    intervalDays?: number;
    dueDate?: string;
    assignedTo?: string;
    completed?: { by: string; date: string; hours?: number; notes: string; task: string }[];
    updatedAt?: string;
  };
  /** Filled in by "sample data"; gone as soon as someone saves the record. */
  sample?: boolean;
  oil?: OilTest;
  dispatch?: import("./dispatch").Dispatch;
  /** Set by the server on each save. */
  lastChange?: { text: string; at: string; by: string };
  drill?: {
    conductedAt: string;
    nextDue: string;
    officer: string;
    durationMinutes?: number;
    crewCount?: number;
    /** Who was ticked as joining, and who was not. Older records only have the count. */
    present?: { id: string; name: string }[];
    absent?: { id: string; name: string }[];
    remarks?: string;
  };
};
export { boats };
export const getVesselOperation = boatStatus;
// Fleet rows that mirror a console engine's running-hour summary. The four original
// engines occupy the positional seed rows `${boat}-p0..p3`; Aux Generator #3 was added
// later and keeps its own id so it can never collide with the Z-drive rows that follow
// the original engine rows in the seed list.
const METER_ENGINES = ["ME-PORT", "ME-STBD", "AUX-1", "AUX-2"];
export function engineForMeterRow(id: string): string | null {
  if (/^[1-9]\d*-gen3$/.test(id)) return "AUX-3";
  const match = /^([1-9]\d*)-p([0-3])$/.exec(id);
  return match ? METER_ENGINES[Number(match[2])] : null;
}
export function meterRowIdForEngine(boat: number, engineId: string): string | null {
  if (engineId === "AUX-3") return `${boat}-gen3`;
  const index = METER_ENGINES.indexOf(engineId);
  return index < 0 ? null : `${boat}-p${index}`;
}
/** `days` on a record is its expiry date, stored as days after this fixed date. It is not a countdown. */
export const expiryBase = "2026-12-07";
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86400000;
export const manilaDay = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
/** What to store in `days` for an expiry date such as 2027-12-28. */
export const expiryDays = (until: string) => dayNumber(until) - dayNumber(expiryBase);
/** Days from today until a record expires: 0 is its last valid day, negative means expired. */
export function daysLeft(r: Pick<RecordItem, "days">, day = manilaDay()): number | undefined {
  return r.days === undefined ? undefined : r.days - (dayNumber(day) - dayNumber(expiryBase));
}
/** Running hours until the next service; negative means it is overdue. */
export const serviceHoursLeft = (r: RecordItem) => r.hours === undefined || r.next === undefined ? undefined : Math.round((r.next - r.hours) * 10) / 10;
/** Short as soon as stock reaches its minimum, the same rule as the inventory cards. */
const stockShort = (r: RecordItem) => r.threshold !== undefined && r.quantity !== undefined && r.quantity <= r.threshold;
export function status(r: RecordItem, day = manilaDay()): "red" | "amber" | "green" {
  if(r.issues?.length) return "amber";
  const left = daysLeft(r, day);
  if (left !== undefined)
    return left < 0 ? "red" : left <= 30 ? "amber" : "green";
  if (r.quantity !== undefined)
    return stockShort(r) ? r.quantity <= 0 ? "red" : "amber" : "green";
  const service = serviceHoursLeft(r);
  if (service !== undefined)
    return service < 0 ? "red" : service <= 50 ? "amber" : "green";
  return "green";
}
export function label(r: RecordItem, day = manilaDay()) {
  if(r.issues?.length)return `${r.issues.length} outstanding finding${r.issues.length===1?"":"s"}`;
  if (r.section === "documents" && r.days === undefined) return "No expiry";
  const left = daysLeft(r, day);
  if (left !== undefined && (r.section === "drills" || r.section === "oil"))
    return left < 0 ? `Overdue by ${-left} ${left === -1 ? "day" : "days"}` : left === 0 ? "Due today" : `Due in ${left} ${left === 1 ? "day" : "days"}`;
  if (left !== undefined)
    return left < 0 ? `Expired ${-left} ${left === -1 ? "day" : "days"} ago` : left === 0 ? "Expires today" : `${left} ${left === 1 ? "day" : "days"} left`;
  if (r.quantity !== undefined)
    return stockShort(r) ? r.quantity <= 0 ? "Out of stock" : "Low stock" : "Enough";
  const service = serviceHoursLeft(r);
  if (service !== undefined) return service < 0 ? `${-service} h overdue` : service === 0 ? "Service due now" : `${service} h left`;
  return r.section === "documents" ? "All documents valid" : "No running hours recorded";
}
const names = [
  "Fire extinguisher service certificate",
  "Ship station license (radio)",
  "Hull and machinery insurance",
  "P&I insurance",
  "Safety equipment certificate",
  "Coastwise license",
  "Minimum safe manning certificate",
  "Certificate of ownership",
  "Load line certificate",
  "Cargo ship safety certificate",
  "Tonnage certificate",
  "Pollution prevention certificate",
  "Radio survey certificate",
  "Class certificate",
];
export function seed(list: number[] = boats): RecordItem[] {
  const result: RecordItem[] = [];
  for (const boat of list) {
    names.forEach((name, i) =>
      result.push({
        id: `${boat}-d${i}`,
        boat,
        section: "documents",
        name,
        detail: [
          "Fire equipment contractor",
          "NTC",
          "Insurer",
          "P&I club",
          "MARINA",
        ][i % 5],
        days:
          boat === 1
            ? [
                -3,
                12,
                27,
                75,
                98,
                258,
                900,
                undefined,
                120,
                180,
                240,
                300,
                360,
                420,
              ][i]
            : boat === 3 && i === 5
              ? 20
              : 180 + i * 20,
        history: [
          "Current copy · issued 4 Dec 2025",
          "Previous copy · 2 Dec 2024 · 2 Dec 2025",
        ],
      }),
    );
    [
      "Capt. Ramon Mendoza",
      "Paolo Reyes",
      "Arnel Villanueva",
      "Mark Santos",
      "Jose Dela Cruz",
      "Leo Bautista",
      "Edwin Garcia",
      "Noel Ramos",
      "Fe Aquino",
    ].forEach((name, i) =>
      result.push({
        id: `${boat}-c${i}`,
        boat,
        section: "crew",
        name:
          boat === 1
            ? name
            : [
                "Ramon",
                "Paolo",
                "Arnel",
                "Mark",
                "Jose",
                "Leo",
                "Edwin",
                "Noel",
                "Fe",
              ][i] +
              " " +
              ["Cruz", "Santiago", "Navarro", "Garcia", "Ramos"][
                Math.max(0, boat - 2) % 5
              ],
        detail: "On board since March 2024",
        role: [
          "Captain (Master)",
          "Chief Mate",
          "Chief Engineer",
          "Second Engineer",
          "Oiler",
          "Able seaman",
          "Able seaman",
          "Ordinary seaman",
          "Cook",
        ][i],
        days: boat === 1 && i === 4 ? -5 : 400,
        history: [`Sedar ${boat} · March 2024 to now`],
      }),
    );
    [
      "Lube oil SAE 40",
      "Fuel filter, main engine",
      "Oil filter, generator",
      "Diesel fuel",
      "Hydraulic oil",
      "Engine coolant",
      "Grease",
      "Air filter, main engine",
      ...Array.from(
        { length: 18 },
        (_, i) =>
          ["Cleaning supplies", "Engine oil", "Deck supplies"][i % 3] +
          " " +
          (i + 1),
      ),
    ].forEach((name, i) =>
      result.push({
        id: `${boat}-s${i}`,
        boat,
        section: "consumables",
        name,
        detail: i === 0 || i === 3 || i === 4 || i === 5 ? "L" : "pcs",
        quantity:
          boat === 1
            ? ([120, 2, 1, 8200, 180, 60, 12, 4][i] ?? 20)
            : i === 3
              ? 9000
              : 300,
        threshold: [200, 4, 2, 4000, 100, 40, 5, 2][i] ?? 10,
        history: ["2 Dec · Delivery received", "28 Nov · Usage recorded"],
      }),
    );
    [
      "Port main engine",
      "Starboard main engine",
      "Generator 1",
      "Generator 2",
      "Port Z-drive",
      "Starboard Z-drive",
      "Towing winch",
      "Fire pump",
      ...Array.from({ length: 10 }, (_, i) => "Deck equipment " + (i + 1)),
    ].forEach((name, i) =>
      result.push({
        id: `${boat}-p${i}`,
        boat,
        section: "parts",
        name,
        detail: i < 2 ? "Yanmar 6EY · 1,600 HP" : "Equipment service schedule",
        hours: [12480, 12455, 6210, 5980, 12470, 12450][i] ?? 2000,
        next:
          boat === 1 && i === 0
            ? 12520
            : boat === 7 && i === 2
              ? 6240
              : ([12545, 12520, 6500, 6250, 13000, 13000][i] ?? 2500),
        history: ["10 Oct · Oil change + fuel filters", "15 Jun · Oil change"],
      }),
    );
    // Aux Generator #3: appended with its own id (not a positional `-p` row) so the
    // console's meter sync can never collide with the Z-drive rows that follow the
    // original four engine rows. Hours stay unset until the console logs a reading.
    result.push({
      id: `${boat}-gen3`,
      boat,
      section: "parts",
      name: "Generator 3",
      detail: "Equipment service schedule",
      history: [],
    });
  }
  return result;
}

export function extendSavedFleet(records: RecordItem[]): RecordItem[] {
  const addedBoats = [5, 8, 9].filter((boat) => !records.some((r) => r.boat === boat));
  if (!addedBoats.length) return records;
  return [...records, ...seed().filter((r) => addedBoats.includes(r.boat))];
}
