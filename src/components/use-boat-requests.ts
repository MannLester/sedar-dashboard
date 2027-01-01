"use client";
import { useEffect, useState } from "react";
import { loadRequisitions, type Requisition } from "@/app/requisition-actions";
import { requestsChangeEvent } from "@/lib/inventory-alerts";

/** One boat's requests, kept fresh for the bell and the Today page. If the connection drops, the last list stays. */
export function useBoatRequests(boat: number, enabled: boolean): Requisition[] {
  const [requests, setRequests] = useState<Requisition[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      loadRequisitions(boat).then((rows) => { if (active) setRequests(rows); }).catch(() => { /* Checked again shortly. */ });
    };
    check();
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    window.addEventListener(requestsChangeEvent, check);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", check); window.removeEventListener(requestsChangeEvent, check); };
  }, [boat, enabled]);
  return requests;
}
