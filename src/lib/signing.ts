import { boats, boats as allBoats } from "./boats";
import type { Requisition } from "@/app/requisition-actions";
import { jobSignatures, nextSignature, officeSignatures, signaturesFor, type OfficeSignature } from "./material-request";

/** Office roles cover every boat. Boat roles are held for one boat at a time. */
export type SigningRole = { id: string; name: string; scope: "office" | "boat" };
/** `holders[role][place]` lists account ids, where the place is "all" for office roles and the boat number for boat roles. */
export type SigningSetup = { roles: SigningRole[]; holders: Record<string, Record<string, string[]>>; boxes: Record<string, Record<string, string>>;
  /** Documents where each box must be signed by a different person. Off unless the administrator turns it on. */
  onePerBox?: Record<string, boolean>; version?: number };
/** `office` marks accounts that count for a box set to "Any office account", and `repairs` those that count for repairs only. */
export type SigningPerson = { id: string; email: string; name: string; office?: boolean; repairs?: boolean };
/** In place of a role: any office account that may edit Inventory or, for repairs, Maintenance. */
export const anyOffice = "*office", anyOfficeName = "Any office account";
export type People = Record<string, SigningPerson>;
export { boats as boatNumbers };

/** Every document whose signature boxes are assigned to roles. */
export const signingDocuments = [
  { id: "supply", name: "Supply request (SM-023)", note: "Delivered after the last signature", first: "Requested by", firstWho: "The boat that sends it", boxes: officeSignatures as readonly { key: string; label: string }[] },
  { id: "repair", name: "Repair request (SM-024)", note: "Approved after the last signature", first: "Requested by", firstWho: "The boat that sends it", boxes: jobSignatures as readonly { key: string; label: string }[] },
] as const;
const documentOf = (row: Requisition) => row.data.jobForm ? "repair" : "supply";
/** A box nobody has set yet is open to the whole office. */
export const boxSetting = (setup: SigningSetup, document: string, box: string) => setup.boxes[document]?.[box] ?? anyOffice;

/** Sample job titles, used until the administrator changes them. */
export const defaultSetup = (inventoryManagers: string[] = []): SigningSetup => ({
  roles: [
    { id: "inventory-manager", name: "Inventory Manager", scope: "office" },
    { id: "technical-superintendent", name: "Technical Superintendent", scope: "office" },
    { id: "operations-manager", name: "Operations Manager", scope: "office" },
  ],
  holders: { "inventory-manager": { all: inventoryManagers } },
  boxes: { supply: { materialReceipt: anyOffice, materialVerification: anyOffice, materialApproval: anyOffice } },
  version: 2,
});
const firstBoxes: Record<string, string> = { materialReceipt: "inventory-manager", materialVerification: "technical-superintendent", materialApproval: "operations-manager" };
/** A setup saved before boxes became flexible: boxes still on their sample role open up, and deliberate choices stay. */
export const upgradeSetup = (setup: SigningSetup): SigningSetup => setup.version ? setup : { ...setup, version: 2,
  boxes: { ...setup.boxes, supply: Object.fromEntries(Object.entries(setup.boxes.supply || {}).map(([box, role]) => [box, role === firstBoxes[box] ? anyOffice : role])) } };

const place = (role: SigningRole, boat: number) => role.scope === "office" ? "all" : String(boat);
export const roleHolders = (setup: SigningSetup, role: SigningRole | undefined, boat: number, people: People) =>
  role ? (setup.holders[role.id]?.[place(role, boat)] || []).flatMap((id) => people[id] || []) : [];
const anyBox = (setup: SigningSetup, document: string, box: string) => boxSetting(setup, document, box) === anyOffice;
export const officeFor = (document: string, person: SigningPerson | undefined) => !!person && !!(person.office || document === "repair" && person.repairs);
/** Everyone who may sign one box for one boat. */
export const boxPeople = (setup: SigningSetup, document: string, box: string, boat: number, people: People) =>
  anyBox(setup, document, box) ? Object.values(people).filter((person) => officeFor(document, person)) : roleHolders(setup, boxRole(setup, document, box), boat, people);
export const boxRole = (setup: SigningSetup, document: string, box: string) => setup.roles.find((role) => role.id === boxSetting(setup, document, box));

/** Whose turn it is to sign. `people` leaves out the sender and, when the document asks for it, anyone who already signed. */
export type SignTurn = { key: OfficeSignature; label: string; role: string; any: boolean; people: SigningPerson[]; mine: boolean };
export function signTurn(row: Requisition, setup: SigningSetup, people: People, email: string): SignTurn | undefined {
  const step = nextSignature(row);
  if (!step) return undefined;
  const document = documentOf(row), any = anyBox(setup, document, step.key), role = boxRole(setup, document, step.key);
  const signed = new Set([row.requested_by, ...(setup.onePerBox?.[document] ? signaturesFor(row).map((box) => row.data[box.key]?.actor) : [])]);
  const able = boxPeople(setup, document, step.key, row.boat, people).filter((person) => !signed.has(person.email));
  return { key: step.key, label: step.label, role: any ? anyOfficeName : role?.name || "No role chosen", any, people: able, mine: able.some((person) => person.email === email) };
}
export const personName = (person: SigningPerson) => person.name || person.email;
/** "Ben Reyes or Dino Flores, Operations Manager", or a plain warning when nobody can sign. */
export const turnNames = (turn: SignTurn) => turn.people.length ? turn.any ? "any office account" : `${turn.people.map(personName).join(" or ")}, ${turn.role}` : `${turn.role} (nobody can sign yet)`;

