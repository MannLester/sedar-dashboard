"use client";
import { StatusBadge } from "./status-badge";

import { UnifiedInventory } from "./unified-inventory";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAccess } from "./access-provider";
import { mayAccess, mayEdit, vesselPath } from "@/lib/permissions";
import { ShellIcon } from "./shell-icon";
import { VesselMaintenanceConsole } from "./vessel-maintenance-console";
import { CaptainInventory } from "./captain-inventory";
import { CaptainRequests } from "./captain-requests";
import { VesselRequisitions } from "./vessel-requisitions";
import { VesselActivity } from "./vessel-activity";
import { engineRows } from "@/lib/vessel-activity";
import { getVesselOperation, label, status, type RecordItem } from "@/lib/mock";
import { boatDetailFields, boatDetails, boatList, detailsAreSample } from "@/lib/boats";
import { BoatForm } from "./boat-form";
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
export function VesselOperationalWorkspace({ boat, section, records, about = false }: { boat: number; section: string; records: RecordItem[]; about?: boolean }) {
  const access = useAccess();
  const query = useSearchParams();
  const route = (part = "") => vesselPath(access, boat, part);
  const active = sections.find((item) => item.id === section)?.id ?? "";
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const engines = engineRows(records, boat);
  const operation = getVesselOperation(boat), details = boatDetails(boat);
  const issueCount = (key: Section) => records.filter((record) => record.boat === boat && (record.section === key || key === "parts" && ["drills", "oil"].includes(record.section)) && status(record) !== "green").length;
  const categories = sections.slice(1).filter((item) => item.id !== "requisitions" && mayAccess(access, route(item.id)));
  const attentionCount = categories.reduce((total, item) => total + issueCount(item.id), 0);
  const priority = categories.find((item) => issueCount(item.id));
  // The vessel's own account sees these only when it may use them.
  const canEditOverview = !access.assignedVessel || mayEdit(access, "vessel-overview");
  const canEditBoat = !access.assignedVessel && (access.developer || mayEdit(access, "fleet"));
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("Demo change only — not saved to fleet records.");
    setDialog("");
  };

  // The tugboat's own account gets the plain pages; its stock card stays the official one.
  if (access.assignedVessel && active === "requisitions") return <CaptainRequests boat={boat} />;
  if (access.assignedVessel && active === "consumables" && !query.has("card")) return <CaptainInventory boat={boat} />;
  if (["consumables"].includes(active)) return <UnifiedInventory key={boat} boat={boat} />;
  return <div className={styles.workspace}>
    {!active && <div className={styles.header}>
      <div>
        <p className={styles.eyebrow}>FLEET OPERATIONS · VESSEL WORKSPACE</p>
        <div className={styles.title}><h1>M/TUG Sedar {boat}</h1><StatusBadge status={operation}/></div>
        <p>{details.location} · {details.type}</p>
      </div>
      {canEditOverview && <div className={styles.headerActions}>{canEditBoat && <button className={styles.secondary} onClick={() => setDialog("Edit Specs")}>Edit Specs</button>}<button className={styles.primary} onClick={() => setDialog("Log Dispatch")}>+ Log Dispatch</button></div>}
    </div>}
    {notice && <div role="status" className={styles.notice}>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
    {String(active) === "requisitions" ? <VesselRequisitions boat={boat} /> : String(active) === "parts" ? <VesselMaintenanceConsole boat={boat} /> : !active ? <>
      {!about && <section className={styles.card}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>OPERATIONAL READINESS</p><h2>Needs Attention</h2><p>{attentionCount} fleet records need review for this vessel</p></div><strong className={styles.attentionNumber}>{attentionCount}</strong></div>
        <div className={styles.categoryGrid}>{categories.map((item) => <Link href={route(item.id)} key={item.id} className={styles.category}>
          <ShellIcon name={item.icon} /><span><strong>{item.label}</strong><small>{issueCount(item.id) ? `${issueCount(item.id)} need attention` : "All clear"}</small></span><b>{issueCount(item.id)}</b>
        </Link>)}</div>
        {priority && <Link href={route(priority.id)} className={styles.priority}><span>● &nbsp; Priority review: {priority.label} has {issueCount(priority.id)} outstanding {issueCount(priority.id) === 1 ? "item" : "items"}</span><strong>Review <span>→</span></strong></Link>}
      </section>}
      <section className={styles.split}>
        <div className={styles.visual}><Image src={boat % 3 === 0 ? "/images/tug-dawn.png" : boat % 2 === 0 ? "/images/tug-sunset.png" : "/images/tug.png"} alt={`M/TUG Sedar ${boat} harbor tug`} width={1536} height={1024} sizes="(max-width: 900px) 100vw, 440px" /><div className={styles.telemetry}><h3>Propulsion & Running Hours</h3>{engines.length ? engines.map((engine) => <p key={engine.id}><span>{engine.name}{engine.hours !== undefined && status(engine) !== "green" && <small className={styles.serviceDue} data-tone={status(engine)}>{label(engine)}</small>}</span><strong>{engine.hours === undefined ? "Not recorded" : `${engine.hours.toLocaleString()} h`}</strong></p>) : <p>No engine hours recorded.</p>}</div></div>
        <div className={styles.specs}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL PROFILE</p><h2 className={styles.sampleTitle}>Vessel Particulars {detailsAreSample(boat) && <StatusBadge status="Sample" />}</h2></div>{canEditBoat && <button className={styles.secondary} onClick={() => setDialog("Edit Specs")}>Edit Specs</button>}</div><dl>{boatDetailFields.slice(1).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{details[key]}</dd></div>)}</dl></div>
      </section>
      <VesselActivity boat={boat} />
    </> : null}
    {dialog === "Edit Specs" && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(""); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="vessel-dialog-title"><div className={styles.sectionHeading}><h2 id="vessel-dialog-title">Sedar {boat}: status and particulars</h2><button className={styles.secondary} onClick={() => setDialog("")} aria-label="Close dialog">×</button></div><BoatForm boat={boatList().find((item) => item.number === boat)!} onCancel={() => setDialog("")} onSaved={() => { setDialog(""); setNotice("Saved."); }} /></div></div>}
    {dialog === "Log Dispatch" && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(""); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="vessel-dialog-title"><div className={styles.sectionHeading}><h2 id="vessel-dialog-title">{dialog}</h2><button className={styles.secondary} onClick={() => setDialog("")} aria-label="Close dialog">×</button></div><p>Demo only — entries are not saved to fleet records.</p><form onSubmit={submit}><><label>Name<input name="name" required /></label><label>Destination / job<input name="category" required /></label><label>Reference / details<input name="detail" /></label><label>Date<input name="due" type="date" /></label></><div className={styles.headerActions}><button type="button" className={styles.secondary} onClick={() => setDialog("")}>Cancel</button><button className={styles.primary} type="submit">Save demo change</button></div></form></div></div>}
  </div>;
}
