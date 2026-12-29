import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { initialInventory } from "../src/lib/inventory-review";
import { expiryDays, label, manilaDay, seed, status, type RecordItem } from "../src/lib/mock";
import { buildDrillBook, drillAlerts, summarizeDrillBook } from "../src/lib/safety-drills";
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

test("drill alerts match the drill page and clear once a drill is recorded", () => {
  const summary = summarizeDrillBook(buildDrillBook([]));
  const alerts = drillAlerts([]);
  expect(alerts.length).toBe(summary.overdue + summary.dueSoon);
  expect(alerts.filter((r) => status(r) === "red").length).toBe(summary.overdue);
  const abandon = alerts.find((r) => r.name === "Abandon Ship drill")!;
  expect(label(abandon)).toMatch(/^Overdue by \d+ days?$/);
  const next = new Date(Date.now() + 30 * 86400000);
  const logged: RecordItem = { id: "x", boat: 1, section: "drills", name: "Abandon Ship", detail: "", history: [], drill: { conductedAt: `${manilaDay()}T08:00`, nextDue: manilaDay(next), officer: "Capt" } };
  expect(drillAlerts([logged]).some((r) => r.name === "Abandon Ship drill")).toBe(false);
  expect(label({ ...abandon, days: expiryDays("2027-01-05") }, "2027-01-04")).toBe("Due in 1 day");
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
