import { vesselNumber, type AssignedVessel } from "./boats";
export type { AssignedVessel };

/** What an account may do with one tab or one feature inside it. */
export type Level = "off" | "view" | "edit";
type Feature = { key: string; label: string; help: string };
type Tab = { key: string; label: string; help: string; boat?: true; viewOnly?: true; features?: readonly Feature[] };
/** Every tab once, for people and boats alike. `boat` marks the ones a boat account can have. A new tab or feature only has to be added here to get its own setting. */
export const accessTabs = [
  { key: "fleet", label: "Fleet", help: "The list of boats and each boat's page", features: [{ key: "dispatch", label: "Log Dispatch", help: "Edit sends a boat to a job" }] },
  { key: "documents", label: "Documents", help: "Certificates and licenses of the boats", boat: true },
  { key: "crew", label: "Crew", help: "Names, positions and which boat they are on", boat: true, features: [{ key: "crew-papers", label: "Crew papers", help: "Expiry dates, copies and history" }] },
  { key: "inventory", label: "Inventory", help: "Stock in the supply room and on the boats", boat: true },
  { key: "requests", label: "Requests", help: "Supply and repair requests from the boats", boat: true },
  { key: "suppliers", label: "Suppliers", help: "Who sells each item and how to call them", features: [{ key: "supplier-prices", label: "Supplier prices", help: "What each supplier charges" }] },
  { key: "maintenance", label: "Maintenance", help: "Service hours and engine checklists", boat: true, features: [{ key: "drills", label: "Safety drills", help: "Drill dates and who attended" }, { key: "oil", label: "Oil analysis", help: "Oil samples and results" }] },
  { key: "engine", label: "Engine room", help: "Daily engine log, PMS console and history" },
  { key: "reports", label: "Reports", help: "A summary of the tabs this person has", viewOnly: true },
] as const satisfies readonly Tab[];
type AccessTab = typeof accessTabs[number];
export type TabKey = AccessTab["key"];
export type FeatureKey = Extract<AccessTab, { features: unknown }>["features"][number]["key"];
export type AccessKey = TabKey | FeatureKey;
/** A tab that is missing is off. A feature that is missing follows its tab. */
export type Levels = Partial<Record<AccessKey, Level>>;
const levels: readonly string[] = ["off", "view", "edit"];
const tabs: readonly (Tab & { key: TabKey })[] = accessTabs;
export const tabFeatures = (tab: TabKey) => (tabs.find((item) => item.key === tab)?.features || []) as readonly (Feature & { key: FeatureKey })[];
const parents = Object.fromEntries(tabs.flatMap((tab) => (tab.features || []).map((feature) => [feature.key, tab.key]))) as Record<FeatureKey, TabKey>;
export const tabsFor = (boat: boolean) => tabs.filter((tab) => !boat || tab.boat);

export type DeveloperUser = { id: string; email: string; name?: string; hasPin?: boolean; joined: string; developer: boolean; levels: Levels; off?: boolean; assignedVessel?: AssignedVessel };
export type Access = { id: string; email: string; name?: string; developer: boolean; levels: Levels; assignedVessel?: AssignedVessel };
export const allTabs = (level: Level): Levels => Object.fromEntries(tabs.map((tab) => [tab.key, level === "edit" && tab.viewOnly ? "view" : level]));
/** The usual settings for a boat's own account. */
export const captainLevels = (): Levels => ({ documents: "edit", crew: "view", inventory: "edit", requests: "edit", maintenance: "edit" });

/** Keeps only settings that mean something, so nothing unexpected is ever saved. */
export function cleanLevels(value: unknown): Levels {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>, result: Levels = {};
  for (const tab of tabs) {
    const level = source[tab.key];
    if (typeof level !== "string" || !levels.includes(level) || level === "off") continue;
    result[tab.key] = tab.viewOnly ? "view" : level as Level;
    for (const feature of tabFeatures(tab.key)) { const own = source[feature.key]; if (typeof own === "string" && levels.includes(own) && own !== level) result[feature.key] = own as Level; }
  }
  return result;
}
/** `off`: the account cannot sign in. `since`: anyone who signed in before this moment has to sign in again. */
export type AccountState = { off?: boolean; since?: number };
export const savedLevels = (value: Levels, state: AccountState = {}) => ({ version: 2, levels: cleanLevels(value), ...(state.off ? { off: true } : {}), ...(state.since ? { since: state.since } : {}) });
export function accountState(permissions: unknown): AccountState {
  const stored = (permissions && typeof permissions === "object" ? permissions : {}) as AccountState;
  return { off: stored.off === true || undefined, since: typeof stored.since === "number" ? stored.since : undefined };
}