export type SigningChange =
  | { type: "add-role"; name: string; scope: SigningRole["scope"] }
  | { type: "rename-role"; role: string; name: string }
  | { type: "remove-role"; role: string }
  | { type: "add-holder"; role: string; place: string; account: string }
  | { type: "remove-holder"; role: string; place: string; account: string }
  | { type: "set-one-per-box"; document: string; on: boolean }
  | { type: "set-box"; document: string; box: string; role: string };

const usedBy = (setup: SigningSetup, role: string) => signingDocuments.some((document) => document.boxes.some((box) => setup.boxes[document.id]?.[box.key] === role));
export const roleInUse = usedBy;
/** Applies one change, or throws a message the administrator can act on. */
export function applySigningChange(setup: SigningSetup, change: SigningChange): SigningSetup {
  const role = "role" in change ? setup.roles.find((item) => item.id === change.role) : undefined;
  if ("role" in change && !role && !(change.type === "set-box" && change.role === anyOffice)) throw new Error("This role no longer exists.");
  const name = "name" in change ? typeof change.name === "string" ? change.name.trim().replace(/\s+/g, " ") : "" : "";
  if ("name" in change) {
    if (!name || name.length > 60) throw new Error("Enter a role name of up to 60 letters.");
    if (setup.roles.some((item) => item !== role && item.name.toLowerCase() === name.toLowerCase())) throw new Error("There is already a role with this name.");
  }
  switch (change.type) {
    case "add-role": {
      if (setup.roles.length >= 40 || !["office", "boat"].includes(change.scope)) throw new Error("This role cannot be added.");
      const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "role";
      let id = base;
      for (let n = 2; setup.roles.some((item) => item.id === id) || setup.holders[id]; n++) id = `${base}-${n}`;
      return { ...setup, roles: [...setup.roles, { id, name, scope: change.scope }] };
    }
    case "rename-role": return { ...setup, roles: setup.roles.map((item) => item === role ? { ...item, name } : item) };
    case "remove-role": {
      if (usedBy(setup, change.role)) throw new Error("A document still uses this role. Choose another role for it first.");
      return { ...setup, roles: setup.roles.filter((item) => item !== role), holders: Object.fromEntries(Object.entries(setup.holders).filter(([id]) => id !== change.role)) };
    }
    case "set-one-per-box": {
      if (!signingDocuments.some((document) => document.id === change.document)) throw new Error("This document no longer exists.");
      return { ...setup, onePerBox: { ...setup.onePerBox, [change.document]: change.on === true } };
    }
    case "set-box": {
      if (!signingDocuments.some((document) => document.id === change.document && document.boxes.some((box) => box.key === change.box))) throw new Error("This signature box no longer exists.");
      return { ...setup, boxes: { ...setup.boxes, [change.document]: { ...setup.boxes[change.document], [change.box]: change.role } } };
    }
    default: {
      if (!(role!.scope === "office" ? change.place === "all" : allBoats.some((boat) => String(boat) === change.place))) throw new Error("Choose a boat for this role.");
      const held = setup.holders[change.role]?.[change.place] || [];
      const next = change.type === "add-holder" ? [...held.filter((id) => id !== change.account), change.account] : held.filter((id) => id !== change.account);
      return { ...setup, holders: { ...setup.holders, [change.role]: { ...setup.holders[change.role], [change.place]: next } } };
    }
  }
}

/** True when each box can be signed by a different person. */
function enoughPeople(boxes: string[][], taken: string[] = []): boolean {
  const [first, ...rest] = boxes;
  return !first || first.some((id) => !taken.includes(id) && enoughPeople(rest, [...taken, id]));
}
/** What would leave a document waiting for ever, in plain words. */
export function signingWarnings(setup: SigningSetup, people: People): string[] {
  return signingDocuments.flatMap((document) => {
    const roles = document.boxes.map((box) => boxRole(setup, document.id, box.key)), boats = roles.some((role) => role?.scope === "boat") ? allBoats : [1];
    const empty = new Map<string, number[]>(), short: number[] = [];
    for (const boat of boats) {
      const held = document.boxes.map((box) => boxPeople(setup, document.id, box.key, boat, people).map((person) => person.id));
      const missing = roles.filter((_, index) => !held[index].length);
      for (const role of missing) { const name = role?.name || `an office account that can edit Inventory${document.id === "repair" ? " or Maintenance" : ""}`, list = empty.get(name) || []; if (!list.includes(boat)) empty.set(name, [...list, boat]); }
      if (setup.onePerBox?.[document.id] && !missing.length && !enoughPeople(held)) short.push(boat);
    }
    const where = (list: number[]) => boats.length > 1 && list.length < boats.length ? ` for Sedar ${list.join(", ")}` : "";
    return [
      ...[...empty].map(([name, list]) => `${document.name}: ${name.startsWith("an ") ? `there is no ${name.slice(3)}` : `nobody holds ${name}`}${where(list)}. It will wait there until you add someone.`),
      ...(short.length ? [`${document.name}: there are not enough people to sign every box${where(short)}. Add another person, or let one person sign more than one box.`] : []),
    ];
  });
}
