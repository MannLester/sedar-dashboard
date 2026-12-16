"use client";
import { StatusBadge } from "./status-badge";

import { UnifiedInventory } from "./unified-inventory";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAccess } from "./access-provider";
import { mayAccess, mayEdit, vesselPath } from "@/lib/permissions";
import { ShellIcon } from "./shell-icon";
import { VesselPms } from "./vessel-pms";
import { VesselMaintenanceConsole } from "./vessel-maintenance-console";
import { VesselRequisitions } from "./vessel-requisitions";
import { getVesselOperation, sampleVesselParticulars, status, type RecordItem } from "@/lib/mock";
import styles from "./vessel-operational-workspace.module.css";

type Section = "" | "documents" | "crew" | "parts" | "consumables" | "requisitions";
type DemoRow = { name: string; detail: string; category: string; date: string; due: string; state: string; quantity?: number; minimum?: number };
const sections: { id: Section; label: string; icon: string }[] = [
  { id: "", label: "Overview", icon: "overview" },
  { id: "documents", label: "Documents", icon: "documents" },
  { id: "crew", label: "Crew", icon: "crew" },
  { id: "parts", label: "Maintenance", icon: "maintenance" },
  { id: "consumables", label: "Inventory", icon: "inventory" },
  { id: "requisitions", label: "Requisitions", icon: "documents" },
];
const examples: Record<Exclude<Section, "">, DemoRow[]> = {
  documents: [
    { name: "Fire Extinguisher Service Certificate", detail: "FIRE-451", category: "Safety", date: "12 Jan 2026", due: "12 Jan 2027", state: "Valid" },
    { name: "Certificate of Registry", detail: "REG-451", category: "Statutory", date: "03 Mar 2025", due: "03 Mar 2027", state: "Valid" },
    { name: "MARINA Safety Certificate", detail: "MAR-451", category: "Compliance", date: "18 Dec 2025", due: "18 Dec 2026", state: "Expiring Soon" },
    { name: "Hull & Machinery Insurance", detail: "HMI-451", category: "Insurance", date: "01 Dec 2025", due: "01 Dec 2026", state: "Expired" },
  ],
  crew: [
    { name: "Capt. Miguel Santos", detail: "STCW · 16 Aug 2027", category: "Master", date: "04 Dec 2026", due: "16 Aug 2027", state: "Onboard" },
    { name: "Engr. Paolo Reyes", detail: "MARINA · 20 May 2027", category: "Chief Engineer", date: "04 Dec 2026", due: "20 May 2027", state: "Onboard" },
    { name: "Ana Cruz", detail: "STCW · 08 Feb 2027", category: "2nd Mate", date: "06 Dec 2026", due: "08 Feb 2027", state: "Onboard" },
    { name: "Luis Mendoza", detail: "STCW · 11 Jan 2027", category: "Motorman", date: "01 Dec 2026", due: "11 Jan 2027", state: "Shore Relief" },
    { name: "Ramon Dela Peña", detail: "STCW · 19 Sep 2027", category: "AB/Deckhand", date: "04 Dec 2026", due: "19 Sep 2027", state: "Onboard" },
  ],
  parts: [
    { name: "Main Engine Lube Oil", detail: "Port main engine", category: "Hours", date: "250 h", due: "2,500 h", state: "Due Soon" },
    { name: "Twin Z-Drive Inspection", detail: "Propulsion", category: "Hours", date: "500 h", due: "2,400 h", state: "Overdue" },
    { name: "Towing Winch Brake Test", detail: "Deck machinery", category: "Calendar", date: "Monthly", due: "20 Dec 2026", state: "Scheduled" },
    { name: "Bilge/Fire Pump Test", detail: "Safety systems", category: "Calendar", date: "Monthly", due: "05 Dec 2026", state: "Completed" },
  ],
  consumables: [
    { name: "Lube Oil SAE 40", detail: "OIL-040", category: "Lube Oil & Fluids", date: "L", due: "", state: "Low Stock", quantity: 12, minimum: 20 },
    { name: "Fuel Filter Cartridge", detail: "ENG-114", category: "Engine Spares", date: "pcs", due: "", state: "In Stock", quantity: 24, minimum: 8 },
    { name: "Towline Shackle", detail: "DECK-208", category: "Deck & Mooring Gear", date: "pcs", due: "", state: "In Stock", quantity: 6, minimum: 2 },
    { name: "Life Jacket", detail: "SAFE-012", category: "Safety & PPE", date: "pcs", due: "", state: "Low Stock", quantity: 5, minimum: 6 },
  ],
  requisitions: [],
};

