import { test, expect } from "@playwright/test";
import { mayAccess, mayEdit, tugboatCrewPreset, vesselPath, type Access } from "../src/lib/permissions";

const crew = (change = {}) => ({ id: "crew", email: "crew@example.com", developer: false, assignedVessel: "sedar-1", permissions: { ...tugboatCrewPreset(), ...change } }) as unknown as Access;

test("vessel crew who may edit Maintenance can save the engine log and PMS checklists", () => {
  expect(mayEdit(crew(), "engineer-log")).toBe(true);
  expect(mayEdit(crew(), "engineer-pms")).toBe(true);
});

test("view-only Maintenance keeps checklists and logs read-only", () => {
  const viewer = crew({ "vessel-maintenance": { allowAccess: true, allowEdits: false } });
  expect(mayEdit(viewer, "engineer-log")).toBe(false);
  expect(mayEdit(viewer, "engineer-pms")).toBe(false);
});

test("vessel crew gain no other engineering or fleet rights", () => {
  for (const key of ["engineer", "engineer-history", "documents", "crew", "inventory", "maintenance"] as const) expect(mayEdit(crew(), key)).toBe(false);
  expect(mayAccess(crew(), "/chief-engineer/pms")).toBe(false);
  expect(mayAccess(crew(), "/boats/2/documents")).toBe(false);
  expect(mayAccess(crew(), vesselPath(crew(), 1, "documents"))).toBe(true);
});
