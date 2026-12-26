"use client";

import { useSyncExternalStore } from "react";

const key = "sedar-sidebar-collapsed";
const listeners = new Set<() => void>();
let collapsed = false;
let initialized = false;

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!initialized) {
    initialized = true;
    try {
      collapsed = localStorage.getItem(key) === "true";
    } catch {
      // Keep the in-memory preference when storage is unavailable.
    }
    queueMicrotask(notify);
  }
  return () => listeners.delete(listener);
}

function snapshot() {
  return collapsed;
}

export function useSidebarCollapsed() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

export function setSidebarCollapsed(value: boolean) {
  collapsed = value;
  notify();
  // Keep the pre-paint skeleton class in step with the live preference so a
  // later navigation never renders a skeleton in the wrong width.
  document.documentElement.classList.toggle("sidebar-skeleton-collapsed", value);
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Navigation still retains the preference in memory.
  }
}
