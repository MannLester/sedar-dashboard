"use client";

import { useActionState } from "react";
import Image from "next/image";
import { signIn, type AuthState } from "@/app/auth-actions";
import styles from "./auth-form.module.css";
import { DashboardLoader } from "./dashboard-loader";

export function AuthForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  return (
    <main className={styles.page}>
      <DashboardLoader opening />
      {pending && <DashboardLoader />}
      <section className={styles.card} aria-labelledby="auth-title">
        <div className={styles.brand}>
          <Image src="/images/sedar-logo.png" width={52} height={52} alt="" />
          <div><strong>SEDAR</strong><span>Fleet Operations</span></div>
        </div>
        <h1 id="auth-title">Welcome back</h1>
        <p>Sign in to your fleet workspace.</p>
        <form action={action}>
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
            defaultValue={state.email} placeholder="you@example.com" disabled={pending} />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required maxLength={128}
            autoComplete="current-password" disabled={pending} />
          {state.error && <p className={styles.error} role="alert">{state.error}</p>}
          <button type="submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className={styles.switch}>No account yet, or forgot your password? Ask the administrator.</p>
      </section>
      <p className={styles.footer}>Sedar Tug Services · Batangas</p>
    </main>
  );
}
