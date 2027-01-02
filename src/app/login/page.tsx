import { Suspense } from "react";
import { connection } from "next/server";
import { AuthForm } from "@/components/auth-form";
import { DashboardLoader } from "@/components/dashboard-loader";

async function Content() { await connection(); return <AuthForm />; }
export default function Page() {
  return <Suspense fallback={<DashboardLoader />}><Content /></Suspense>;
}
