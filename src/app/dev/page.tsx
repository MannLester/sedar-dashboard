import { Suspense } from "react";
import { redirect } from "next/navigation";
import { accountsRequest } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { defaultPermissions, normalizePermissions } from "@/lib/permissions";
import { DeveloperDashboard } from "@/components/developer-dashboard";
import { DashboardLoader } from "@/components/dashboard-loader";

async function DeveloperPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  const response = await accountsRequest("?select=id,email,created_at,role,permissions&order=created_at.desc");
  if (!response.ok) throw new Error("Unable to load users");
  const accounts = await response.json();
  const users = accounts.map((account: {id: string; email: string; created_at: string; role: string; permissions: unknown}) => ({
    id: account.id, email: account.email, joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
    developer: account.role === "developer", permissions: account.role === "developer" ? defaultPermissions(true) : normalizePermissions(account.permissions),
  }));
  return <DeveloperDashboard initialUsers={users} />;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><DeveloperPage /></Suspense>;
}
