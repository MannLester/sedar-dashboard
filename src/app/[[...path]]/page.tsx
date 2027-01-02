import { Suspense } from "react";
import Dashboard from "@/components/dashboard";
import { ShellSkeleton } from "@/components/shell-skeleton";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { legacyMaintenanceLanding, landing, mayAccess } from "@/lib/permissions";
import { boatList } from "@/lib/boats";
import { FleetBoats } from "@/components/fleet-boats";
import { AccessProvider } from "@/components/access-provider";

async function AuthenticatedDashboard({ params, searchParams }: PageProps<"/[[...path]]">) {
  const path = "/" + ((await params).path || []).join("/");
  const session = await getAccess();
  if (!session) redirect("/login");
  // Requests and Suppliers used to be parts of the Inventory page.
  const tab = path === "/inventory" ? (await searchParams)?.tab : undefined, supplier = (await searchParams)?.supplier;
  if (tab === "requests" || tab === "suppliers") redirect(`/${tab}${typeof supplier === "string" ? `?supplier=${encodeURIComponent(supplier)}` : ""}`);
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
  return <FleetBoats boats={boatList()}><AccessProvider initial={session}><Dashboard email={session.email} /></AccessProvider></FleetBoats>;
}

export default function Page(props: PageProps<"/[[...path]]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedDashboard {...props} />
    </Suspense>
  );
}
