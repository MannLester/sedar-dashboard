import "server-only";
import { accountsRequest, getSession } from "./auth";
import { defaultPermissions, normalizePermissions, type Access } from "./permissions";

// Allow the mock dashboard to be explored locally before a database is configured.
// Never enable this shortcut in a production build.
function localDemoAccess(): Access | null {
  if (process.env.NODE_ENV !== "development" || (process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY)) return null;
  return {
    id: "local-demo",
    email: "demo@localhost",
    developer: false,
    permissions: defaultPermissions(),
  };
}

export async function getAccess(): Promise<Access | null> {
  const demo = localDemoAccess();
  if (demo) return demo;
  const session = await getSession();
  if (!session || !/^[0-9a-f-]{36}$/i.test(session.id)) return null;
  const query = new URLSearchParams({ id: `eq.${session.id}`, select: "id,email,role,permissions", limit: "1" });
  const response = await accountsRequest(`?${query}`);
  if (!response.ok) throw new Error("Unable to load account permissions");
  const [account] = await response.json();
  if (!account) return null;
  const developer = account.role === "developer";
  return { id: account.id, email: account.email, developer, permissions: developer ? defaultPermissions(true) : normalizePermissions(account.permissions) };
}
