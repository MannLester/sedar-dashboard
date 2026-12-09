"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { currentAccess } from "@/app/access-actions";
import { landing, mayAccess, type Access } from "@/lib/permissions";

const Context = createContext<Access | null>(null);
export function useAccess() {
  const value = useContext(Context);
  if (!value) throw new Error("Access provider is required");
  return value;
}
export function AccessProvider({ initial, children }: { initial: Access; children: ReactNode }) {
  const [access, setAccess] = useState(initial);
  const [unavailable, setUnavailable] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { queueMicrotask(() => { setAccess(initial); setUnavailable(false); }); }, [initial]);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const next = await currentAccess();
        if (!active) return;
        if (!next || next.id !== initial.id) { router.replace("/login"); router.refresh(); return; }
        setAccess(next); setUnavailable(false);
        if (!mayAccess(next, path)) router.replace(landing(next));
      } catch { if (active) setUnavailable(true); }
    }
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [path, router, initial.id]);
  if (unavailable) return <main className="auth-loading"><div role="alert">Unable to refresh permissions. Please reload to try again.</div></main>;
  if (!mayAccess(access, path)) return <main className="auth-loading">Updating access…</main>;
  return <Context value={access}>{children}</Context>;
}
