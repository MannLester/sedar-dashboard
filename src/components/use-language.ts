"use client";
import { useSyncExternalStore } from "react";

const subscribe = (change: () => void) => {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => observer.disconnect();
};
/** The language chosen in the page shell, for screens that do not receive it as a prop. */
export function useWords() {
  const filipino = useSyncExternalStore(subscribe, () => document.documentElement.lang === "fil", () => false);
  return (words: readonly [string, string]) => words[filipino ? 1 : 0];
}
