import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { loadSigning } from "@/lib/signing-store";
import { DashboardLoader } from "@/components/dashboard-loader";
import { boatList } from "@/lib/boats";
import { FleetBoats } from "@/components/fleet-boats";
import { DeveloperShell } from "@/components/developer-shell";
import { SigningRoles } from "@/components/signing-roles";

async function SigningPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  const { setup, people } = await loadSigning();
  const accounts = Object.values(people).sort((a, b) => a.email.localeCompare(b.email));
  return <DeveloperShell page="signing" title="Signing roles" lead="Choose who can sign documents. Roles are optional: use them when only certain people should sign."><FleetBoats boats={boatList()}><SigningRoles initial={setup} initialAccounts={accounts} /></FleetBoats></DeveloperShell>;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><SigningPage /></Suspense>;
}
