"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { sedar1Seed, type DemoRequisition, type DemoRole, type Sedar1Data } from "@/data/sedar1Seed";
import { mayEdit, type Access, type TabKey } from "@/lib/permissions";

const DATA_KEY = "sedar1-demo-data-v1";
const cloneSeed = (): Sedar1Data => structuredClone(sedar1Seed);

type Store = {
  data: Sedar1Data;
  role: DemoRole;
  canLog: boolean;
  canEdit: (module: TabKey) => boolean;
  reset: () => void;
  logHours: (engineId: string, hours: number) => void;
  completePm: (taskId: string, remarks: string) => void;
  adjustStock: (stockId: string, quantity: number) => void;
  submit: (request: Omit<DemoRequisition, "id" | "requester" | "date" | "status">) => void;
};
const Context = createContext<Store | null>(null);
export function useSedar1() {
  const store = useContext(Context);
  if (!store) throw new Error("Sedar1Provider is required");
  return store;
}

export function Sedar1Provider({ children, access }: { children: ReactNode; access: Access }) {
  const role: DemoRole = mayEdit(access, "vessel-maintenance") ? "VESSEL_CREW" : "SHORE_ADMIN";
  const canEdit = (module: TabKey) => mayEdit(access, module);
  const [data, setData] = useState<Sedar1Data>(cloneSeed);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DATA_KEY);
      if (saved) {
        const parsed: Sedar1Data = JSON.parse(saved);
        if (parsed.vessel?.id === "sedar-1" && Array.isArray(parsed.tasks) && Array.isArray(parsed.completions) && Array.isArray(parsed.requisitions) && Array.isArray(parsed.inventory)) queueMicrotask(() => setData(parsed));
      }
    } catch { /* Corrupt or unavailable browser storage falls back to the seed. */ }
    queueMicrotask(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); } catch { /* Browser storage may be unavailable. */ }
  }, [data, ready]);
  const requireEdit = (module: TabKey) => {
    if (!canEdit(module)) throw new Error("Your account cannot edit this vessel module.");
  };
  const reset = () => { requireEdit("vessel-maintenance"); setData(cloneSeed()); };
  const logHours = (engineId: string, hours: number) => {
    requireEdit("vessel-maintenance");
    const engine = data.engines.find((row) => row.id === engineId);
    if (!engine || !Number.isFinite(hours) || hours < engine.hours) throw new Error("Enter a reading at or above the current engine hours.");
    setData((old) => ({ ...old, engines: old.engines.map((row) => row.id === engineId ? { ...row, hours } : row) }));
  };
  const completePm = (taskId: string, remarks: string) => {
    requireEdit("vessel-maintenance");
    const task = data.tasks.find((row) => row.id === taskId);
    if (!task || !remarks.trim()) throw new Error("Select a task and enter completion remarks.");
    const date = new Date().toISOString().slice(0, 10);
    const hours = data.engines.find((row) => row.id === task.engineId)?.hours;
    setData((old) => ({
      ...old,
      tasks: old.tasks.map((row) => row.id === taskId ? {
        ...row, lastCompleted: date,
        ...(row.intervalHours && hours !== undefined ? { dueHours: hours + row.intervalHours } : {}),
        ...(row.dueDate ? { dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) } : {}),
      } : row),
      completions: [{ id: crypto.randomUUID(), taskId, date, logger: "C/E Roberto Santos", hours, remarks: remarks.trim() }, ...old.completions],
    }));
  };
  const adjustStock = (stockId: string, quantity: number) => {
    requireEdit("vessel-inventory");
    if (!data.inventory.some((row) => row.id === stockId) || !Number.isInteger(quantity) || quantity < 0) throw new Error("Enter a valid stock count.");
    setData((old) => ({ ...old, inventory: old.inventory.map((row) => row.id === stockId ? { ...row, quantity } : row) }));
  };
  const submit = (request: Omit<DemoRequisition, "id" | "requester" | "date" | "status">) => {
    requireEdit("vessel-requisitions");
    if (!request.title.trim() || !request.lines.length || request.lines.some((line) => !line.name.trim() || !Number.isFinite(line.quantity) || line.quantity <= 0)) throw new Error("Enter a title and at least one valid line.");
    setData((old) => ({
      ...old, requisitions: [{
        ...request, id: `${request.kind}-${new Date().getFullYear()}-${String(1 + Math.max(0, ...old.requisitions.filter((row) => row.kind === request.kind).map((row) => Number(row.id.split("-").at(-1)) || 0))).padStart(3, "0")}`,
        requester: "C/E Roberto Santos", date: new Date().toISOString().slice(0, 10), status: "Pending Approval",
      }, ...old.requisitions],
    }));
  };
  return <Context.Provider value={{ data, role, canLog: canEdit("vessel-maintenance"), canEdit, reset, logHours, completePm, adjustStock, submit }}>{children}</Context.Provider>;
}
