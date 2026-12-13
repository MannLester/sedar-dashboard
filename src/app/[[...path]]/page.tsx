import { Suspense } from "react";
import Dashboard from "@/components/dashboard";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { legacyMaintenanceLanding, landing, mayAccess } from "@/lib/permissions";
import { AccessProvider } from "@/components/access-provider";
import { DashboardLoader } from "@/components/dashboard-loader";

async function AuthenticatedDashboard({ params, searchParams }: PageProps<"/[[...path]]">) {
  const path = "/" + ((await params).path || []).join("/");
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!mayAccess(session, path)) {
    const query = new URLSearchParams(
      Object.entries((await searchParams) ?? {}).flatMap(([key, value]) =>
        (Array.isArray(value) ? value : value == null ? [] : [value]).map(
          (item) => [key, item] as [string, string],
        ),
      ),
    ).toString();
    redirect(legacyMaintenanceLanding(session, path, query) ?? landing(session));
  }
  return <AccessProvider initial={session}><DashboardLoader key={path} opening /><Dashboard email={session.email} /></AccessProvider>;
}

export default function Page(props: PageProps<"/[[...path]]">) {
  return (
    <Suspense fallback={<DashboardLoader />}>
      <AuthenticatedDashboard {...props} />
    </Suspense>
  );
}