export function VesselOperationalWorkspace({ boat, section, records }: { boat: number; section: string; records: RecordItem[] }) {
  const access = useAccess();
  const route = (part = "") => vesselPath(access, boat, part);
  const active = sections.find((item) => item.id === section)?.id ?? "";
  const [search, setSearch] = useState("");
  const [categoryFilter,setCategoryFilter]=useState("All");
  const [filter, setFilter] = useState("All");
  const [rows, setRows] = useState(examples);
  const [dialog, setDialog] = useState("");
  const [target, setTarget] = useState("");
  const [notice, setNotice] = useState("");
  const [hours, setHours] = useState(2450);
  const operation = getVesselOperation(boat);
  const issueCount = (key: Section) => records.filter((record) => record.boat === boat && record.section === key && status(record) !== "green").length;
  const categories = sections.slice(1).filter((item) => item.id !== "requisitions" && mayAccess(access, route(item.id)));
  const attentionCount = categories.reduce((total, item) => total + issueCount(item.id), 0);
  const priority = categories.find((item) => issueCount(item.id));
  const current = active ? rows[active] : [];
  const visible = current.filter((row) =>
    `${row.name} ${row.detail} ${row.category}`.toLowerCase().includes(search.toLowerCase()) &&
    (active !== "documents" || categoryFilter === "All" || row.category === categoryFilter) &&
    (filter === "All" || row.state === filter || row.category === filter || filter === "Needs attention" && row.state !== "Valid"),
  );
  const states = [...new Set(current.map((row) => row.state))];
  const canEdit = active ? mayEdit(access, active === "parts" ? "vessel-maintenance" : active === "consumables" ? "vessel-inventory" : `vessel-${active}`) : false;
  const update = (key: Exclude<Section, "">, name: string, change: Partial<DemoRow>) => {
    setRows((previous) => ({ ...previous, [key]: previous[key].map((row) => row.name === name ? { ...row, ...change } : row) }));
    setNotice("Demo change only — not saved to fleet records.");
  };
  const open = (action: string, name = "") => {
    if (access.assignedVessel && !mayEdit(access, active ? active === "parts" ? "vessel-maintenance" : active === "consumables" ? "vessel-inventory" : `vessel-${active}` : "vessel-overview")) return;
    setTarget(name); setDialog(action);
  };
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (access.assignedVessel && !mayEdit(access, active ? active === "parts" ? "vessel-maintenance" : active === "consumables" ? "vessel-inventory" : `vessel-${active}` : "vessel-overview")) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (dialog === "Log Engine Hours") {
      const value = Number(data.get("hours"));
      if (value < hours) return;
      setHours(value);
    } else if (dialog === "Edit Specs") {
      setNotice("Demo specification changes are not saved to fleet records.");
    } else if (active && name) {
      if (dialog === "Renew") update(active, target, { state: "Valid", due: String(data.get("due") || "Pending") });
      else {
        const row: DemoRow = { name, detail: String(data.get("detail") || "New record"), category: String(data.get("category") || "General"), date: new Date().toLocaleDateString("en-GB"), due: String(data.get("due") || "—"), state: active === "crew" ? "Onboard" : active === "parts" ? "Scheduled" : active === "documents" ? "Valid" : "In Stock", quantity: 0, minimum: 0 };
        setRows((previous) => ({ ...previous, [active]: [...previous[active], row] }));
      }
    }
    setNotice("Demo change only — not saved to fleet records.");
    setDialog("");
  };
  const kpis = active === "documents" ? [
    ["Total Documents", current.length, "documents"], ["Valid & Active", current.filter((r) => r.state === "Valid").length, "check"], ["Expiring / Expired", current.filter((r) => r.state !== "Valid").length, "attention"],
  ] : active === "crew" ? [
    ["Assigned Crew", current.length, "crew"], ["Onboard Now", current.filter((r) => r.state === "Onboard").length, "check"], ["Shore Relief", current.filter((r) => r.state === "Shore Relief").length, "attention"],
  ] : active === "parts" ? [
    ["Overdue / Due Soon", current.filter((r) => ["Overdue", "Due Soon"].includes(r.state)).length, "attention"], ["Running Hours", `${hours.toLocaleString()} h`, "clock"], ["Completed This Month", current.filter((r) => r.state === "Completed").length, "check"],
  ] : [
    ["Tracked SKUs", current.length, "inventory"], ["Low Stock Alerts", current.filter((r) => r.state === "Low Stock").length, "attention"], ["Stock Health", `${Math.round(current.filter((r) => r.state === "In Stock").length / Math.max(current.length, 1) * 100)}%`, "check"],
  ];
  const cardFilters = active === 'documents' ? ['All','Valid','Needs attention'] : active === 'crew' ? ['All','Onboard','Shore Relief'] : ['All','Low Stock','In Stock'];
  const selectCard = (index: number) => { setFilter(cardFilters[index]); setCategoryFilter("All"); setSearch(''); };
  const action = active === "documents" ? "+ Upload Document" : active === "crew" ? "+ Assign Crew" : active === "parts" ? "+ Create Work Order" : "+ Add Item";

  if (["consumables"].includes(active)) return <UnifiedInventory key={boat} boat={boat} />;
  return <div className={styles.workspace}>
    {!active && <div className={styles.header}>
      <div>
        <p className={styles.eyebrow}>FLEET OPERATIONS · VESSEL WORKSPACE</p>
        <div className={styles.title}><h1>M/TUG Sedar {boat}</h1><StatusBadge status={operation}/></div>
        <p>Batangas Port · Harbor tug · Twin Z-drive</p>
      </div>
      <div className={styles.headerActions}><button className={styles.secondary} disabled={!!access.assignedVessel && !mayEdit(access, "vessel-overview")} onClick={() => open("Edit Specs")}>Edit Specs</button><button className={styles.primary} disabled={!!access.assignedVessel && !mayEdit(access, "vessel-overview")} onClick={() => open("Log Dispatch")}>+ Log Dispatch</button></div>
    </div>}
    {notice && <div role="status" className={styles.notice}>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
    {String(active) === "requisitions" ? <VesselRequisitions boat={boat} /> : String(active) === "parts" ? (boat === 1 ? <VesselMaintenanceConsole boat={boat} /> : <VesselPms boat={boat} />) : !active ? <>
      <section className={styles.card}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>OPERATIONAL READINESS</p><h2>Needs Attention</h2><p>{attentionCount} fleet records need review for this vessel</p></div><strong className={styles.attentionNumber}>{attentionCount}</strong></div>
        <div className={styles.categoryGrid}>{categories.map((item) => <Link href={route(item.id)} key={item.id} className={styles.category}>
          <ShellIcon name={item.icon} /><span><strong>{item.label}</strong><small>{issueCount(item.id) ? `${issueCount(item.id)} need attention` : "All clear"}</small></span><b>{issueCount(item.id)}</b>
        </Link>)}</div>
        {priority && <Link href={route(priority.id)} className={styles.priority}><span>● &nbsp; Priority review: {priority.label} has {issueCount(priority.id)} outstanding {issueCount(priority.id) === 1 ? "item" : "items"}</span><strong>Review <span>→</span></strong></Link>}
      </section>
      <section className={styles.split}>
        <div className={styles.visual}><Image src={boat % 3 === 0 ? "/images/tug-dawn.png" : boat % 2 === 0 ? "/images/tug-sunset.png" : "/images/tug.png"} alt={`M/TUG Sedar ${boat} harbor tug`} width={1536} height={1024} sizes="(max-width: 900px) 100vw, 440px" /><div className={styles.telemetry}><h3>Propulsion & Running Hours</h3><p>Main Engine Port <strong>{hours.toLocaleString()} h</strong></p><p>Main Engine Stbd <strong>{(hours - 32).toLocaleString()} h</strong></p><p>Aux Gen <strong>1,184 h</strong></p></div></div>
        <div className={styles.specs}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL PROFILE</p><h2>Vessel Particulars</h2></div><button className={styles.secondary} onClick={() => open("Edit Specs")}>Edit Specs</button></div><dl>{[["Official No.", sampleVesselParticulars.officialNumber], ["Call Sign", sampleVesselParticulars.callSign], ["Year Built", sampleVesselParticulars.yearBuilt], ["Home Port", sampleVesselParticulars.homePort], ["Gross Tonnage", sampleVesselParticulars.grossTonnage], ["Length Overall", sampleVesselParticulars.lengthOverall], ["Main Engines", sampleVesselParticulars.mainEngines], ["Bollard Pull", sampleVesselParticulars.bollardPull]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
      </section>
      <section className={styles.card}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL TIMELINE</p><h2>Recent Vessel Activity</h2></div></div><ul className={styles.feed}><li><span className={styles.feedDot} />Dispatch logged · Batangas harbor assist <small>Today · 08:40</small></li><li><span className={styles.feedDot} />PMS completed · Bilge/Fire Pump Test <small>05 Dec 2026</small></li><li><span className={styles.feedDot} />Certificate updated · Certificate of Registry <small>03 Dec 2026</small></li></ul></section>
    </> : <>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL OPERATIONS · {sections.find((item) => item.id === active)?.label.toUpperCase()}</p><h2>{active === "documents" ? "Statutory & Certificates" : active === "crew" ? "Crewing & Manning" : active === "parts" ? "Planned Maintenance System" : "Spares & Consumables"}</h2><p>Operational records for M/TUG Sedar {boat}</p></div><div className={styles.headerActions}>{active === "parts" && !access.assignedVessel && <button className={styles.secondary} onClick={() => open("Log Engine Hours")}>Log Engine Hours</button>}<button className={styles.primary} disabled={!canEdit} title={!canEdit ? "Edit permission required" : undefined} onClick={() => open(action)}>{action}</button></div></div>
      <div className={styles.kpis} aria-label="Vessel record summaries">{kpis.map(([label, value, icon], index) => <button type="button" className={styles.kpi} key={label} aria-pressed={filter === cardFilters[index]} onClick={() => selectCard(index)}><span>{label}</span><strong>{value}</strong><ShellIcon name={String(icon)} /></button>)}</div>
      <div className={styles.toolbar}><label><span className="sr-only">Search {active}</span><input type="search" placeholder={`Search ${active === "parts" ? "work orders" : active === "consumables" ? "stock" : active}…`} value={search} onChange={(event) => setSearch(event.target.value)} /></label>{active === 'documents' ? <label><span className="sr-only">Filter category</span><select aria-label="Filter category" value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)}><option value="All">All categories</option>{[...new Set(current.map(row=>row.category))].sort().map(category=><option key={category}>{category}</option>)}</select></label> : <label><span className="sr-only">Filter status</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All</option>{states.map((state) => <option key={state}>{state}</option>)}</select></label>}<span>{visible.length} of {current.length} records</span></div>
      <div className={styles.tableWrap}><table><thead><tr><th>{active === "documents" ? "Certificate" : active === "crew" ? "Crew member" : active === "parts" ? "Task / Component" : "Item / SKU"}</th><th>{active === "documents" ? "Category" : active === "crew" ? "Rank" : active === "parts" ? "Interval Type" : "Category"}</th><th>{active === "crew" ? "License / Expiry" : active === "parts" ? "Interval" : active === "consumables" ? "On Hand / Minimum" : "Issue Date"}</th><th>{active === "crew" ? "Embarkation" : active === "parts" ? "Due Threshold / Date" : active === "consumables" ? "SKU" : "Expiry Date"}</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((row) => <tr key={row.name}><td><strong>{row.name}</strong>{active === "parts" && <small>{row.detail}</small>}</td><td>{row.category}</td><td>{active === "crew" ? row.detail : active === "consumables" ? `${row.quantity?.toLocaleString()} / ${row.minimum?.toLocaleString()} ${row.date}` : row.date}</td><td>{active === "consumables" ? row.detail : row.due}</td><td><StatusBadge status={row.state}/></td><td>{active === "consumables" ? <span className={styles.adjust}><button disabled={!canEdit || (row.quantity ?? 0) <= 0} aria-label={`Remove one ${row.name}`} onClick={() => update(active, row.name, { quantity: (row.quantity ?? 0) - 1, state: (row.quantity ?? 0) - 1 < (row.minimum ?? 0) ? "Low Stock" : "In Stock" })}>−</button><button disabled={!canEdit} aria-label={`Add one ${row.name}`} onClick={() => update(active, row.name, { quantity: (row.quantity ?? 0) + 1, state: (row.quantity ?? 0) + 1 < (row.minimum ?? 0) ? "Low Stock" : "In Stock" })}>+</button></span> : <button className={styles.rowAction} disabled={!canEdit} onClick={() => active === "documents" ? open("Renew", row.name) : update(active, row.name, { state: active === "crew" ? row.state === "Onboard" ? "Shore Relief" : "Onboard" : "Completed" })}>{active === "documents" ? "Renew" : active === "crew" ? "Toggle Status" : "Complete PM"}</button>}</td></tr>)}</tbody></table>{!visible.length && <p className={styles.empty}>No matching records. Try another search or filter.</p>}</div>
      <p className={styles.demo}>Example operational rows are local demo data. Changes here are not persisted to the fleet backend.</p>
    </>}
    {dialog && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(""); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="vessel-dialog-title"><div className={styles.sectionHeading}><h2 id="vessel-dialog-title">{dialog}</h2><button className={styles.secondary} onClick={() => setDialog("")} aria-label="Close dialog">×</button></div><p>Demo only — entries are not saved to fleet records.</p><form onSubmit={submit}>{dialog === "Log Engine Hours" ? <label>New engine hours<input name="hours" type="number" min={hours} defaultValue={hours} required /></label> : dialog === "Edit Specs" ? <label>Home port<input name="name" defaultValue="Batangas" required /></label> : <><label>{dialog === "Renew" ? "Certificate" : "Name"}<input name="name" defaultValue={target} required /></label><label>{dialog === "Log Dispatch" ? "Destination / job" : "Category / rank"}<input name="category" required /></label><label>Reference / details<input name="detail" /></label><label>Due / expiry date<input name="due" type="date" /></label></>}<div className={styles.headerActions}><button type="button" className={styles.secondary} onClick={() => setDialog("")}>Cancel</button><button className={styles.primary} type="submit">Save demo change</button></div></form></div></div>}
  </div>;
}
