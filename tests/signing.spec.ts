import { test, expect } from "@playwright/test";
import type { Requisition } from "../src/app/requisition-actions";
import { requestStep } from "../src/lib/captain-requests";
import { jobSignatures, materialRequestStatus, nextSignature, requestStatus } from "../src/lib/material-request";
import { applySigningChange, defaultSetup, signingWarnings, signTurn, turnNames, upgradeSetup, type People, type SigningSetup } from "../src/lib/signing";

const people: People = Object.fromEntries([["a", "Ana"], ["b", "Ben"], ["c", "Carla"], ["d", "Dino"]].map(([id, name]) => [id, { id, name, email: `${id}@sedar.com` }]));
const byRole = { materialReceipt: "inventory-manager", materialVerification: "technical-superintendent", materialApproval: "operations-manager" };
const repairBy = Object.fromEntries(jobSignatures.map((box) => [box.key, "inventory-manager"]));
const full: SigningSetup = { ...defaultSetup(["a"]), boxes: { supply: byRole, repair: repairBy }, onePerBox: { supply: true }, holders: { "inventory-manager": { all: ["a"] }, "technical-superintendent": { all: ["b"] }, "operations-manager": { all: ["c", "d", "b"] } } };
const signed = (id: string) => ({ actor: `${id}@sedar.com`, name: id, at: "2026-12-16T01:00:00Z", signature: [] });
const request = (data: object = {}, status = "Pending Approval") => ({ id: 7, boat: 1, kind: "SR", status, requested_by: "sedar1@sedar.com", created_at: "2026-12-15T17:00:00Z", data: { title: "x", items: [], materialForm: {}, ...data } }) as unknown as Requisition;

test("only the role whose turn it is can sign, and anyone holding it may", () => {
  const first = request();
  expect(signTurn(first, full, people, "a@sedar.com")).toMatchObject({ label: "Received by", role: "Inventory Manager", mine: true });
  expect(signTurn(first, full, people, "c@sedar.com")?.mine).toBe(false);
  const last = request({ materialReceipt: signed("a"), materialVerification: signed("b") });
  expect(["a", "b", "c", "d"].map((id) => signTurn(last, full, people, `${id}@sedar.com`)?.mine)).toEqual([false, false, true, true]);
  expect(signTurn(last, full, people, "")?.people.map((person) => person.name)).toEqual(["Carla", "Dino"]);
});
test("the sender cannot sign their own request, and a deleted account holds nothing", () => {
  expect(signTurn({ ...request(), requested_by: "a@sedar.com" }, full, people, "a@sedar.com")?.mine).toBe(false);
  expect(signTurn(request(), full, {}, "a@sedar.com")?.people).toEqual([]);
});
test("a request that was sent back cannot be signed until the boat sends it again", () => {
  const back = request({ returned: { note: "Wrong size", by: "a@sedar.com", name: "Ana", role: "Inventory Manager", box: "Received by", at: "2026-12-16T01:00:00Z" } });
  expect(signTurn(back, full, people, "a@sedar.com")).toBeUndefined();
  expect([materialRequestStatus(back), requestStep(back).step]).toEqual(["Sent back", "fix"]);
});
test("a boat role signs only for its own boat", () => {
  let setup = applySigningChange(full, { type: "add-role", name: "Chief Engineer", scope: "boat" });
  setup = applySigningChange(setup, { type: "add-holder", role: "chief-engineer", place: "1", account: "d" });
  setup = applySigningChange(setup, { type: "set-box", document: "supply", box: "materialReceipt", role: "chief-engineer" });
  expect(signTurn(request(), setup, people, "d@sedar.com")?.mine).toBe(true);
  expect(signTurn({ ...request(), boat: 2 }, setup, people, "d@sedar.com")?.mine).toBe(false);
  expect(signingWarnings(setup, people)).toEqual(["Supply request (SM-023): nobody holds Chief Engineer for Sedar 2, 3, 4, 5, 6, 7, 8, 9. It will wait there until you add someone."]);
  expect(() => applySigningChange(setup, { type: "add-holder", role: "chief-engineer", place: "all", account: "d" })).toThrow(/boat/);
});
test("roles keep clear names and cannot be removed while a document needs them", () => {
  expect(() => applySigningChange(full, { type: "add-role", name: " operations  manager ", scope: "office" })).toThrow(/already/);
  expect(() => applySigningChange(full, { type: "rename-role", role: "operations-manager", name: " " })).toThrow(/Enter/);
  expect(() => applySigningChange(full, { type: "remove-role", role: "operations-manager" })).toThrow(/still uses/);
  const added = applySigningChange(full, { type: "add-role", name: "Port Captain", scope: "office" });
  expect(applySigningChange(added, { type: "remove-role", role: "port-captain" }).roles).toEqual(full.roles);
  const twice = applySigningChange(full, { type: "add-holder", role: "inventory-manager", place: "all", account: "a" });
  expect(twice.holders["inventory-manager"].all).toEqual(["a"]);
});
test("the administrator is warned when a document could never be finished", () => {
  expect(signingWarnings(full, people)).toEqual([]);
  expect(signingWarnings({ ...defaultSetup(["a"]), boxes: { supply: byRole, repair: repairBy } }, people)).toHaveLength(2);
  const same = { ...full, holders: { ...full.holders, "operations-manager": { all: ["b"] } } };
  expect(signingWarnings(same, people)[0]).toContain("not enough people");
});
test("by default any office account may sign every box, but never the sender or a boat", () => {
  const office: People = { ...people, a: { ...people.a, office: true }, b: { ...people.b, office: true } }, setup = defaultSetup(["a"]);
  const later = request({ materialReceipt: signed("a"), materialVerification: signed("a") });
  expect(["a", "b", "c"].map((id) => signTurn(later, setup, office, `${id}@sedar.com`)?.mine)).toEqual([true, true, false]);
  expect(signTurn({ ...later, requested_by: "a@sedar.com" }, setup, office, "a@sedar.com")?.mine).toBe(false);
  expect(turnNames(signTurn(later, setup, office, "")!)).toBe("any office account");
  expect(signingWarnings(setup, office)).toEqual([]);
  expect(signingWarnings(setup, people)[0]).toContain("there is no office account");
  const strict = applySigningChange(setup, { type: "set-one-per-box", document: "supply", on: true });
  expect(signTurn(later, strict, office, "a@sedar.com")?.mine).toBe(false);
  expect(signingWarnings(strict, office)[0]).toContain("not enough people");
});
test("an older setup opens up only the boxes nobody had changed", () => {
  const old = { roles: full.roles, holders: full.holders, boxes: { supply: { ...byRole, materialApproval: "port-captain" } } };
  const now = upgradeSetup(old);
  expect(now.boxes.supply).toEqual({ materialReceipt: "*office", materialVerification: "*office", materialApproval: "port-captain" });
  expect(upgradeSetup({ ...now, boxes: { supply: byRole } }).boxes.supply).toEqual(byRole);
});

