import { test, expect } from "@playwright/test";
import { boatJobs, dispatchState, manilaNow, moveDispatch, newDispatch, type DispatchInput } from "../src/lib/dispatch";
import { defaultPermissions, mayDispatch, mayReportJob, tugboatCrewPreset, vesselPath, type Access } from "../src/lib/permissions";

const now = "2027-01-02T07:00", input: DispatchInput = { job: " Harbor assist ", destination: "Subic Bay", customer: "", notes: "", when: "2027-01-02T06:30", now: true };
const access = (extra: Partial<Access>): Access => ({ id: "x", email: "x", developer: false, permissions: defaultPermissions(true), assignedVessel: null, ...extra });

test("a job is planned, started and finished in that order only", () => {
  const plan = newDispatch({ ...input, now: false, when: "2027-01-03T06:00" }, 4, "a", "office", now);
  expect([plan.name, dispatchState(plan)]).toEqual(["Harbor assist", "planned"]);
  expect(() => moveDispatch(plan, "finish", "", now)).toThrow(/changed/);
  const running = moveDispatch({ ...plan, sample: true }, "start", "", now);
  expect([dispatchState(running), running.dispatch.started, running.sample]).toEqual(["running", now, undefined]);
  expect(() => moveDispatch(running, "cancel", "", now)).toThrow(/changed/);
  const done = moveDispatch(running, "finish", " ", now);
  expect([dispatchState(done), done.dispatch.endedAt]).toEqual(["finished", "Subic Bay"]);
  const jobs = boatJobs([done, { ...running, id: "b" }, { ...plan, id: "c" }, { ...running, id: "d", boat: 5 }], 4);
  expect([jobs.running?.id, jobs.planned.map((job) => job.id), jobs.finished.map((job) => job.id)]).toEqual(["b", ["c"], ["a"]]);
});
test("times must fit what was chosen", () => {
  expect(() => newDispatch({ ...input, when: "2027-01-02T09:00" }, 4, "a", "x", now)).toThrow(/later than now/);
  expect(() => newDispatch({ ...input, now: false }, 4, "a", "x", now)).toThrow(/later than now/);
  expect(() => newDispatch({ ...input, destination: " " }, 4, "a", "x", now)).toThrow(/where/);
  expect(manilaNow(new Date("2027-01-01T23:05:00Z"))).toBe("2027-01-02T07:05");
});
test("the office sends boats, and a boat reports only its own job", () => {
  const ten = access({ assignedVessel: "sedar-10", permissions: tugboatCrewPreset() });
  expect([mayDispatch(access({})), mayDispatch(access({ permissions: defaultPermissions() })), mayDispatch(ten)]).toEqual([true, false, false]);
  expect([mayReportJob(ten, 10), mayReportJob(ten, 1), mayReportJob(access({}), 10)]).toEqual([true, false, false]);
  expect(vesselPath(ten, 10, "dispatch")).toBe("/boats/sedar-10");
});
