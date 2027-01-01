/** Every boat the dashboard knows, filled from the boat list in the database. Nothing else may assume how many boats there are. */
export const boatStatuses = ["Available", "On a job", "In dry dock"] as const;
export type BoatStatus = typeof boatStatuses[number];
export const boatDetailFields = [
  ["type", "Type"], ["officialNumber", "Official No."], ["callSign", "Call sign"], ["yearBuilt", "Year built"], ["homePort", "Home port"],
  ["grossTonnage", "Gross tonnage"], ["lengthOverall", "Length overall"], ["mainEngines", "Main engines"], ["bollardPull", "Bollard pull"],
] as const;
export type BoatDetails = Partial<Record<typeof boatDetailFields[number][0] | "location", string>>;
export type Boat = { number: number; status: BoatStatus; details: BoatDetails };
export const maxBoat = 999;

/** Shared demo particulars for boats whose own are not entered yet; not verified fleet data. */
export const sampleDetails: Required<BoatDetails> = {
  location: "Batangas Port", type: "Harbor tug", yearBuilt: "2008", mainEngines: "2 × 1,600 HP", officialNumber: "PH-000451", callSign: "DUA-451",
  homePort: "Batangas", grossTonnage: "198 GT", lengthOverall: "30.5 m", bollardPull: "30 t",
};
/** The nine boats used until the boat list has been set up in the database. */
const starting: Boat[] = Array.from({ length: 9 }, (_, i) => ({ number: i + 1, status: i === 5 ? "In dry dock" : i % 2 ? "On a job" : "Available", details: {} }));

export const boats: number[] = [];
/** Where stock can be: the office store and every boat. */
export const locations: string[] = [];
const known = new Map<number, Boat>();
/** Replaces the list in place, so every part of the app that holds `boats` or `locations` sees the change. */
export function setBoats(list: Boat[]) {
  const sorted = [...list].sort((a, b) => a.number - b.number);
  known.clear();
  for (const boat of sorted) known.set(boat.number, boat);
  boats.splice(0, boats.length, ...known.keys());
  locations.splice(0, locations.length, "Supply room", ...boats.map(boatName));
}
export const boatName = (boat: number) => `Sedar ${boat}`;
export const isBoat = (boat: unknown): boat is number => typeof boat === "number" && known.has(boat);
export const boatList = () => [...known.values()];
export const boatStatus = (boat: number): BoatStatus => known.get(boat)?.status || "Available";
export const boatDetails = (boat: number) => ({ ...sampleDetails, ...known.get(boat)?.details });
/** True while none of the boat's own particulars were entered. */
export const detailsAreSample = (boat: number) => !boatDetailFields.some(([key]) => known.get(boat)?.details[key]);
setBoats(starting);

/** An account that belongs to one boat is assigned to "sedar-" and the boat's number. */
export type AssignedVessel = `sedar-${number}` | null;
export const vesselId = (boat: number) => `sedar-${boat}` as const;
export const vesselNumber = (vessel: string | null | undefined) => { const match = /^sedar-([1-9]\d{0,2})$/.exec(vessel || ""); return match ? Number(match[1]) : 0; };
export const asVessel = (value: unknown): AssignedVessel => { const number = typeof value === "string" ? vesselNumber(value) : 0; return number ? vesselId(number) : null; };