type Stored = { permissions: unknown; assigned_vessel?: string | null; inventory_profile?: string | null; documents_manager?: boolean | null };
/** Reads an account's settings. Accounts saved before tabs had one setting each keep what they could already open. */
export function accountLevels(account: Stored): Levels {
  const stored = (account.permissions && typeof account.permissions === "object" ? account.permissions : {}) as { version?: number; levels?: unknown };
  if (stored.version === 2) return cleanLevels(stored.levels);
  const old = stored as Record<string, { allowAccess?: boolean; allowEdits?: boolean } | undefined>;
  // An old setting that was never saved meant "can look".
  const was = (key: string): Level => !old[key] ? "view" : old[key]!.allowAccess !== true ? "off" : old[key]!.allowEdits === true ? "edit" : "view";
  if (account.assigned_vessel) return cleanLevels({ documents: was("vessel-documents"), crew: was("vessel-crew"), inventory: was("vessel-inventory"), requests: was("vessel-requisitions"), maintenance: was("vessel-maintenance") });
  if (account.inventory_profile === "inventory-manager") return cleanLevels({ inventory: was("inventory"), requests: was("inventory"), suppliers: was("inventory") });
  if (account.documents_manager) return cleanLevels({ documents: "edit", crew: "edit" });
  const fleet = was("fleet"), onBoat = (key: string) => fleet !== "off" && was(key) !== "off";
  const both = (tab: string, boat: string): Level => was(tab) !== "off" ? was(tab) : onBoat(boat) ? "view" : "off";
  const engine = ["engineer", "engineer-log", "engineer-pms", "engineer-history"].map(was);
  return cleanLevels({
    fleet, documents: both("documents", "vessel-documents"), crew: both("crew", "vessel-crew"), inventory: both("inventory", "vessel-inventory"), maintenance: both("maintenance", "vessel-maintenance"),
    requests: !onBoat("vessel-requisitions") ? "off" : was("maintenance") === "edit" || was("inventory") === "edit" ? "edit" : "view",
    engine: was("engineer-log") === "edit" && was("engineer-pms") === "edit" ? "edit" : engine.some((level) => level !== "off") ? "view" : "off",
    reports: was("reports"),
  });
}

/** The one place that decides what an account may do. Every page, button and server action asks here. */
export function levelOf(access: Pick<Access, "developer" | "levels" | "assignedVessel">, key: AccessKey): Level {
  // On a boat, the engine log and the checklists are part of its own Maintenance tab.
  const asked = access.assignedVessel && key === "engine" ? "maintenance" : key;
  const tab = parents[asked as FeatureKey] || asked as TabKey, info = tabs.find((item) => item.key === tab)!;
  if (access.assignedVessel && !info.boat) return "off";
  if (access.developer && !access.assignedVessel) return info.viewOnly ? "view" : "edit";
  const level = access.levels[tab] || "off";
  return level === "off" ? "off" : access.levels[asked] || level;
}
export const mayView = (access: Pick<Access, "developer" | "levels" | "assignedVessel">, key: AccessKey) => levelOf(access, key) !== "off";
export const mayEdit = (access: Pick<Access, "developer" | "levels" | "assignedVessel">, key: AccessKey) => levelOf(access, key) === "edit";
const hasAnyTab = (access: Access) => tabsFor(!!access.assignedVessel).some((tab) => mayView(access, tab.key));

