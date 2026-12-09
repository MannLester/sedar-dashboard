import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "./auth-form";

async function Content({ mode }: { mode: "login" | "signup" }) {
  if (await getSession()) redirect("/boats");
  return <AuthForm key={mode} mode={mode} />;
}

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  return <Suspense fallback={<main className="auth-loading">Loading…</main>}><Content mode={mode} /></Suspense>;
}
