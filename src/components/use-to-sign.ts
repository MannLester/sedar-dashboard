"use client";
import { useCallback, useEffect, useState } from "react";
import { loadToSign, type ToSign } from "@/app/requisition-actions";
import { requestsChangeEvent } from "@/lib/inventory-alerts";

/** Documents waiting for this account's signature, for the menu, the bell and the To sign page. */
export function useToSign(enabled: boolean) {
  const [state, setState] = useState<ToSign & { loaded: boolean; failed: boolean }>({ signer: false, roles: [], rows: [], loaded: false, failed: false });
  const refresh = useCallback(async () => {
    try { setState({ ...await loadToSign(), loaded: true, failed: false }); }
    catch { setState((old) => ({ ...old, loaded: true, failed: true })); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const check = () => { if (document.visibilityState === "visible") void refresh(); };
    queueMicrotask(check);
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    window.addEventListener(requestsChangeEvent, check);
    return () => { clearInterval(timer); window.removeEventListener("focus", check); window.removeEventListener(requestsChangeEvent, check); };
  }, [enabled, refresh]);
  return { ...state, refresh };
}
export type ToSignState = ReturnType<typeof useToSign>;
