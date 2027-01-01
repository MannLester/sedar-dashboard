import { Suspense } from "react";
import { redirect } from "next/navigation";
import { accountsRequest } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { loadSigningSetup } from "@/lib/signing-store";
import { DashboardLoader } from "@/components/dashboard-loader";
import { DeveloperShell } from "@/components/developer-shell";
import { SigningRoles } from "@/components/signing-roles";

async function SigningPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  const [{ setup }, response] = await Promise.all([loadSigningSetup(), accountsRequest("?select=id,email,full_name&order=email.asc")]);
  if (!response.ok) throw new Error("Unable to load accounts");
  const accounts = (await response.json() as { id: string; email: string; full_name: string | null }[]).map((account) => ({ id: account.id, email: account.email, name: account.full_name || "" }));
  return <DeveloperShell page="signing" title="Signing roles" lead="Choose who can sign documents. Anyone with the role can sign, and one signature is enough."><SigningRoles initial={setup} initialAccounts={accounts} /></DeveloperShell>;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><SigningPage /></Suspense>;
}
