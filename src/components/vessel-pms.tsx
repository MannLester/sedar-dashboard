"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadFleet, saveFleet, type FleetRow } from "@/app/fleet-actions";
import { useAccess } from "./access-provider";
import { mayAccess, mayEdit } from "@/lib/permissions";
import { ShellIcon } from "./shell-icon";
import type { RecordItem } from "@/lib/mock";
import styles from "./vessel-pms.module.css";

type Equipment = "Main Engine (Port)" | "Main Engine (Starboard)" | "Aux Generator #1" | "Aux Generator #2" | "Aux Generator #3";
const equipment: Equipment[] = ["Main Engine (Port)", "Main Engine (Starboard)", "Aux Generator #1", "Aux Generator #2", "Aux Generator #3"];
const initialHours: Record<Equipment, number> = {
  "Main Engine (Port)": 14460, "Main Engine (Starboard)": 14210, "Aux Generator #1": 6290, "Aux Generator #2": 5120, "Aux Generator #3": 0,
};
const systems = ["All Systems", "Main Engines", "Twin Z-Drive", "Towing Winch & Hydraulics", "Safety & Pumps", "Electrical"];
const mock = (boat: number): RecordItem[] => [
  { id: `pms-${boat}-port-oil`, boat, section: "parts", name: "Port Main Engine Lube Oil & Filter Change", detail: "Main Engine (Port)", hours: 14460, next: 14500, history: [], pms: { kind: "planned", system: "Main Engines", equipment: "Main Engine (Port)", intervalHours: 500, assignedTo: "Chief Engineer" } },
  { id: `pms-${boat}-seal`, boat, section: "parts", name: "Twin Z-Drive Thruster Seal & Oil Check", detail: "Main Engine (Starboard)", hours: 14210, next: 14300, history: [], pms: { kind: "planned", system: "Twin Z-Drive", equipment: "Main Engine (Starboard)", intervalHours: 250, assignedTo: "Chief Engineer" } },
  { id: `pms-${boat}-winch`, boat, section: "parts", name: "Aft Towing Winch Brake Band Inspection", detail: "Monthly", history: [], pms: { kind: "planned", system: "Towing Winch & Hydraulics", intervalDays: 30, dueDate: "2026-12-20", assignedTo: "Deck Officer" } },
  { id: `pms-${boat}-pump`, boat, section: "parts", name: "Emergency Fire & Bilge Pump Operational Test", detail: "Monthly", history: [], pms: { kind: "planned", system: "Safety & Pumps", intervalDays: 30, dueDate: "2026-12-05", assignedTo: "Chief Engineer" } },
  { id: `pms-${boat}-generator`, boat, section: "parts", name: "Stbd Generator Valve Clearance Check", detail: "Aux Generator #2", hours: 5120, next: 5500, history: [], pms: { kind: "planned", system: "Electrical", equipment: "Aux Generator #2", intervalHours: 500, assignedTo: "Second Engineer" } },
];
const dateInput = () => new Date().toLocaleDateString("en-CA");
const addDays = (date: string, days: number) => {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};
const daysUntil = (date: string) => Math.ceil((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${dateInput()}T12:00:00Z`).getTime()) / 86400000);
const number = (n: number) => n.toLocaleString("en-US");

export function VesselPms({ boat }: { boat: number }) {
  const access = useAccess();
  const editable = mayEdit(access, "vessel-maintenance") && access.id !== "local-demo";
  const [saved, setSaved] = useState<FleetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"planned" | "corrective" | "history">("planned");
  const [query, setQuery] = useState("");
  const [system, setSystem] = useState("All Systems");
  const [filter, setFilter] = useState("All");
  const [dialog, setDialog] = useState<"hours" | "complete" | "new" | null>(null);
  const [selected, setSelected] = useState<RecordItem | null>(null);
  useEffect(() => {
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => Array.from(document.querySelector('[aria-labelledby="pms-dialog-title"]')?.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, textarea") ?? []);
    controls()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) { event.preventDefault(); setDialog(null); }
      if (event.key !== "Tab") return;
      const fields = controls(), first = fields[0], last = fields[fields.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [dialog, busy]);
  useEffect(() => {
    let active = true;
    loadFleet().then((rows) => { if (active) setSaved(rows); }).catch(() => { if (active) setError("Unable to load saved PMS records."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [boat]);
  const stored = saved.filter((row) => row.data.boat === boat && row.data.pms);
  const meter = (name: Equipment) => stored.find((row) => row.data.pms?.kind === "meter" && row.data.name === name)?.data;
  const hours = Object.fromEntries(equipment.map((name) => [name, meter(name)?.hours ?? initialHours[name]])) as Record<Equipment, number>;
  const updatedAt = stored.filter((row) => row.data.pms?.kind === "meter").map((row) => row.data.pms?.updatedAt).filter(Boolean).sort().at(-1);
  const tasks = [...mock(boat).map((item) => stored.find((row) => row.id === item.id)?.data ?? item), ...stored.filter((row) => row.data.pms?.kind !== "meter" && !row.id.startsWith(`pms-${boat}-`)).map((row) => row.data)];
  const remaining = (task: RecordItem) => task.pms?.equipment
    ? (task.next ?? 0) - (hours[task.pms.equipment as Equipment] ?? task.hours ?? 0)
    : task.pms?.dueDate ? daysUntil(task.pms.dueDate) : Infinity;
  const state = (task: RecordItem) => {
    const left = remaining(task);
    return left < 0 ? "Overdue" : left <= (task.pms?.equipment ? 150 : 14) ? "Due Soon" : "Scheduled";
  };
  const history = tasks.flatMap((task) => (task.pms?.completed ?? []).map((entry) => ({ ...entry, system: task.pms?.system ?? "Main Engines" }))).sort((a, b) => b.date.localeCompare(a.date));
  const overdue = tasks.filter((task) => state(task) === "Overdue").length;
  const dueSoon = tasks.filter((task) => state(task) === "Due Soon").length;
  const completed30 = history.filter((entry) => daysUntil(entry.date) >= -30 && daysUntil(entry.date) <= 0).length;
  const visible = mode === "history" ? history.filter((entry) =>
    `${entry.task} ${entry.system} ${entry.by}`.toLowerCase().includes(query.toLowerCase()) && (system === "All Systems" || entry.system === system),
  ) : tasks.filter((task) =>
    task.pms?.kind === mode && (system === "All Systems" || task.pms.system === system) &&
    (filter === "All" || state(task) === filter) &&
    `${task.name} ${task.pms.system} ${task.pms.assignedTo}`.toLowerCase().includes(query.toLowerCase()),
  );
  const save = async (changes: RecordItem[]) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const revisions = changes.map((data) => ({ id: data.id, data, revision: saved.find((row) => row.id === data.id)?.revision ?? 0 }));
      const fresh = await saveFleet(revisions);
      setSaved(fresh);
      setNotice("PMS records saved.");
      setDialog(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Save failed. Reload and try again.");
    } finally { setBusy(false); }
  };
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editable || busy || !dialog) return;
    const data = new FormData(event.currentTarget);
    if (dialog === "hours") {
      if (equipment.some((name) => !Number.isFinite(Number(data.get(name))) || Number(data.get(name)) < hours[name])) {
        setError("Running hours cannot decrease.");
        return;
      }
      const changes = equipment.flatMap((name) => {
        const value = Number(data.get(name));
        if (value === hours[name]) return [];
        const previous = meter(name);
        return [{ id: previous?.id ?? crypto.randomUUID(), boat, section: "parts", name, detail: "Running hour meter", hours: value, history: [`${dateInput()} · ${number(value)} h logged`, ...(previous?.history ?? [])], pms: { kind: "meter" as const, updatedAt: new Date().toISOString() } }];
      });
      if (changes.length) void save(changes);
      else setDialog(null);
    } else if (dialog === "complete" && selected) {
      const by = String(data.get("by") ?? "").trim(), date = String(data.get("date") ?? "");
      const at = selected.pms?.equipment ? Number(data.get("at")) : undefined;
      if (!by || !date || date > dateInput() || (at !== undefined && (!Number.isFinite(at) || at > hours[selected.pms!.equipment as Equipment]))) { setError("Enter a valid sign-off date and running hours not above the current meter."); return; }
      const entry = { by, date, hours: at, notes: String(data.get("notes") ?? "").trim(), task: selected.name };
      if (!entry.notes) { setError("Maintenance notes are required."); return; }
      const interval = selected.pms?.intervalHours;
      const next = interval && at !== undefined ? Math.max(selected.next ?? 0, at) + interval : undefined;
      const dueDate = selected.pms?.intervalDays ? addDays(date, selected.pms.intervalDays) : selected.pms?.dueDate;
      void save([{ ...selected, next, history: [`${date} · ${by} · ${entry.notes}`, ...selected.history], pms: { ...selected.pms!, dueDate, completed: [...(selected.pms?.completed ?? []), entry] } }]);
    } else if (dialog === "new") {
      const name = String(data.get("name") ?? "").trim();
      const intervalHours = Number(data.get("intervalHours"));
      const dueDate = String(data.get("dueDate") ?? "");
      const machine = String(data.get("equipment") ?? "");
      if (!name || (!dueDate && !machine) || (machine && (!Number.isFinite(intervalHours) || intervalHours <= 0))) { setError("Enter a task and a valid interval or due date."); return; }
      const hourTarget = machine ? hours[machine as Equipment] + intervalHours : undefined;
      const row: RecordItem = { id: crypto.randomUUID(), boat, section: "parts", name, detail: machine || "Calendar", hours: machine ? hours[machine as Equipment] : undefined, next: hourTarget, history: [], pms: { kind: mode === "corrective" ? "corrective" : "planned", system: String(data.get("system")), equipment: machine || undefined, intervalHours: machine ? intervalHours : undefined, intervalDays: !machine ? 30 : undefined, dueDate: dueDate || undefined, assignedTo: String(data.get("assignee") || "Chief Engineer") } };
      void save([row]);
    }
  };
  return <section className={styles.pms} aria-label="Planned maintenance system">
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>FLEET OPERATIONS · PLANNED MAINTENANCE</p><h2>Maintenance (PMS)</h2><p>Work orders, equipment meters, and sign-off history for M/TUG Sedar {boat}</p></div>
      {editable && <div className={styles.headingActions}>
        {mayAccess(access, "/chief-engineer/monitoring") && <Link className={styles.secondary} href={`/chief-engineer/monitoring?vessel=sedar-${boat}`}>Daily Engine Log</Link>}
        <button className={styles.primary} disabled={loading || busy} onClick={() => { setError(""); setDialog("new"); }}>+ New Work Order</button>
      </div>}
    </div>
    {loading && <p role="status">Loading saved PMS records…</p>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!editable && <p className={styles.notice}>View-only access. PMS changes require maintenance edit permission and a writable fleet connection.</p>}
    <section className={styles.meters} aria-label="Equipment Running Hours">
      <div className={styles.metersTitle}><h3>Equipment Running Hours</h3><small>{updatedAt ? `Last logged: ${new Date(updatedAt).toLocaleString()}` : "Sample readings · not yet logged"}</small></div>
      <div className={styles.meterGrid}>{equipment.map((name) => <div key={name}><span>{name}</span><strong>{name === "Aux Generator #3" && !meter(name) ? "Not logged" : <>{number(hours[name])} <small>hrs</small></>}</strong></div>)}</div>
    </section>
    <div className={styles.kpis}>{[["Total PMS Tasks", tasks.length, "maintenance", "lead"], ["Overdue Tasks", overdue, "attention", overdue ? "critical" : "neutral"], ["Due Soon (≤150 hrs / 14d)", dueSoon, "clock", dueSoon ? "warning" : "neutral"], ["Completed (30 Days)", completed30, "check", "clear"]].map(([label, value, icon, tone]) => <div className={styles.kpi} data-tone={tone} key={label}><span>{label}</span><strong>{value}</strong><span className={styles.kpiIcon} aria-hidden="true"><ShellIcon name={String(icon)} /></span></div>)}</div>
    <div className={styles.toolbar}>
      <div className={styles.modes} role="group" aria-label="PMS views">{[["planned", "Planned Schedule"], ["corrective", "Defect & Corrective Work Orders"], ["history", "Completed History"]].map(([id, label]) => <button key={id} aria-pressed={mode === id} onClick={() => { setMode(id as typeof mode); setFilter("All"); }}>{label}</button>)}</div>
      <div className={styles.filters}><label><span className="sr-only">Search PMS tasks</span><input placeholder="Search tasks or equipment…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label><span className="sr-only">System filter</span><select value={system} onChange={(event) => setSystem(event.target.value)}>{systems.map((name) => <option key={name}>{name}</option>)}</select></label><label><span className="sr-only">Status filter</span><select value={filter} onChange={(event) => setFilter(event.target.value)} disabled={mode === "history"}>{["All", "Overdue", "Due Soon", "Scheduled"].map((name) => <option key={name}>{name}</option>)}</select></label></div>
    </div>
    <div className={styles.tableWrap}><table><thead>{mode === "history" ? <tr><th>Task / Equipment</th><th>System</th><th>Completed</th><th>Completed By</th><th>Running Hours</th><th>Maintenance Notes</th></tr> : <tr><th>Task / Equipment</th><th>System</th><th>Interval</th><th>Due Target & Remaining</th><th>Assigned To</th><th>Status</th><th>Actions</th></tr>}</thead><tbody>{mode === "history" ? (visible as typeof history).map((entry, index) => <tr key={`${entry.task}-${entry.date}-${index}`}><td><strong>{entry.task}</strong></td><td>{entry.system}</td><td>{entry.date}</td><td>{entry.by}</td><td>{entry.hours === undefined ? "—" : `${number(entry.hours)} hrs`}</td><td>{entry.notes}</td></tr>) : (visible as RecordItem[]).map((task) => { const left = remaining(task); const hourBased = Boolean(task.pms?.equipment); return <tr key={task.id}><td><strong>{task.name}</strong><small>{task.detail}</small></td><td>{task.pms?.system}</td><td>{hourBased ? `Every ${number(task.pms?.intervalHours ?? 0)} hrs` : task.pms?.intervalDays ? `Every ${task.pms.intervalDays} days` : "One-off"}</td><td>{hourBased ? `${number(task.next ?? 0)} hrs` : task.pms?.dueDate ?? "—"}<small>{left < 0 ? `Overdue by ${number(-left)} ${hourBased ? "hrs" : "days"}` : `${number(left)} ${hourBased ? "hrs" : "days"} left`}</small></td><td>{task.pms?.assignedTo}</td><td><span className={styles.status} data-status={state(task)}>{state(task)}</span></td><td><button className={styles.secondary} disabled={!editable || loading || busy} onClick={() => { setError(""); setSelected(task); setDialog("complete"); }}>Complete PM</button></td></tr>; })}</tbody></table>{!visible.length && <p className={styles.empty}>No matching {mode === "history" ? "signed-off work" : "work orders"}.</p>}</div>
    {dialog && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDialog(null); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="pms-dialog-title"><div className={styles.modalHeading}><h2 id="pms-dialog-title">{dialog === "hours" ? "Log Engine Hours" : dialog === "complete" ? "Complete & Sign Off PM" : "New Work Order"}</h2><button type="button" className={styles.secondary} disabled={busy} onClick={() => setDialog(null)} aria-label="Close">×</button></div>{error && <p role="alert" className={styles.error}>{error}</p>}<form onSubmit={submit}>{dialog === "hours" ? equipment.map((name) => <label key={name}>{name}<input type="number" name={name} min={hours[name]} defaultValue={hours[name]} required /></label>) : dialog === "complete" && selected ? <><p className={styles.taskName}>{selected.name}</p><label>Completed By<input name="by" placeholder="Chief Engineer" required /></label><label>Completion Date<input type="date" name="date" max={dateInput()} defaultValue={dateInput()} required /></label>{selected.pms?.equipment && <label>At Running Hours · {selected.pms.equipment}<input type="number" name="at" min="0" max={hours[selected.pms.equipment as Equipment]} defaultValue={hours[selected.pms.equipment as Equipment]} required /></label>}<label>Maintenance Notes<textarea name="notes" rows={4} required /></label></> : <><label>Task / Equipment<input name="name" required /></label><label>System<select name="system">{systems.slice(1).map((name) => <option key={name}>{name}</option>)}</select></label><label>Equipment (optional for calendar task)<select name="equipment"><option value="">Calendar-based</option>{equipment.map((name) => <option key={name}>{name}</option>)}</select></label><label>Interval Hours (if equipment selected)<input type="number" name="intervalHours" min="1" placeholder="500" /></label><label>Due Date (if calendar-based)<input type="date" name="dueDate" /></label><label>Assigned To<input name="assignee" defaultValue="Chief Engineer" required /></label></>}<div className={styles.modalActions}><button type="button" className={styles.secondary} disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className={styles.primary} type="submit" disabled={busy}>{busy ? "Saving…" : dialog === "complete" ? "Complete & Sign Off" : "Save"}</button></div></form></div></div>}
  </section>;
}
