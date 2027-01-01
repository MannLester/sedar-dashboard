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
  const response = await accountsRequest("?select=id,email,full_name,pin_hash,created_at,role,permissions,assigned_vessel&order=created_at.desc");
  if (!response.ok) throw new Error("Unable to load users");
  const accounts = await response.json();
  const users = accounts.map((account: {id: string; email: string; full_name: string | null; pin_hash: string | null; created_at: string; role: string; permissions: unknown; assigned_vessel: string | null}) => ({
    id: account.id, email: account.email, name: account.full_name || "", hasPin: !!account.pin_hash, joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
    developer: account.role === "developer", permissions: account.role === "developer" ? defaultPermissions(true) : normalizePermissions(account.permissions),
    assignedVessel: account.assigned_vessel === "sedar-1" ? "sedar-1" as const : null,
  }));
  return <DeveloperDashboard initialUsers={users} />;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><DeveloperPage /></Suspense>;
}
