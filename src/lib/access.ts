import "server-only";
import { accountsRequest, getSession } from "./auth";
import { loadBoats } from "./boat-store";
import { asVessel } from "./boats";
import { accountLevels, allTabs, type Access } from "./permissions";

export async function getAccess(): Promise<Access | null> {
  const session = await getSession();
  if (!session || !/^[0-9a-f-]{36}$/i.test(session.id)) return null;
  const query = new URLSearchParams({ id: `eq.${session.id}`, select: "id,email,full_name,role,permissions,assigned_vessel,inventory_profile,documents_manager", limit: "1" });
  const [response] = await Promise.all([accountsRequest(`?${query}`), loadBoats()]);
  if (!response.ok) throw new Error("Unable to load account permissions");
  const [account] = await response.json();
  if (!account) return null;
  const developer = account.role === "developer";
  return { id: account.id, email: account.email, name: account.full_name || undefined, developer, assignedVessel: asVessel(account.assigned_vessel), levels: developer ? allTabs("edit") : accountLevels(account) };
}
