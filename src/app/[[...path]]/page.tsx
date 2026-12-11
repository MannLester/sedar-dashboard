import { Suspense } from "react";
import Dashboard from "@/components/dashboard";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { landing, mayAccess } from "@/lib/permissions";
import { AccessProvider } from "@/components/access-provider";
import { DashboardLoader } from "@/components/dashboard-loader";

async function AuthenticatedDashboard({ params }: PageProps<"/[[...path]]">) {
  const session = await getAccess();
  if (!session) redirect("/login");
  const path = "/" + ((await params).path || []).join("/");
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
