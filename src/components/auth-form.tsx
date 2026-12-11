"use client";

import { useActionState } from "react";
import Link from "next/link";
import Image from "next/image";
import { signIn, signUp, type AuthState } from "@/app/auth-actions";
import styles from "./auth-form.module.css";
import { DashboardLoader } from "./dashboard-loader";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [state, action, pending] = useActionState<AuthState, FormData>(signup ? signUp : signIn, {});
  return (
    <main className={styles.page}>
      <DashboardLoader key={mode} opening />
      {pending && <DashboardLoader />}
      <section className={styles.card} aria-labelledby="auth-title">
        <div className={styles.brand}>
          <Image src="/images/sedar-logo.png" width={52} height={52} alt="" />
          <div><strong>SEDAR</strong><span>Fleet Operations</span></div>
        </div>
        <h1 id="auth-title">{signup ? "Create your account" : "Welcome back"}</h1>
        <p>{signup ? "Get started with your fleet workspace." : "Sign in to your fleet workspace."}</p>
        <form action={action}>
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
            defaultValue={state.email} placeholder="you@example.com" disabled={pending} />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required minLength={8} maxLength={128}
            autoComplete={signup ? "new-password" : "current-password"} disabled={pending}
            aria-describedby={signup ? "password-hint" : undefined} />
          {signup && <small id="password-hint">Use at least 8 characters.</small>}
          {state.error && <p className={styles.error} role="alert">{state.error}</p>}
          <button type="submit" disabled={pending}>
            {pending ? (signup ? "Creating account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className={styles.switch}>
          {signup ? "Already have an account? " : "New to Sedar? "}
          <Link href={signup ? "/login" : "/signup"}>{signup ? "Sign in" : "Create an account"}</Link>
        </p>
      </section>
      <p className={styles.footer}>Sedar Tug Services · Batangas</p>
    </main>
  );
}
