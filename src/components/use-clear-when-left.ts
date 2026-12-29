"use client";
import { useCallback, useEffect, useRef } from "react";

/** Call the returned function once a form is sent; `clear` then runs as the page is left, not while it is still on screen. */
export function useClearWhenLeft(clear?: () => void) {
  const sent = useRef(false);
  useEffect(() => () => {
    if (!sent.current) return;
    sent.current = false;
    clear?.();
  }, [clear]);
  return useCallback(() => { sent.current = true; }, []);
}
