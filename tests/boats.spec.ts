import { test, expect } from "@playwright/test";
import { asVessel, boatList, boats, isBoat, locations, setBoats, vesselNumber } from "../src/lib/boats";
import { openBoatStock, openingInventory, stockBalance, stockItems } from "../src/lib/inventory-review";
import { engineForMeterRow, label, manilaDay, meterRowIdForEngine, status, type OilTest, type RecordItem } from "../src/lib/mock";
import { currentOil, monthsAfter, oilAlerts, oilProblem } from "../src/lib/oil-analysis";
import { legacyMaintenanceLanding, mayAccess, tugboatCrewPreset, vesselPath, type Access } from "../src/lib/permissions";
import { drillAlerts } from "../src/lib/safety-drills";
import { sampleRecords } from "../src/lib/sample-data";

const start = boatList();
test.afterEach(() => setBoats(start));
const crew = (vessel: string): Access => ({ id: "x", email: "x", developer: false, permissions: tugboatCrewPreset(), assignedVessel: asVessel(vessel) });
const day = (days: number) => manilaDay(new Date(Date.now() + days * 86400000));
const oil = (boat: number, engine: string, takenAgo: number, extra: Partial<OilTest> = {}): RecordItem => { const taken = day(-takenAgo); return { id: `${engine}-${takenAgo}`, boat, section: "oil", name: "Lube oil analysis", detail: "", history: [], oil: { engine, taken, resultDate: taken, result: "ok", months: 3, nextDue: monthsAfter(taken, 3), by: "", ...extra } }; };

test("the list holds any number of boats and everything follows it", () => {
  setBoats([...start, { number: 27, status: "Available", details: {} }, { number: 11, status: "Available", details: {} }]);
  expect(boats.slice(-3)).toEqual([9, 11, 27]);
  expect(locations.at(-1)).toBe("Sedar 27");
  expect([isBoat(11), isBoat(10), isBoat("11")]).toEqual([true, false, false]);
  expect(engineForMeterRow(meterRowIdForEngine(27, "AUX-2")!)).toBe("AUX-2");
  const stock = openBoatStock(openingInventory(), 27, "x");
  expect(openBoatStock({ ...stock }, 27, "x").movements).toHaveLength(stock.movements.length);
  expect(stockBalance(openBoatStock({ movements: [], requests: [] }, 27, "x"), stockItems[0].id, "Sedar 27")).toBeGreaterThan(0);
});
test("a boat account works the same for every boat and never opens another one", () => {
  const ten = crew("sedar-10");
  expect(vesselPath(ten, 10, "drills")).toBe("/boats/sedar-10/maintenance");
  expect(["", "/maintenance", "/maintenance/pms", "/maintenance/oil", "/crew"].every((part) => mayAccess(ten, `/boats/sedar-10${part}`))).toBe(true);
  expect(["/boats/sedar-1", "/boats/sedar-100", "/boats/10", "/boats", "/maintenance"].some((path) => mayAccess(ten, path))).toBe(false);
  expect(legacyMaintenanceLanding(ten, "/boats/10/parts")).toBe("/boats/sedar-10/maintenance");
  expect([asVessel("sedar-0"), asVessel("sedar-1x"), vesselNumber("sedar-9999"), asVessel(null)]).toEqual([null, null, 0, null]);
});
test("oil samples count per boat or per engine, whichever is newest", () => {
  const engines = (records: RecordItem[]) => currentOil(records, 2).map((record) => record.oil.engine);
  expect(engines([oil(2, "ALL", 50), oil(2, "ALL", 10), oil(3, "ALL", 1)])).toEqual(["ALL"]);
  expect(engines([oil(2, "ALL", 50), oil(2, "ME-PORT", 5), oil(2, "ME-STBD", 5)])).toEqual(["ME-PORT", "ME-STBD"]);
  expect(engines([oil(2, "ALL", 50), oil(2, "ME-PORT", 5)])).toEqual(["ALL", "ME-PORT"]);
  expect(engines([oil(2, "ALL", 5), oil(2, "ME-PORT", 50), oil(2, "AUX-1", 60)])).toEqual(["ALL", "AUX-1"]);
});
test("a late sample is red, a bad result needs attention, and dry dock is never late", () => {
  const late = oilAlerts([oil(2, "ALL", 120)])[0];
  expect([late.id, status(late)]).toEqual(["oil-due:2:ALL", "red"]);
  expect(label(late)).toMatch(/^Overdue by/);
  expect(oilAlerts([oil(6, "ALL", 120)])).toEqual([]);
  expect(status(oilAlerts([oil(6, "ALL", 5, { result: "action" })])[0])).toBe("amber");
  expect([monthsAfter("2026-11-30", 3), monthsAfter("2026-09-12", 3)]).toEqual(["2027-02-28", "2026-12-12"]);
  const good = oil(2, "ALL", 5).oil!;
  expect([oilProblem(good), oilProblem({ ...good, resultDate: day(-9) }), oilProblem({ ...good, nextDue: "2030-01-01" }), oilProblem(undefined)]).toEqual(["", "result", "months", "engine"]);
});
test("sample data fills only what is empty and differs from boat to boat", () => {
  const twelve = sampleRecords(12, []);
  expect(new Set(twelve.map((record) => record.section))).toEqual(new Set(["documents", "crew", "parts", "drills", "oil", "dispatch"]));
  expect(new Set(twelve.map((record) => record.id)).size).toBe(twelve.length);
  expect(twelve.every((record) => record.section === "parts" || record.sample)).toBe(true);
  expect(twelve.every((record) => record.section !== "oil" || !oilProblem(record.oil))).toBe(true);
  expect(sampleRecords(12, twelve)).toEqual([]);
  const mine: RecordItem = { id: "real", boat: 12, section: "crew", name: "Real Person", detail: "", history: [] };
  expect(sampleRecords(12, [mine]).some((record) => record.section === "crew")).toBe(false);
  const late = [1, 2, 3, 4, 5, 6].map((boat) => drillAlerts(sampleRecords(boat, [])).length);
  expect(Math.max(...late)).toBeGreaterThan(0);
});
