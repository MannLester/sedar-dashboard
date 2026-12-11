"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { watchAccess } from "@/lib/access-refresh";
import { landing } from "@/lib/permissions";
export function PendingAccessRefresh() {
  const router = useRouter();
  useEffect(() => {
    return watchAccess(
      (access) => {
        if (!access) router.replace("/login");
        else if (landing(access) !== "/access-pending")
          router.replace(landing(access));
      },
      () => {
        /* Keep the retry link available. */
      },
    );
  }, [router]);
  return null;
}
