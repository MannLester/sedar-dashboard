"use client";

import { useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { Sedar1Provider, useSedar1 } from "./sedar1-provider";
import { useAccess } from "./access-provider";
import { signOut } from "@/app/auth-actions";
import { mayAccess } from "@/lib/permissions";
import styles from "./sedar1-workspace.module.css";

type Section = "Overview" | "Maintenance (PMS)" | "Documents" | "Crew" | "Inventory" | "Requisitions";
const sections: Section[] = ["Overview", "Maintenance (PMS)", "Documents", "Crew", "Inventory", "Requisitions"];
const sectionPaths: Record<Section, string> = {
  Overview: "", "Maintenance (PMS)": "/maintenance", Documents: "/documents", Crew: "/crew", Inventory: "/inventory", Requisitions: "/requisitions",
};
const icons = ["◈", "⚙", "▤", "♙", "▣", "≡"];
const today = () => new Date().toISOString().slice(0, 10);

export function Sedar1Workspace() {
  const access = useAccess();
  return <Sedar1Provider access={access}><Workspace /></Sedar1Provider>;
}

function Workspace() {
  const access = useAccess();
  const { data, role, canLog, canEdit, reset, logHours, completePm, adjustStock, submit } = useSedar1();
  const pathname = usePathname();
  const [section, setSection] = useState<Section>(() => sections.find((name) => `/boats/sedar-1${sectionPaths[name]}` === pathname) ?? "Overview");
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [engineId, setEngineId] = useState("port");
  const [reading, setReading] = useState("");
  const [taskId, setTaskId] = useState("pms-01");
  const [remarks, setRemarks] = useState("");
  const [kind, setKind] = useState<"SR" | "SJR">("SR");
  const [title, setTitle] = useState("");
  const [lineName, setLineName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [priority, setPriority] = useState("Routine");
  const [requestRemarks, setRequestRemarks] = useState("");
  const [stockValues, setStockValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const lowStock = data.inventory.filter((row) => row.quantity < row.minimum).length;
  const dueTasks = data.tasks.filter((task) => {
    const hours = data.engines.find((engine) => engine.id === task.engineId)?.hours ?? 0;
    return (task.dueHours !== undefined && hours >= task.dueHours) || (task.dueDate !== undefined && task.dueDate <= today());
  }).length;
  const run = (action: () => void, message: string) => {
    try { action(); setError(""); setNotice(message); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save."); }
  };
  const submitRequest = (event: FormEvent) => {
    event.preventDefault();
    run(() => submit({ kind, title, priority, remarks: requestRemarks, lines: [{ name: lineName, quantity: Number(quantity), unit: kind === "SJR" ? "hrs" : unit }] }), "Cost-free requisition submitted for approval.");
    if (title.trim() && lineName.trim() && Number(quantity) > 0 && canEdit("vessel-requisitions")) { setTitle(""); setLineName(""); setRequestRemarks(""); }
  };
  return <div className={styles.shell}>
    <aside className={styles.sidebar} aria-label="Sedar 1 navigation">
      <div className={styles.brand}><span className={styles.logo}>〰</span><div><strong>SEDAR</strong><small>FLEET OPERATIONS</small></div></div>
      <div className={styles.vesselLabel}>VESSEL · S1<strong>M/TUG Sedar 1</strong><small>{role === "VESSEL_CREW" ? "Onboard crew" : "Shore audit · Read-only"}</small></div>
      <nav aria-label="Vessel sections">{sections.filter((name) => mayAccess(access, `/boats/sedar-1${sectionPaths[name]}`)).map((name) => <button type="button" key={name} aria-current={section === name ? "page" : undefined} onClick={() => { setSection(name); setError(""); }}>
        <span aria-hidden="true">{icons[sections.indexOf(name)]}</span>{name}
        {name === "Maintenance (PMS)" && dueTasks > 0 && <em>{dueTasks}</em>}
        {name === "Inventory" && lowStock > 0 && <em>{lowStock}</em>}
        {name === "Documents" && <em>{data.documents.filter((row) => row.status === "Expiring Soon").length}</em>}
      </button>)}</nav>
      <div className={styles.account}>
        {menu && <div className={styles.popover}>
          <strong>M/TUG Sedar 1 · Vessel Account</strong>
          <small>Active onboard crew logger: C/E Roberto Santos</small>
          <p>{access.email} · {access.assignedVessel ? "Vessel account" : "Shore / Fleet-wide account"}</p>
          <button disabled={!canLog} title={!canLog ? "Switch to Crew to reset demo data" : undefined} onClick={() => { run(reset, "Demo data restored to the Sedar 1 seed."); setMenu(false); }}>Reset Demo Data</button>
          <form action={signOut}><button type="submit">Sign Out</button></form>
        </div>}
        <button className={styles.accountButton} aria-expanded={menu} aria-label="S1 account menu" onClick={() => setMenu((open) => !open)}><span>S1</span><div><strong>{access.assignedVessel ? "Vessel Account" : "Shore / Fleet"}</strong><small>{access.email}</small></div></button>
      </div>
    </aside>
    <main className={styles.main}>
      <p className={styles.eyebrow}>FLEET OPERATIONS · M/TUG SEDAR 1</p>
      <h1>{section}</h1>
      <p className={styles.subtitle}>M/TUG Sedar 1 · {data.vessel.homePort} · {role === "VESSEL_CREW" ? "Onboard vessel account" : "Shore audit view"}</p>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {!mayAccess(access, `/boats/sedar-1${sectionPaths[section]}`) && <p className={styles.notice}>Access to this section is not enabled for your account.</p>}
      {section === "Overview" && mayAccess(access, "/boats/sedar-1") && <>
        <div className={styles.kpis}>
          <article className={styles.lead}><small>VESSEL STATUS</small><strong>In Service</strong><span>Harbor tug · Twin Z-drive</span></article>
          <article><small>PMS DUE</small><strong>{dueTasks}</strong><span>Scheduled maintenance tasks</span></article>
          <article><small>LOW STOCK</small><strong>{lowStock}</strong><span>Inventory below minimum</span></article>
          <article><small>DOCUMENT ALERTS</small><strong>{data.documents.filter((row) => row.status === "Expiring Soon").length}</strong><span>Renewal attention</span></article>
        </div>
        <section className={styles.card}><h2>Vessel particulars</h2><dl className={styles.facts}>{Object.entries({ "Official No.": data.vessel.officialNo, "Call Sign": data.vessel.callSign, "Year Built": data.vessel.yearBuilt, "Home Port": data.vessel.homePort, "Vessel Type": data.vessel.type, "Main Engines": data.vessel.engines, "Bollard Pull": data.vessel.bollardPull, "Crew Onboard": data.crew.filter((row) => row.status === "Onboard").length }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
        <section className={styles.card}><h2>Running hours</h2><div className={styles.records}>{data.engines.map((row) => <div key={row.id}><strong>{row.name}</strong><span>{row.hours.toLocaleString()} hrs</span></div>)}</div></section>
      </>}
      {section === "Maintenance (PMS)" && mayAccess(access, "/boats/sedar-1/maintenance") && <>
        <div className={styles.twoCols}>
          <section className={styles.card}><h2>Log engine hours</h2><p>Only onboard crew can record readings.</p><form onSubmit={(event) => { event.preventDefault(); run(() => logHours(engineId, Number(reading)), "Engine hours logged."); setReading(""); }}>
            <label>Engine<select value={engineId} onChange={(event) => { setEngineId(event.target.value); setReading(""); }}>{data.engines.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.hours.toLocaleString()} hrs</option>)}</select></label>
            <label>New hour reading<input type="number" min={data.engines.find((row) => row.id === engineId)?.hours} step=".1" value={reading} onChange={(event) => setReading(event.target.value)} required disabled={!canLog} /></label>
            <button className={styles.primary} disabled={!canLog}>Log Engine Hours</button></form></section>
          <section className={styles.card}><h2>Complete planned maintenance</h2><form onSubmit={(event) => { event.preventDefault(); run(() => completePm(taskId, remarks), "PM signed off by C/E Roberto Santos."); setRemarks(""); }}>
            <label>Task<select value={taskId} onChange={(event) => setTaskId(event.target.value)}>{data.tasks.map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}</select></label>
            <label>Completion remarks<textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} required disabled={!canLog} /></label>
            <button className={styles.primary} disabled={!canLog}>Complete PM · Sign Off</button></form></section>
        </div>
        {!canLog && <p className={styles.notice}>PMS logging is read-only for this account. Ask an administrator for Maintenance edit permission.</p>}
        <section className={styles.card}><h2>PMS task schedule</h2><div className={styles.records}>{data.tasks.map((task) => <div key={task.id}><strong>{task.name}</strong><span>{task.dueHours !== undefined ? `Due at ${task.dueHours.toLocaleString()} hrs` : `Due ${task.dueDate}`} · Last completed {task.lastCompleted || "Not recorded"}</span></div>)}</div></section>
        <section className={styles.card}><h2>Completion history</h2><div className={styles.records}>{data.completions.map((log) => <div key={log.id}><strong>{data.tasks.find((task) => task.id === log.taskId)?.name}</strong><span>{log.date} · {log.logger}{log.hours !== undefined ? ` · ${log.hours.toLocaleString()} hrs` : ""}<br />{log.remarks}</span></div>)}</div></section>
      </>}
      {section === "Documents" && mayAccess(access, "/boats/sedar-1/documents") && <section className={styles.card}><h2>Vessel documents · {data.documents.length}</h2><div className={styles.records}>{data.documents.map((row) => <div key={row.id}><strong>{row.name}</strong><span>Expires {row.expires} · <span className={row.status === "Expiring Soon" ? styles.attention : styles.clear}>{row.status}</span></span></div>)}</div></section>}
      {section === "Crew" && mayAccess(access, "/boats/sedar-1/crew") && <section className={styles.card}><h2>Crew roster · {data.crew.length}</h2><div className={styles.records}>{data.crew.map((row) => <div key={row.id}><strong>{row.name}</strong><span>{row.rank} · {row.status}</span></div>)}</div></section>}
      {section === "Inventory" && mayAccess(access, "/boats/sedar-1/inventory") && <section className={styles.card}><h2>Onboard inventory · {data.inventory.length}</h2><div className={styles.records}>{data.inventory.map((row) => <div key={row.id}><div><strong>{row.name}</strong><small>{row.sku} · Min {row.minimum.toLocaleString()} {row.unit}</small></div><div className={styles.stockControl}><span className={row.quantity < row.minimum ? styles.attention : styles.clear}>{row.quantity.toLocaleString()} {row.unit}</span><input type="number" aria-label={`Stock count for ${row.name}`} min="0" step="1" value={stockValues[row.id] ?? String(row.quantity)} onChange={(event) => setStockValues((old) => ({ ...old, [row.id]: event.target.value }))} disabled={!canEdit("vessel-inventory")} /><button className={styles.secondary} disabled={!canEdit("vessel-inventory")} onClick={() => run(() => adjustStock(row.id, Number(stockValues[row.id] ?? row.quantity)), "Stock count saved.")}>Adjust Stock</button></div></div>)}</div></section>}
      {section === "Requisitions" && mayAccess(access, "/boats/sedar-1/requisitions") && <>
        <section className={styles.card}><h2>New operational request · no pricing required</h2><form onSubmit={submitRequest} className={styles.requestForm}>
          <label>Request type<select value={kind} onChange={(event) => { setKind(event.target.value as "SR" | "SJR"); setUnit("pcs"); }}><option value="SR">Ship Requisition (SR)</option><option value="SJR">Ship Job Requisition (SJR)</option></select></label>
          <label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}><option>Routine</option><option>Urgent</option><option>Drydock</option></select></label>
          <label>Request title<input value={title} onChange={(event) => setTitle(event.target.value)} required disabled={!canEdit("vessel-requisitions")} /></label>
          <label>{kind === "SR" ? "Item name" : "Work task"}<input value={lineName} onChange={(event) => setLineName(event.target.value)} required disabled={!canEdit("vessel-requisitions")} /></label>
          <label>{kind === "SR" ? "Requested quantity" : "Estimated hours"}<input type="number" min={kind === "SR" ? "1" : "0.5"} step={kind === "SR" ? "1" : "0.5"} value={quantity} onChange={(event) => setQuantity(event.target.value)} required disabled={!canEdit("vessel-requisitions")} /></label>
          {kind === "SR" && <label>Unit<select value={unit} onChange={(event) => setUnit(event.target.value)}><option>pcs</option><option>drums</option><option>L</option><option>m</option></select></label>}
          <label className={styles.full}>Technical justification / remarks<textarea value={requestRemarks} onChange={(event) => setRequestRemarks(event.target.value)} disabled={!canEdit("vessel-requisitions")} /></label>
          <button className={styles.primary} disabled={!canEdit("vessel-requisitions")}>Submit Requisition →</button>
        </form><p>Cost: Priced by Purchasing / Quotation after submission.</p></section>
        <section className={styles.card}><h2>SR & SJR requests · {data.requisitions.length}</h2><div className={styles.records}>{data.requisitions.map((row) => <div key={row.id}><div><strong>{row.id} · {row.title}</strong><small>{row.lines.map((line) => `${line.name} · ${line.quantity.toLocaleString()} ${line.unit}`).join(", ")} · {row.remarks || "No remarks"}</small></div><span>{row.status}<br />{row.requester} · {row.date}</span></div>)}</div></section>
      </>}
    </main>
  </div>;
}
