import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { initialInventory } from "../src/lib/inventory-review";
import { expiryDays, label, manilaDay, seed, status, type RecordItem } from "../src/lib/mock";
import { alertDrill, attendance, buildDrillBook, crewDrills, drillAlerts, isDrillAlert, summarizeDrillBook } from "../src/lib/safety-drills";
import { applyStockOperation } from "../src/lib/stock-operations";
import { describeRecordChange, vesselActivity } from "../src/lib/vessel-activity";

const engine = seed().find((r) => r.id === "1-p0")!;
const document = seed()[0];

test("service labels never show negative hours", () => {
  const at = (left: number) => ({ ...engine, hours: 1000, next: 1000 + left });
  expect([label(at(-150)), status(at(-150))]).toEqual(["150 h overdue", "red"]);
  expect([label(at(0)), status(at(0))]).toEqual(["Service due now", "amber"]);
  expect([label(at(40.04)), status(at(40.04))]).toEqual(["40 h left", "amber"]);
  expect(status(at(51))).toBe("green");
});

const drillRow = (boat: number, name: string, doneDaysAgo: number, dueInDays: number, extra = {}): RecordItem => {
  const at = (days: number) => manilaDay(new Date(Date.now() + days * 86400000));
  return { id: `${boat}-${name}-${doneDaysAgo}`, boat, section: "drills", name, detail: "", history: [], drill: { conductedAt: `${at(-doneDaysAgo)}T08:00`, nextDue: at(dueInDays), officer: "Capt", ...extra } };
};
test("a drill has no date until it is recorded, and every boat keeps its own schedule", () => {
  expect(drillAlerts([])).toEqual([]);
  expect(summarizeDrillBook(buildDrillBook([]))).toEqual({ overdue: 0, dueSoon: 0, current: 0, total: 11, unrecorded: 11 });
  const late = drillRow(4, "Abandon Ship", 40, -10), fine = drillRow(1, "Abandon Ship", 1, 30);
  const alerts = drillAlerts([late, fine]);
  expect(alerts.map((alert) => [alert.boat, alert.name, label(alert)])).toEqual([[4, "Abandon Ship drill", "Overdue by 10 days"]]);
  expect(isDrillAlert(alerts[0].id)).toBe(true);
  expect(alertDrill(alerts[0].id)).toBe("abandon-ship");
  expect(drillAlerts([late, fine, drillRow(4, "Abandon Ship", 0, 30)])).toEqual([]);
  expect(label({ ...alerts[0], days: expiryDays("2027-01-05") }, "2027-01-04")).toBe("Due in 1 day");
});

test("attendance follows each person, and only the latest drill counts as missed", () => {
  const crew = ["ana", "ben"].map((id): RecordItem => ({ id, boat: 1, section: "crew", name: id, detail: "", history: [] }));
  expect(attendance(crew, ["ben"])).toEqual({ present: [{ id: "ana", name: "ana" }], absent: [{ id: "ben", name: "ben" }], crewCount: 1 });
  expect(attendance([], [])).toEqual({});
  const older = drillRow(1, "Abandon Ship", 40, -10, attendance(crew, [])), last = drillRow(1, "Abandon Ship", 2, 28, attendance(crew, ["ben"]));
  const count = drillRow(1, "Bomb Threat", 3, 90, { crewCount: 9 }), day = (row: RecordItem) => row.drill!.conductedAt.slice(0, 10);
  const of = (id: number) => crewDrills([older, last, count], crew[id]).map((drill) => [drill.def.id, drill.joined, drill.missed]);
  expect(of(0)).toEqual([["abandon-ship", day(last), undefined]]);
  expect(of(1)).toEqual([["abandon-ship", day(older), day(last)]]);
});

test("saves are described by what actually changed", () => {
  expect(describeRecordChange(undefined, document)).toBe("Document added");
  expect(describeRecordChange(document, { ...document, attachments: ["a"] })).toBe("New copy uploaded");
  expect(describeRecordChange(document, { ...document, renewal: true })).toBe("Renewal started");
  expect(describeRecordChange(document, { ...document, detail: "typo" })).toBeNull();
  expect(describeRecordChange(undefined, engine)).toBeNull();
});

test("activity mixes every source newest first, for one boat, without invented entries", () => {
  expect(vesselActivity(1, { records: seed(), stock: initialInventory })).toEqual([]);
  const change = (at: string) => ({ lastChange: { text: "New copy uploaded", at, by: "crew@x" } });
  const request = { id: 12, boat: 1, kind: "SR", status: "Pending Approval", data: { title: "Filters", materialReceipt: { actor: "inv@x", at: "2026-12-28T00:00:00Z", signature: [] } }, requested_by: "crew@x", approved_by: null, completed_by: null, created_at: "2026-12-27T00:00:00Z", approved_at: null, completed_at: null } as Requisition;
  const stock = applyStockOperation(initialInventory, { type: "entry", item: "FF5206", location: "Sedar 1", details: "Sedar 1", incoming: 0, outgoing: 2, date: manilaDay(), remarks: "On stock", reference: "" }, "crew@x", { kind: "boat", location: "Sedar 1", manage: false, use: true, request: true });
  const events = vesselActivity(1, {
    records: [{ ...document, ...change("2026-12-26T00:00:00Z") }, { ...document, id: "2-d0", boat: 2, ...change("2026-12-29T00:00:00Z") }],
    engine: [{ id: "e", kind: "pms", at: "2026-12-25T00:00:00Z", record: { engineId: "ME-PORT", interval: "250H", preparedBy: "Reyes" } }],
    requisitions: [request, { ...request, id: 13, status: "Draft" }], stock,
  });
  expect(events.map((e) => e.text)).toEqual(["Used 2 units", "Office received the request", "Material request sent", "New copy uploaded", "Maintenance checklist signed"]);
  expect(events.at(-1)!.subject).toBe("Port main engine · 250-hour routine");
});
