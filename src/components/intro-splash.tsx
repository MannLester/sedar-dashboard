"use client";

import { useEffect, useLayoutEffect } from "react";

// Picking the DOM-safe variant keeps server rendering warning-free while the
// browser still re-applies the splash attribute before paint.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The root layout's inline script marks `html[data-intro]` while the HTML
 * parses and schedules the splash's exit timers. React Strict Mode's
 * development remount resets `<html>` to its JSX attributes during hydration,
 * so re-apply the mark while the intro is still pending; production never
 * clears it and this is a no-op there.
 */
export function IntroSplash() {
  useIsoLayoutEffect(() => {
    try {
      if (window.sessionStorage.getItem("sedar-intro") === "pending") {
        document.documentElement.setAttribute("data-intro", "1");
      }
    } catch {
      // Storage unavailable: the head script skipped the splash entirely.
    }
  }, []);
  return null;
}
