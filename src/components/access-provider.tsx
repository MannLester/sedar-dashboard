"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { watchAccess } from "@/lib/access-refresh";
import { legacyMaintenanceLanding, landing, mayAccess, type Access } from "@/lib/permissions";
import { DashboardLoader } from "./dashboard-loader";

const Context = createContext<Access | null>(null);
export function useAccess() {
  const value = useContext(Context);
  if (!value) throw new Error("Access provider is required");
  return value;
}
export function AccessProvider({
  initial,
  children,
}: {
  initial: Access;
  children: ReactNode;
}) {
  const [access, setAccess] = useState(initial);
  const [unavailable, setUnavailable] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    queueMicrotask(() => {
      setAccess(initial);
      setUnavailable(false);
    });
  }, [initial]);
  useEffect(() => {
    return watchAccess(
      (next) => {
        if (!next || next.id !== initial.id) {
          router.replace("/login");
          router.refresh();
          return;
        }
        setAccess((previous) =>
          JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
        );
        setUnavailable(false);
        if (!mayAccess(next, path)) router.replace(legacyMaintenanceLanding(next, path) ?? landing(next));
      },
      () => setUnavailable(true),
    );
  }, [path, router, initial.id]);
  if (unavailable)
    return (
      <main className="auth-loading">
        <div role="alert">
          Unable to refresh permissions. Please reload to try again.
        </div>
      </main>
    );
  if (!mayAccess(access, path))
    return <DashboardLoader />;
  return <Context value={access}>{children}</Context>;
}
