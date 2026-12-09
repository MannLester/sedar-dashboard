import { Suspense } from "react";
import Dashboard from "@/components/dashboard";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

async function AuthenticatedDashboard() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <Dashboard email={session.email} />;
}

export default function Page() {
  return (
    <Suspense fallback={<main>Loading Sedar...</main>}>
      <AuthenticatedDashboard />
    </Suspense>
  );
}
