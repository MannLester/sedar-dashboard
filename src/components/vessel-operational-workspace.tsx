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
const sections: { id: Section; label: string; icon: string }[] = [
  { id: "", label: "Overview", icon: "overview" },
  { id: "documents", label: "Documents", icon: "documents" },
  { id: "crew", label: "Crew", icon: "crew" },
  { id: "parts", label: "Maintenance", icon: "maintenance" },
  { id: "consumables", label: "Inventory", icon: "inventory" },
  { id: "requisitions", label: "Requisitions", icon: "documents" },
];
export function VesselOperationalWorkspace({ boat, section, records }: { boat: number; section: string; records: RecordItem[] }) {
  const access = useAccess();
  const route = (part = "") => vesselPath(access, boat, part);
  const active = sections.find((item) => item.id === section)?.id ?? "";
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const hours = 2450;
  const operation = getVesselOperation(boat);
  const issueCount = (key: Section) => records.filter((record) => record.boat === boat && record.section === key && status(record) !== "green").length;
  const categories = sections.slice(1).filter((item) => item.id !== "requisitions" && mayAccess(access, route(item.id)));
  const attentionCount = categories.reduce((total, item) => total + issueCount(item.id), 0);
  const priority = categories.find((item) => issueCount(item.id));
  // The vessel's own account sees these only when it may use them.
  const canEditOverview = !access.assignedVessel || mayEdit(access, "vessel-overview");
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("Demo change only — not saved to fleet records.");
    setDialog("");
  };

  if (["consumables"].includes(active)) return <UnifiedInventory key={boat} boat={boat} />;
  return <div className={styles.workspace}>
    {!active && <div className={styles.header}>
      <div>
        <p className={styles.eyebrow}>FLEET OPERATIONS · VESSEL WORKSPACE</p>
        <div className={styles.title}><h1>M/TUG Sedar {boat}</h1><StatusBadge status={operation}/></div>
        <p>Batangas Port · Harbor tug · Twin Z-drive</p>
      </div>
      {canEditOverview && <div className={styles.headerActions}><button className={styles.secondary} onClick={() => setDialog("Edit Specs")}>Edit Specs</button><button className={styles.primary} onClick={() => setDialog("Log Dispatch")}>+ Log Dispatch</button></div>}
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
        <div className={styles.specs}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL PROFILE</p><h2>Vessel Particulars</h2></div>{canEditOverview && <button className={styles.secondary} onClick={() => setDialog("Edit Specs")}>Edit Specs</button>}</div><dl>{[["Official No.", sampleVesselParticulars.officialNumber], ["Call Sign", sampleVesselParticulars.callSign], ["Year Built", sampleVesselParticulars.yearBuilt], ["Home Port", sampleVesselParticulars.homePort], ["Gross Tonnage", sampleVesselParticulars.grossTonnage], ["Length Overall", sampleVesselParticulars.lengthOverall], ["Main Engines", sampleVesselParticulars.mainEngines], ["Bollard Pull", sampleVesselParticulars.bollardPull]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
      </section>
      <section className={styles.card}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL TIMELINE</p><h2>Recent Vessel Activity</h2></div></div><ul className={styles.feed}><li><span className={styles.feedDot} />Dispatch logged · Batangas harbor assist <small>Today · 08:40</small></li><li><span className={styles.feedDot} />PMS completed · Bilge/Fire Pump Test <small>05 Dec 2026</small></li><li><span className={styles.feedDot} />Certificate updated · Certificate of Registry <small>03 Dec 2026</small></li></ul></section>
    </> : null}
    {dialog && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(""); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="vessel-dialog-title"><div className={styles.sectionHeading}><h2 id="vessel-dialog-title">{dialog}</h2><button className={styles.secondary} onClick={() => setDialog("")} aria-label="Close dialog">×</button></div><p>Demo only — entries are not saved to fleet records.</p><form onSubmit={submit}>{dialog === "Edit Specs" ? <label>Home port<input name="name" defaultValue="Batangas" required /></label> : <><label>Name<input name="name" required /></label><label>Destination / job<input name="category" required /></label><label>Reference / details<input name="detail" /></label><label>Date<input name="due" type="date" /></label></>}<div className={styles.headerActions}><button type="button" className={styles.secondary} onClick={() => setDialog("")}>Cancel</button><button className={styles.primary} type="submit">Save demo change</button></div></form></div></div>}
  </div>;
}
