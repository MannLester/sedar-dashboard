import { test, expect } from "@playwright/test";
import { mergeCrew, withoutPapers } from "../src/lib/crew-papers";
import type { RecordItem } from "../src/lib/mock";
import { accountLevels, accountState, allTabs, cleanLevels, landing, levelOf, mayAccess, mayDispatch, mayEdit, maySee, savedLevels, type Access, type Levels } from "../src/lib/permissions";
import { initialSuppliers, withinPriceAccess, withoutPrices } from "../src/lib/suppliers";

const person = (levels: Levels): Access => ({ id: "x", email: "x@example.com", developer: false, levels });
const old = (on: string[], edits: string[] = on) => Object.fromEntries(["dashboard", "fleet", "documents", "crew", "inventory", "maintenance", "reports", "todo", "menu", "engineer", "engineer-log", "engineer-pms", "engineer-history", "vessel-overview", "vessel-documents", "vessel-crew", "vessel-inventory", "vessel-maintenance", "vessel-requisitions"].map((key) => [key, { allowAccess: on.includes(key), allowEdits: edits.includes(key) }]));

test("a person opens exactly the tabs that are on, without needing another one", () => {
  const hr = person({ crew: "edit", documents: "view" });
  for (const path of ["/", "/crew", "/documents", "/boats/2/crew", "/menu", "/todo"]) expect(mayAccess(hr, path), path).toBe(true);
  for (const path of ["/boats", "/boats/2", "/inventory", "/requests", "/suppliers", "/maintenance", "/maintenance/oil", "/reports", "/chief-engineer", "/boats/2/consumables", "/boats/2/parts/drills", "/boats/2/requisitions/new", "/dev", "/dev/boats"]) expect(mayAccess(hr, path), path).toBe(false);
  expect([maySee(hr, 3, "crew"), maySee(hr, 3, "drills"), maySee(hr, 3, "dispatch"), mayEdit(hr, "documents")]).toEqual([true, false, false, false]);
  expect([landing(hr), landing(person({}))]).toEqual(["/", "/access-pending"]);
});
test("a feature follows its tab until it gets its own setting, and a closed tab closes it", () => {
  expect(levelOf(person({ maintenance: "edit" }), "oil")).toBe("edit");
  expect(levelOf(person({ maintenance: "view", drills: "edit", oil: "off" }), "drills")).toBe("edit");
  expect(mayAccess(person({ maintenance: "view", oil: "off" }), "/maintenance/oil")).toBe(false);
  expect(levelOf(person({ maintenance: "off", drills: "edit" }), "drills")).toBe("off");
  expect([mayDispatch(person({ fleet: "edit" })), mayDispatch(person({ fleet: "edit", dispatch: "off" })), mayDispatch(person({ fleet: "view", dispatch: "edit" }))]).toEqual([true, false, true]);
});
test("only known settings are saved, and a new account starts with everything off", () => {
  expect(cleanLevels({ crew: "edit", "crew-papers": "edit", drills: "edit", reports: "edit", inventory: "all", admin: "edit" })).toEqual({ crew: "edit", reports: "view" });
  expect(accountLevels({ permissions: savedLevels({}) })).toEqual({});
});
test("accounts from before keep what they could open", () => {
  expect(accountLevels({ permissions: {} })).toEqual({ ...allTabs("view"), suppliers: undefined });
  expect(accountLevels({ permissions: old(["crew", "documents"], ["crew"]) })).toEqual({ crew: "edit", documents: "view" });
  expect(accountLevels({ permissions: old(["fleet", "vessel-crew", "vessel-requisitions", "maintenance"], ["maintenance"]) })).toEqual({ fleet: "view", crew: "view", requests: "edit", maintenance: "edit" });
  // A boat's pages were closed without Fleet, so they do not open now.
  expect(accountLevels({ permissions: old(["vessel-crew"]) })).toEqual({});
  expect(accountLevels({ permissions: old(["inventory", "menu"]), inventory_profile: "inventory-manager" })).toEqual({ inventory: "edit", requests: "edit", suppliers: "edit" });
  expect(accountLevels({ permissions: {}, documents_manager: true })).toEqual({ documents: "edit", crew: "edit" });
  expect(accountLevels({ permissions: old(["vessel-crew", "vessel-maintenance"], ["vessel-maintenance"]), assigned_vessel: "sedar-1" })).toEqual({ crew: "view", maintenance: "edit" });
});
test("hidden crew papers are never sent and never lost", () => {
  const saved: RecordItem = { id: "c", boat: 1, section: "crew", name: "Ana", role: "Cook", detail: "Assigned", days: 20, attachments: ["a"], renewal: true, history: ["old"] };
  const shown = JSON.parse(JSON.stringify(withoutPapers(saved)));
  expect([shown.days, shown.attachments, shown.renewal, shown.history, shown.name]).toEqual([undefined, undefined, undefined, [], "Ana"]);
  expect(mergeCrew(saved, { ...shown, boat: 2, history: ["moved"] }, "edit", "off")).toMatchObject({ boat: 2, days: 20, attachments: ["a"], renewal: true, history: ["moved", "old"] });
  expect(mergeCrew(saved, { ...saved, days: 400, boat: 2 }, "edit", "view")).toMatchObject({ boat: 2, days: 20, history: ["old"] });
  expect(mergeCrew(saved, { ...saved, days: 400, boat: 2, name: "Eve" }, "view", "edit")).toMatchObject({ boat: 1, days: 400, name: "Ana" });
  expect(() => mergeCrew(saved, saved, "view", "view")).toThrow();
  expect(() => mergeCrew(undefined, saved, "view", "edit")).toThrow();
});
test("hidden supplier prices are never sent and never lost", () => {
  const link = initialSuppliers.links[0], ids = { type: "link" as const, supplierId: link.supplierId, itemId: link.itemId };
  expect(withoutPrices(initialSuppliers).links.every((row) => row.price === undefined)).toBe(true);
  expect(withinPriceAccess(initialSuppliers, { ...ids, terms: { price: undefined, leadDays: 9, preferred: false } }, true, false)).toMatchObject({ terms: { price: link.price, leadDays: 9 } });
  expect(withinPriceAccess(initialSuppliers, { ...ids, terms: { price: 5, leadDays: 9, preferred: false } }, false, true)).toMatchObject({ terms: { price: 5, leadDays: link.leadDays, preferred: link.preferred } });
  expect(() => withinPriceAccess(initialSuppliers, { type: "remove-supplier", supplierId: link.supplierId }, false, true)).toThrow();
});
test("turning an account off or changing its password keeps its tabs", () => {
  const saved = savedLevels({ crew: "edit" }, { off: true, since: 5 });
  expect([accountLevels({ permissions: saved }), accountState(saved)]).toEqual([{ crew: "edit" }, { off: true, since: 5 }]);
  expect([accountState({}), accountState(savedLevels({ crew: "edit" }))]).toEqual([{}, {}]);
});
