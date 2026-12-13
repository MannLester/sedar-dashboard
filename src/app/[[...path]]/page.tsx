import { Suspense } from "react";
import Dashboard from "@/components/dashboard";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { landing, mayAccess } from "@/lib/permissions";
import { AccessProvider } from "@/components/access-provider";
import { DashboardLoader } from "@/components/dashboard-loader";
import { Sedar1Workspace } from "@/components/sedar1-workspace";

async function AuthenticatedDashboard({ params }: PageProps<"/[[...path]]">) {
  const path = "/" + ((await params).path || []).join("/");
  const session = await getAccess();
  if (!session) redirect("/login");
  if (path === "/boats/sedar-1" || path.startsWith("/boats/sedar-1/")) {
    if (!mayAccess(session, path)) redirect(landing(session));
    return <AccessProvider initial={session}><Sedar1Workspace /></AccessProvider>;
  }
  if (!mayAccess(session, path)) redirect(landing(session));
  return <AccessProvider initial={session}><DashboardLoader key={path} opening /><Dashboard email={session.email} /></AccessProvider>;
}

export default function Page(props: PageProps<"/[[...path]]">) {
  return (
    <Suspense fallback={<DashboardLoader />}>
      <AuthenticatedDashboard {...props} />
    </Suspense>
  );
}
