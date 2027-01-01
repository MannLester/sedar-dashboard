import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { loadSigning } from "@/lib/signing-store";
import { DashboardLoader } from "@/components/dashboard-loader";
import { DeveloperShell } from "@/components/developer-shell";
import { SigningRoles } from "@/components/signing-roles";

async function SigningPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  const { setup, people } = await loadSigning();
  const accounts = Object.values(people).sort((a, b) => a.email.localeCompare(b.email));
  return <DeveloperShell page="signing" title="Signing roles" lead="Choose who can sign documents. Roles are optional: use them when only certain people should sign."><SigningRoles initial={setup} initialAccounts={accounts} /></DeveloperShell>;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><SigningPage /></Suspense>;
}
