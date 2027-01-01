import { vesselNumber, type AssignedVessel } from "./boats";
export const permissionGroups = [
  { name: "Sidebar destinations", tabs: [
    ["dashboard", "Dashboard"], ["fleet", "Fleet"], ["documents", "All documents"],
    ["crew", "Crew"], ["inventory", "Inventory"], ["maintenance", "Maintenance"],
    ["reports", "Reports"], ["todo", "To do"], ["menu", "Settings"],
  ] },
  {name:"Chief Engineer",tabs:[["engineer","Console"],["engineer-log","Daily Engine Log"],["engineer-pms","PMS Console"],["engineer-history","History"]]},
  { name: "Vessel tabs · all boats", tabs: [
    ["vessel-overview", "Overview"], ["vessel-documents", "Documents"],
    ["vessel-crew", "Crew"], ["vessel-inventory", "Inventory"], ["vessel-maintenance", "Maintenance"], ["vessel-requisitions", "Requisitions"],
  ] },
] as const;
export type TabKey = typeof permissionGroups[number]["tabs"][number][0];
export type Permission = { allowAccess: boolean; allowEdits: boolean };
export type Permissions = Record<TabKey, Permission>;
export type { AssignedVessel };
export type DeveloperUser = { id: string; email: string; name?: string; hasPin?: boolean; joined: string; developer: boolean; permissions: Permissions; assignedVessel?: AssignedVessel };
export const developerEmail = "devgods@admin.com";
export function defaultPermissions(edit = false): Permissions {
  return Object.fromEntries(permissionGroups.flatMap(group => group.tabs.map(([key]) =>
    [key, { allowAccess: true, allowEdits: edit }],
  ))) as Permissions;
}
export type Access = { documentsManager?: boolean; inventoryProfile?: "inventory-manager"; id: string; email: string; developer: boolean; permissions: Permissions; assignedVessel?: AssignedVessel };
/** The boat this account belongs to, or 0 for the office. */
export const ownBoat = (access: Pick<Access, "assignedVessel">) => vesselNumber(access.assignedVessel);
export function vesselPath(access: Access, boat: number, section = "") {
  const own = ownBoat(access) === boat;
  const base = own ? `/boats/${access.assignedVessel}` : `/boats/${boat}`;
  const mapped = own
    ? ({ parts: "maintenance", drills: "maintenance", oil: "maintenance", consumables: "inventory", dispatch: "" } as Record<string, string>)[section] ?? section : section;
  return `${base}${mapped ? `/${mapped}` : ""}`;
}
export function tugboatCrewPreset(): Permissions {
  const permissions = defaultPermissions();
  for (const key of ["vessel-overview", "vessel-maintenance", "vessel-inventory", "vessel-requisitions", "vessel-documents", "vessel-crew"] as TabKey[]) {
    permissions[key] = { allowAccess: true, allowEdits: !["vessel-overview", "vessel-crew"].includes(key) };
  }
  return permissions;
}
export function normalizePermissions(value: unknown): Permissions {
  const result = defaultPermissions();
  const source = (value && typeof value === "object" ? value : {}) as Partial<Permissions>;
  for (const key of Object.keys(result) as TabKey[]) {
    if (source[key]) result[key] = { allowAccess: source[key].allowAccess === true, allowEdits: source[key].allowAccess === true && source[key].allowEdits === true };
  }
  return result;
}
export function sectionKey(section: string): TabKey {
  return ({ documents: "vessel-documents", crew: "vessel-crew", consumables: "vessel-inventory", parts: "vessel-maintenance", drills: "vessel-maintenance", oil: "vessel-maintenance", requisitions: "vessel-requisitions" } as Record<string, TabKey>)[section] || "vessel-overview";
}
export function routeKey(path: string): TabKey | null {
  if(path.startsWith("/chief-engineer")) return path.includes("history") ? "engineer-history" : path.includes("/pms") ? "engineer-pms" : path.includes("/monitoring") ? "engineer-log" : "engineer";
  const parts = path.split("?")[0].split("/").filter(Boolean);
  if (!parts.length) return "dashboard";
  if (parts[0] === "boats") {
    if (vesselNumber(parts[1])) {
      const maintenanceSub =
        parts[2] === "maintenance" && parts.length === 4 && ["pms", "drills", "oil"].includes(parts[3]);
      if (parts.length > 3 && !maintenanceSub && !(parts[2] === "requisitions" && parts[3] === "new" && parts.length === 4)) return null;
      return ({ "": "vessel-overview", maintenance: "vessel-maintenance", documents: "vessel-documents", crew: "vessel-crew", inventory: "vessel-inventory", requisitions: "vessel-requisitions" } as Record<string, TabKey>)[parts[2] || ""] || null;
    }
    return parts[1] ? sectionKey(parts[2] || "") : "fleet";
  }
  return ({ documents: "documents", crew: "crew", inventory: "inventory", maintenance: "maintenance", reports: "reports", todo: "todo", menu: "menu" } as Record<string, TabKey>)[parts[0]] || null;
}
export function mayAccess(access: Access, path: string) {
  // Anyone may be given a signing role. The page itself only lists what this account can sign.
  if (path === '/sign') return true;
  if (path === '/document-control' || path.startsWith('/document-control/')) return !access.assignedVessel && (access.developer || !!access.documentsManager);
  if (access.documentsManager && !access.developer) return false;
  if (access.assignedVessel && path === "/chief-engineer/monitoring")
    return access.permissions["vessel-maintenance"].allowAccess;
  if (access.assignedVessel) return path === `/boats/${access.assignedVessel}` || path.startsWith(`/boats/${access.assignedVessel}/`)
    ? !!(routeKey(path) && access.permissions[routeKey(path)!].allowAccess) : false;
  if (access.developer) return true;
  if (access.inventoryProfile === "inventory-manager") {
    const route = path.split("?")[0];
    return (route === "/inventory" || /^\/inventory\/items\/[^/]+$/.test(route)) ? access.permissions.inventory.allowAccess : route === "/menu" && access.permissions.menu.allowAccess;
  }
  if (path === "/dev") return false;
  const key = routeKey(path);
  return (!path.startsWith("/boats/") || access.permissions.fleet.allowAccess) && (key ? access.permissions[key].allowAccess : access.permissions.menu.allowAccess);
}
export function mayEdit(access: Access, key: TabKey) {
  if(access.documentsManager && !access.developer)return false;
  if (!access.developer && !access.assignedVessel && access.inventoryProfile === "inventory-manager")
    return key === "inventory" && access.permissions.inventory.allowAccess && access.permissions.inventory.allowEdits;
  if (access.assignedVessel) {
    // The engine log and the PMS checklists are both part of the vessel's own Maintenance tab.
    const scopedKey = key === "engineer-log" || key === "engineer-pms" ? "vessel-maintenance" : key;
    return scopedKey.startsWith("vessel-") && access.permissions[scopedKey].allowAccess && access.permissions[scopedKey].allowEdits;
  }
  key=({"vessel-documents":"documents","vessel-crew":"crew","vessel-inventory":"inventory","vessel-maintenance":"maintenance"} as Partial<Record<TabKey,TabKey>>)[key] || key;
  return access.developer || (access.permissions[key].allowAccess && access.permissions[key].allowEdits && (!key.startsWith("vessel-") || access.permissions.fleet.allowAccess));
}
/** The office sends boats to jobs. A boat's own account may say that its job started or finished. */
export const mayDispatch = (access: Access) => !access.assignedVessel && !access.documentsManager && (access.developer || mayEdit(access, "fleet"));
export const mayReportJob = (access: Access, boat: number) => ownBoat(access) === boat && mayEdit(access, "vessel-maintenance");
export function landing(access: Access) {
  if(access.documentsManager && !access.assignedVessel)return '/document-control';
  if (access.assignedVessel) return mayAccess(access, `/boats/${access.assignedVessel}`) ? `/boats/${access.assignedVessel}` : "/access-pending";
  return ["/boats", "/", "/documents", "/crew", "/inventory", "/maintenance", "/reports", "/todo", "/menu"].find(path => mayAccess(access, path)) || "/access-pending";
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
export function vesselLanding(access: Access, boat: number) {
  return ["", "/documents", "/crew", "/parts", "/consumables"].map(section => `/boats/${boat}${section}`).find(path => mayAccess(access, path)) || "/boats";
}
