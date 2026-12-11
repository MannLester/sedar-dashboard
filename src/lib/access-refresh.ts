import type { Access } from "./permissions";

// A separate GET keeps permission refreshes independent of queued Server Actions.
export function watchAccess(
  onAccess: (access: Access | null) => void,
  onError: () => void,
) {
  let active = true,
    pending = false;
  const controller = new AbortController();
  async function refresh() {
    if (!active || pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch("/api/access", {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      });
      if (!response.ok) throw new Error("Permission check failed");
      const access: Access | null = await response.json();
      if (active) onAccess(access);
    } catch {
      if (active) onError();
    } finally {
      pending = false;
    }
  }
  void refresh();
  const timer = setInterval(refresh, 1000);
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    active = false;
    controller.abort();
    clearInterval(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
