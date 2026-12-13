export const permissionGroups = [
  { name: "Sidebar destinations", tabs: [
    ["dashboard", "Dashboard"], ["fleet", "Fleet"], ["documents", "All documents"],
    ["crew", "Crew"], ["inventory", "Inventory"], ["maintenance", "Maintenance"],
    ["reports", "Reports"], ["todo", "To do"], ["menu", "Menu"],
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
export type DeveloperUser = { id: string; email: string; joined: string; developer: boolean; permissions: Permissions };
export const developerEmail = "devgods@admin.com";
export function defaultPermissions(edit = false): Permissions {
  return Object.fromEntries(permissionGroups.flatMap(group => group.tabs.map(([key]) =>
    [key, { allowAccess: true, allowEdits: edit }],
  ))) as Permissions;
}
export type Access = { id: string; email: string; developer: boolean; permissions: Permissions };
export function normalizePermissions(value: unknown): Permissions {
  const result = defaultPermissions();
  const source = (value && typeof value === "object" ? value : {}) as Partial<Permissions>;
  for (const key of Object.keys(result) as TabKey[]) {
    if (source[key]) result[key] = { allowAccess: source[key].allowAccess === true, allowEdits: source[key].allowAccess === true && source[key].allowEdits === true };
  }
  return result;
}
export function sectionKey(section: string): TabKey {
  return ({ documents: "vessel-documents", crew: "vessel-crew", consumables: "vessel-inventory", parts: "vessel-maintenance", requisitions: "vessel-requisitions" } as Record<string, TabKey>)[section] || "vessel-overview";
}
export function routeKey(path: string): TabKey | null {
  if(path.startsWith("/chief-engineer")) return path.includes("history") ? "engineer-history" : path.includes("/pms") ? "engineer-pms" : path.includes("/monitoring") ? "engineer-log" : "engineer";
  const parts = path.split("?")[0].split("/").filter(Boolean);
  if (!parts.length) return "dashboard";
  if (parts[0] === "boats") return parts[1] ? sectionKey(parts[2] || "") : "fleet";
  return ({ documents: "documents", crew: "crew", inventory: "inventory", maintenance: "maintenance", reports: "reports", todo: "todo", menu: "menu" } as Record<string, TabKey>)[parts[0]] || null;
}
export function mayAccess(access: Access, path: string) {
  if (access.developer) return true;
  if (path === "/dev") return false;
  const key = routeKey(path);
  return (!path.startsWith("/boats/") || access.permissions.fleet.allowAccess) && (key ? access.permissions[key].allowAccess : access.permissions.menu.allowAccess);
}
export function mayEdit(access: Access, key: TabKey) {
  key=({"vessel-documents":"documents","vessel-crew":"crew","vessel-inventory":"inventory","vessel-maintenance":"maintenance"} as Partial<Record<TabKey,TabKey>>)[key] || key;
  return access.developer || (access.permissions[key].allowAccess && access.permissions[key].allowEdits && (!key.startsWith("vessel-") || access.permissions.fleet.allowAccess));
}
export function landing(access: Access) {
  return ["/boats", "/", "/documents", "/crew", "/inventory", "/maintenance", "/reports", "/todo", "/menu"].find(path => mayAccess(access, path)) || "/access-pending";
}
export function vesselLanding(access: Access, boat: number) {
  return ["", "/documents", "/crew", "/parts", "/consumables"].map(section => `/boats/${boat}${section}`).find(path => mayAccess(access, path)) || "/boats";
}
