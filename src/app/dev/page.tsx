import { Suspense } from "react";
import { redirect } from "next/navigation";
import { accountsRequest } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { accountLevels, accountState, allTabs } from "@/lib/permissions";
import { asVessel, boatList } from "@/lib/boats";
import { FleetBoats } from "@/components/fleet-boats";
import { DeveloperDashboard } from "@/components/developer-dashboard";
import { DashboardLoader } from "@/components/dashboard-loader";

async function DeveloperPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  const response = await accountsRequest("?select=id,email,full_name,pin_hash,created_at,role,permissions,assigned_vessel,inventory_profile,documents_manager&order=created_at.desc");
  if (!response.ok) throw new Error("Unable to load users");
  const accounts = await response.json();
  const users = accounts.map((account: {id: string; email: string; full_name: string | null; pin_hash: string | null; created_at: string; role: string; permissions: unknown; assigned_vessel: string | null; inventory_profile: string | null; documents_manager: boolean | null}) => ({
    id: account.id, email: account.email, name: account.full_name || "", hasPin: !!account.pin_hash, joined: new Date(account.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }),
    developer: account.role === "developer", levels: account.role === "developer" ? allTabs("edit") : accountLevels(account), off: account.role !== "developer" && !!accountState(account.permissions).off,
    assignedVessel: asVessel(account.assigned_vessel),
  }));
  return <FleetBoats boats={boatList()}><DeveloperDashboard initialUsers={users} /></FleetBoats>;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><DeveloperPage /></Suspense>;
}
