import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { landing } from "@/lib/permissions";
import { AuthForm } from "./auth-form";
import { DashboardLoader } from "./dashboard-loader";

async function Content({ mode }: { mode: "login" | "signup" }) {
  const access = await getAccess();
  if (mode === "signup" && access) redirect(landing(access));
  return <AuthForm key={mode} mode={mode} />;
}

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  return <Suspense fallback={<DashboardLoader />}><Content mode={mode} /></Suspense>;
}
