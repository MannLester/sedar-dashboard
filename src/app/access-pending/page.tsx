import Link from "next/link";
import { PendingAccessRefresh } from "@/components/pending-access-refresh";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { landing } from "@/lib/permissions";
import { signOut } from "@/app/auth-actions";
import { DashboardLoader } from "@/components/dashboard-loader";
async function Content() {
  const access = await getAccess();
  if (!access) redirect("/login");
  const destination = landing(access);
  if (destination !== "/access-pending") redirect(destination);
  return <main className="auth-loading"><section><h1>Almost ready</h1><p>Your account works, but no pages are open for you yet. Ask the administrator to choose them. This page opens by itself.</p><PendingAccessRefresh /><Link href="/">Check access again</Link><form action={signOut}><button>Sign out</button></form></section></main>;
}
export default function Page() { return <Suspense fallback={<DashboardLoader />}><Content /></Suspense>; }
