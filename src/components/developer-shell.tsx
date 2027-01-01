import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/auth-actions";
import styles from "./developer-dashboard.module.css";

/** The frame around the administrator's pages. */
export function DeveloperShell({ page, title, lead, children }: { page: "users" | "signing" | "boats"; title: string; lead: string; children: ReactNode }) {
  const link = (id: typeof page, href: string, name: string) => <Link href={href} aria-current={page === id ? "page" : undefined} className={page === id ? styles.active : undefined}>{name}</Link>;
  return <div className={styles.shell}>
    <aside className={styles.sidebar}>
      <Link href="/boats" className={styles.brand}><Image src="/images/sedar-logo.png" width={40} height={40} alt="" /><strong>SEDAR</strong></Link>
      <p>DEVELOPER WORKSPACE</p>
      {link("users", "/dev", "User permissions")}
      {link("boats", "/dev/boats", "Boats")}
      {link("signing", "/dev/signing", "Signing roles")}
      <Link href="/boats">Back to fleet <span aria-hidden="true">↗</span></Link>
      <div className={styles.account}><strong>Developer</strong><small>devgods@admin.com</small><form action={signOut}><button>Sign out</button></form></div>
    </aside>
    <main className={styles.main}>
      <div className={styles.heading}><div><p>WORKSPACE ADMINISTRATION</p><h1>{title}</h1><span>{lead}</span></div><span className={styles.badge}>Developer access</span></div>
      {children}
    </main>
  </div>;
}
