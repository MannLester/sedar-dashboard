import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { boatList } from "@/lib/boats";
import { BoatAdmin } from "@/components/boat-admin";
import { DashboardLoader } from "@/components/dashboard-loader";
import { DeveloperShell } from "@/components/developer-shell";
import { FleetBoats } from "@/components/fleet-boats";

async function BoatsPage() {
  const session = await getAccess();
  if (!session) redirect("/login");
  if (!session.developer) redirect("/boats");
  return <DeveloperShell page="boats" title="Boats" lead="Every boat in this list gets the same dashboard, filled with its own records."><FleetBoats boats={boatList()}><BoatAdmin initial={boatList()} /></FleetBoats></DeveloperShell>;
}
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><BoatsPage /></Suspense>;
}