/** The boat this account belongs to, or 0 for the office. */
export const ownBoat = (access: Pick<Access, "assignedVessel">) => vesselNumber(access.assignedVessel);
export function vesselPath(access: Access, boat: number, section = "") {
  const own = ownBoat(access) === boat;
  const base = own ? `/boats/${access.assignedVessel}` : `/boats/${boat}`;
  const mapped = own
    ? ({ parts: "maintenance", drills: "maintenance", oil: "maintenance", consumables: "inventory", dispatch: "" } as Record<string, string>)[section] ?? section : section;
  return `${base}${mapped ? `/${mapped}` : ""}`;
}
/** The setting that covers one kind of record. */
export function sectionKey(section: string): AccessKey {
  return ({ documents: "documents", crew: "crew", consumables: "inventory", inventory: "inventory", parts: "maintenance", maintenance: "maintenance", drills: "drills", oil: "oil", dispatch: "dispatch", requisitions: "requests" } as Record<string, AccessKey>)[section] || "fleet";
}
/** Whether this account may see one kind of record of one boat. A boat always sees its own jobs. */
export function maySee(access: Access, boat: number, section: string) {
  const own = ownBoat(access);
  return own ? own === boat && (section === "dispatch" || mayView(access, sectionKey(section))) : mayView(access, sectionKey(section));
}
/** The setting a page belongs to. "any" opens for everyone who has at least one tab, and null is no page at all. */
export function routeKey(path: string): AccessKey | "any" | null {
  const parts = path.split("?")[0].split("/").filter(Boolean);
  if (!parts.length) return "any";
  if (parts[0] === "chief-engineer") return "engine";
  if (parts[0] === "boats") {
    if (parts.length < 3) return "fleet";
    const [, , section, sub] = parts, maintenance = section === "maintenance" || section === "parts";
    if (parts.length > 4 || sub && !(maintenance && ["pms", "drills", "oil"].includes(sub)) && !(section === "requisitions" && sub === "new")) return null;
    return maintenance && sub === "pms" ? "engine" : maintenance && sub ? sub as "drills" | "oil" : sectionKey(section);
  }
  if (path.split("?")[0] === "/maintenance/oil") return "oil";
  return ({ documents: "documents", crew: "crew", inventory: "inventory", requests: "requests", suppliers: "suppliers", maintenance: "maintenance", reports: "reports" } as Record<string, AccessKey>)[parts[0]] || "any";
}
export function mayAccess(access: Access, path: string) {
  // Anyone may be given a signing role. The page itself only lists what this account can sign.
  if (path === "/sign") return true;
  const route = path.split("?")[0], key = routeKey(route);
  if (access.assignedVessel) {
    const home = `/boats/${access.assignedVessel}`;
    if (route === "/chief-engineer/monitoring") return mayView(access, "maintenance");
    if (route === home) return hasAnyTab(access);
    return route.startsWith(`${home}/`) && !!key && key !== "any" && key !== "fleet" && mayView(access, key);
  }
  if (route === "/dev" || route.startsWith("/dev/")) return access.developer;
  return key === "any" ? hasAnyTab(access) : !!key && mayView(access, key);
}
/** The office sends boats to jobs. A boat's own account may say that its job started or finished. */
export const mayDispatch = (access: Access) => !access.assignedVessel && mayEdit(access, "dispatch");
export const mayReportJob = (access: Access, boat: number) => ownBoat(access) === boat && mayEdit(access, "maintenance");
export function landing(access: Access) {
  if (!hasAnyTab(access)) return "/access-pending";
  return access.assignedVessel ? `/boats/${access.assignedVessel}` : "/";
}

/**
 * Older maintenance links (the boat's number, the `parts` name and the `?boat=` workspace) all open
 * the boat account's own Maintenance page. Returns null for every other path.
 */
export function legacyMaintenanceLanding(access: Access, path: string, search = "") {
  const boat = ownBoat(access);
  if (!boat) return null;
  const clean = path.split("?")[0], home = `/boats/${access.assignedVessel}`;
  const own = [`/boats/${boat}/parts`, `/boats/${boat}/maintenance`, `${home}/parts`].includes(clean);
  return own || clean === "/maintenance" && new URLSearchParams(search).get("boat") === String(boat) ? `${home}/maintenance` : null;
}
/** The first page of a boat this account may open. */
export function vesselLanding(access: Access, boat: number) {
  return ["", "/documents", "/crew", "/parts", "/consumables", "/requisitions"].map((section) => `/boats/${boat}${section}`).find((path) => mayAccess(access, path)) || "/";
}
