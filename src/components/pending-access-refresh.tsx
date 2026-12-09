"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { currentAccess } from "@/app/access-actions";
import { landing } from "@/lib/permissions";
export function PendingAccessRefresh() {
  const router = useRouter();
  useEffect(() => {
    async function check() {
      try { const access = await currentAccess(); if (!access) router.replace("/login"); else if (landing(access) !== "/access-pending") router.replace(landing(access)); } catch { /* Keep the retry link available. */ }
    }
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => { clearInterval(timer); window.removeEventListener("focus", check); };
  }, [router]);
  return null;
}
