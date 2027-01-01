import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { captainJobs, captainTasks } from "../src/lib/captain-today";
import { boatStockRecords } from "../src/lib/inventory-alerts";
import { initialInventory } from "../src/lib/inventory-review";
import { expiryDays, status, type RecordItem } from "../src/lib/mock";
import { defaultPermissions, tugboatCrewPreset, type Access } from "../src/lib/permissions";

const crew: Access = { id: "x", email: "c@x", developer: false, permissions: tugboatCrewPreset(), assignedVessel: "sedar-1" };
const viewer: Access = { ...crew, permissions: defaultPermissions() };
const day = "2026-12-30";
const row = (id: string, section: string, extra: Partial<RecordItem>) => ({ id, boat: 1, section, name: id, detail: "", history: [], ...extra }) as RecordItem;
const records = [
  row("soon", "documents", { days: expiryDays("2027-01-03") }), row("fine", "documents", { days: expiryDays("2027-12-30") }),
  row("1-p0", "parts", { hours: 1150, next: 1000 }), row("radio", "documents", { days: expiryDays("2026-12-19") }),
  row("jose", "crew", { days: expiryDays("2026-12-02") }), row("drill-due:1:abandon-ship", "drills", { days: expiryDays("2026-12-20") }),
  row("other-boat", "documents", { boat: 2, days: expiryDays("2026-12-01") }),
];

test("late work comes first, longest overdue papers on top, one plain line each", () => {
  const tasks = captainTasks(records, 1, crew, [], day);
  expect(tasks.map((task) => [task.id, task.late, task.why[0], task.action[0]])).toEqual([
    ["jose", true, "Expired 28 days ago", "Look"], ["radio", true, "Expired 11 days ago", "Renew"],
    ["drill-due:1:abandon-ship", true, "10 days late", "Record drill"], ["1-p0", true, "Service is 150 hours late", "Do checklist"],
    ["soon", false, "Expires in 4 days", "Renew"],
  ]);
  expect(tasks.length).toBe(records.filter((record) => record.boat === 1 && status(record, day) !== "green").length);
  expect(tasks.map((task) => task.href)).toEqual(["/boats/sedar-1/crew?record=jose", "/boats/sedar-1/documents?record=radio", "/boats/sedar-1/maintenance/drills?log=abandon-ship", "/boats/sedar-1/maintenance/pms?engine=ME-PORT&start=1", "/boats/sedar-1/documents?record=soon"]);
  expect([tasks[0].name, tasks[0].why[1]]).toEqual([["jose: crew papers", "jose: papeles"], "28 araw nang paso"]);
});
test("buttons never offer what the account may not do", () => {
  expect(new Set(captainTasks(records, 1, viewer, [], day).map((task) => task.action[0]))).toEqual(new Set(["Look"]));
  expect(captainJobs(viewer, 1)).toEqual([]);
  expect(captainJobs(crew, 1).map((job) => job.id)).toEqual(["use", "ask", "repair", "drill"]);
});
test("a started renewal moves on to uploading", () => {
  const [task] = captainTasks([row("a", "documents", { days: expiryDays("2026-12-19"), renewal: true })], 1, crew, [], day);
  expect([task.why[0], task.action[0]]).toEqual(["Expired 11 days ago. Renewal started.", "Upload new copy"]);
});
test("low stock can be asked for once, then shows the request", () => {
  const stock = boatStockRecords({ ...initialInventory, minimums: { "FF5206:Sedar 1": 500 } });
  const [task, ...rest] = captainTasks(stock, 1, crew, [], day);
  expect(rest).toEqual([]);
  expect([task.late, task.action[0], task.href]).toEqual([false, "Ask for it", "/boats/sedar-1/requisitions/new?type=SR&item=FF5206"]);
  expect(task.why[0]).toMatch(/^Only \d+ units left$/);
  const request = { id: 12, boat: 1, kind: "SR", status: "Pending Approval", data: { title: "x", items: [{ sku: "FF5206", name: "x" }] } } as Requisition;
  expect(captainTasks(stock, 1, crew, [request], day)[0]).toMatchObject({ action: ["See request", "Tingnan ang hiling"], href: "/boats/sedar-1/requisitions?type=SR&request=12" });
});
test("a service that is only coming up does not offer its checklist yet", () => {
  const [task] = captainTasks([row("1-p0", "parts", { hours: 1000, next: 1040 })], 1, crew, [], day);
  expect([task.late, task.why[0], task.action[0], task.href]).toEqual([false, "Service due in 40 hours", "Look", "/boats/sedar-1/maintenance/pms?engine=ME-PORT"]);
  const [due] = captainTasks([row("1-p0", "parts", { hours: 1000, next: 1000 })], 1, crew, [], day);
  expect(due.action[0]).toBe("Do checklist");
});
