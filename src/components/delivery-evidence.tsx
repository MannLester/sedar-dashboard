import type { Requisition } from "@/app/requisition-actions";
import { deliveredCount } from "@/lib/material-request";
import styles from "./unified-inventory.module.css";

/** What the boat ticked and photographed, for the office to look at. */
export function DeliveryEvidence({ row }: { row: Requisition }) {
  const items = row.data.items || [];
  if (!row.data.delivery) return null;
  return <section className={styles.delivery} aria-label="Delivery check"><h3>Delivery check by the boat</h3><p>{deliveredCount(row)} of {items.length} items received with a photo</p><ul>{items.map((item, index) => {
    const check = row.data.delivery?.items[index], url = check?.photo && `/api/requisition-files?id=${encodeURIComponent(check.photo)}`;
    return <li key={index}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Photo of ${item.name}`} loading="lazy" /></a> : <span>No photo yet</span>}
      <div><strong>{item.name}</strong><p>{item.quantity} {item.unit} · {check?.received ? "Received" : "Not received yet"}</p>{check && <small>{new Date(check.at).toLocaleString("en-GB", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}</small>}</div>
    </li>;
  })}</ul></section>;
}
