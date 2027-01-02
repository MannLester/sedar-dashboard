"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { loadRepairs, type Requisition } from "@/app/requisition-actions";
import { requestUrl } from "@/lib/linked-pages";
import { jobProblem, requestStatus } from "@/lib/material-request";
import { mayEdit } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { MaterialRequestInbox } from "./material-request-inbox";
import { useStock } from "./shared-inventory";
import { StatusBadge } from "./status-badge";
import styles from "./unified-inventory.module.css";
import list from "./inventory-list.module.css";

/** Every request from every boat in one place: supplies and repairs. */
export function RequestsPage() {
  const access = useAccess(), repairs = useSearchParams().get("type") === "SJR", stock = useStock();
  const edit = mayEdit(access, "requests"), stockEdit = mayEdit(access, "inventory");
  return <section className={styles.page}>
    <div className={styles.heading}><div><p className={styles.eyebrow}>OFFICE / REQUESTS</p><h1>Requests</h1><p>What the boats have asked the office for.</p></div></div>
    <nav className={styles.choices} aria-label="Kind of request">
      <Link href="/requests" aria-current={repairs ? undefined : "page"}>Supplies</Link>
      <Link href="/requests?type=SJR" aria-current={repairs ? "page" : undefined}>Repairs</Link>
    </nav>
    {repairs ? <Repairs /> : <MaterialRequestInbox canReceive={edit} autoStock={stockEdit && stock.data ? stock.data.deliveriesMoveStock !== false : undefined} onAutoStock={(on) => stock.run({ type: "deliveries", on })} />}
  </section>;
}

function Repairs() {
  const access = useAccess();
  const [rows, setRows] = useState<Requisition[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => { if (!document.hidden) loadRepairs().then((found) => { if (active) { setRows(found); setFailed(false); } }).catch(() => { if (active) setFailed(true); }); };
    load();
    const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  if (!rows) return <p role="status">{failed ? "Repair requests could not be loaded. Trying again shortly." : "Loading repair requests…"}</p>;
  if (!rows.length) return <p className={styles.empty}>No repair requests yet.</p>;
  return <div className={list.wrap}><table className={list.table}><caption className="sr-only">Repair requests</caption>
    <thead><tr><th>Repair</th><th>Boat</th><th>Sent</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}>
      <td className={list.name}><strong>{row.data.jobForm ? jobProblem(row.data) : row.data.title}</strong><small>SJR-{row.id} · {row.data.system || "Repair"}</small></td>
      <td data-label="Boat">Sedar {row.boat}</td>
      <td data-label="Sent">{new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" })}</td>
      <td className={list.status}><StatusBadge status={requestStatus(row)} /></td>
      <td className={list.action}><Link href={requestUrl(access, row.boat, "SJR", row.id)} aria-label={`View SJR-${row.id}`}>View</Link></td>
    </tr>)}</tbody></table></div>;
}
