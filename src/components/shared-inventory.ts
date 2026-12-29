"use client";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { changeStock, changeSuppliers, loadStock, loadSuppliers, type Changed, type Loaded } from "@/app/inventory-actions";
import { useAccess } from "./access-provider";

type Snapshot<T> = { account: string; revision: number; data: T | null; status: "loading" | "ready" | "none" | "failed" };
const refreshEvery = 10000;

/** One live copy per browser tab, shared by every screen that shows it. The database holds the real one. */
function sharedStore<T, O>(load: (known?: number) => Promise<Loaded<T> | null>, change: (operation: O) => Promise<Changed<T>>) {
  const blank = (account: string): Snapshot<T> => ({ account, revision: 0, data: null, status: "loading" });
  let snapshot = blank("");
  let timer: ReturnType<typeof setInterval> | undefined;
  let checking = false;
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot<T>) => { snapshot = next; listeners.forEach((listener) => listener()); };
  async function check() {
    if (checking || document.hidden) return;
    checking = true;
    const account = snapshot.account;
    try {
      const loaded = await load(snapshot.data ? snapshot.revision : undefined);
      if (snapshot.account !== account) return;
      if (!loaded) publish({ ...blank(account), status: "none" });
      // A save that finished while this was loading is newer; keep it.
      else if (loaded.data && loaded.revision >= snapshot.revision) publish({ account, revision: loaded.revision, data: loaded.data, status: "ready" });
      else if (snapshot.status === "failed" && snapshot.data) publish({ ...snapshot, status: "ready" });
    } catch { if (snapshot.account === account) publish({ ...snapshot, status: "failed" }); }
    finally { checking = false; }
  }
  const onFocus = () => void check();
  return {
    check, get: () => snapshot, empty: blank(""),
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) { timer = setInterval(() => void check(), refreshEvery); window.addEventListener("focus", onFocus); }
      return () => { listeners.delete(listener); if (!listeners.size) { clearInterval(timer); window.removeEventListener("focus", onFocus); } };
    },
    /** Starts fresh when another account signs in on this tab. */
    attach(account: string) { if (snapshot.account !== account) publish(blank(account)); void check(); },
    /** Saves on the server first. Throws the reason when the change was not accepted. */
    async run(operation: O) {
      const account = snapshot.account;
      let result: Changed<T>;
      try { result = await change(operation); } catch { throw Error("Unable to save. Check your connection and try again."); }
      if (!result.ok) { void check(); throw Error(result.error); }
      if (snapshot.account === account && result.revision >= snapshot.revision) publish({ account, revision: result.revision, data: result.data, status: "ready" });
    },
  };
}
const stock = sharedStore(loadStock, changeStock);
const suppliers = sharedStore(loadSuppliers, changeSuppliers);

function useShared<T, O>(store: ReturnType<typeof sharedStore<T, O>>, enabled: boolean) {
  const { id } = useAccess();
  const subscribe = useCallback((listener: () => void) => enabled ? store.subscribe(listener) : () => {}, [store, enabled]);
  const snapshot = useSyncExternalStore(subscribe, store.get, () => store.empty);
  useEffect(() => { if (enabled) store.attach(id); }, [store, id, enabled]);
  const mine = snapshot.account === id;
  return { data: mine ? snapshot.data : null, failed: mine && snapshot.status === "failed", none: mine && snapshot.status === "none", run: store.run, retry: store.check };
}
export const useStock = (enabled = true) => useShared(stock, enabled);
export const useSuppliers = (enabled = true) => useShared(suppliers, enabled);
