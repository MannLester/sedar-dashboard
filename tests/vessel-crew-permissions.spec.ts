import { test, expect } from "@playwright/test";
import { captainLevels, mayAccess, mayEdit, vesselPath, type Access, type Levels } from "../src/lib/permissions";

const crew = (change: Levels = {}): Access => ({ id: "crew", email: "crew@example.com", developer: false, assignedVessel: "sedar-1", levels: { ...captainLevels(), ...change } });

test("vessel crew who may edit Maintenance can save the engine log and PMS checklists", () => {
  expect(mayEdit(crew(), "engine")).toBe(true);
  expect(mayEdit(crew({ maintenance: "view" }), "engine")).toBe(false);
});
test("vessel crew gain no other engineering or fleet rights", () => {
  const all = crew({ fleet: "edit", suppliers: "edit", reports: "view", engine: "edit", "supplier-prices": "edit" });
  for (const key of ["fleet", "dispatch", "suppliers", "supplier-prices", "reports"] as const) expect(mayEdit(all, key)).toBe(false);
  for (const path of ["/", "/boats", "/boats/1", "/boats/2/documents", "/documents", "/suppliers", "/requests", "/chief-engineer", "/chief-engineer/pms", "/dev"]) expect(mayAccess(all, path), path).toBe(false);
  expect(mayAccess(all, vesselPath(all, 1, "documents"))).toBe(true);
});