test("a repair on form SM-024 is signed in its own four boxes, and older repairs are left as they were", () => {
  const office: People = { ...people, a: { ...people.a, office: true }, b: { ...people.b, repairs: true } }, setup = defaultSetup();
  const repair = (data: object = {}) => ({ ...request({ materialForm: undefined, jobForm: {}, ...data }), kind: "SJR" }) as Requisition;
  const order = [], given: Record<string, object> = {};
  for (let next = nextSignature(repair()); next; next = nextSignature(repair(given))) { order.push([next.label, requestStatus(repair(given))]); given[next.key] = signed("a"); }
  expect(order).toEqual([["Received by", "Submitted"], ["Verified by", "Received"], ["Noted by", "Verified"], ["Approved for payment by", "Noted"]]);
  expect(["a", "b", "c"].map((id) => signTurn(repair(), setup, office, `${id}@sedar.com`)?.mine)).toEqual([true, true, false]);
  expect(signTurn(request(), setup, office, "b@sedar.com")?.mine).toBe(false);
  expect(requestStep(repair({ returned: { note: "x" } })).step).toBe("fix");
  expect(signTurn({ ...request({ materialForm: undefined }), kind: "SJR" } as Requisition, setup, office, "a@sedar.com")).toBeUndefined();
  const only = applySigningChange(setup, { type: "set-box", document: "repair", box: "jobApproval", role: "operations-manager" });
  expect(signTurn(repair({ jobReceipt: signed("a") }), only, office, "b@sedar.com")?.mine).toBe(true);
  expect(signTurn(repair({ jobReceipt: signed("a"), jobVerification: signed("a"), jobNote: signed("a") }), only, office, "b@sedar.com")?.mine).toBe(false);
});
