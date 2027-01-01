"use client";
import { useState } from "react";
import type { Requisition } from "@/app/requisition-actions";
import { deliveredCount, itemState, type DeliveredItem, type DeliveryAnswer, type ItemProblem } from "@/lib/material-request";
import { StatusBadge } from "./status-badge";
import styles from "./unified-inventory.module.css";

const problemName = { missing: "Missing", count: "Wrong count", broken: "Broken", wrong: "Wrong item" };
const stateName = { unchecked: "Not checked yet", arrived: "Received", problem: "Being checked", reported: "Problem reported", closed: "Closed without it" };
const when = (at: string) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
const describe = (problem: ItemProblem, quantity: number) => `${problemName[problem.type]}${problem.type === "count" ? ` (${problem.count} of ${quantity} came)` : ""}: ${problem.note}`;
const photoUrl = (id: string) => `/api/requisition-files?id=${encodeURIComponent(id)}`;
type Answer = (index: number, action: DeliveryAnswer, note: string) => Promise<void>;

/** What the boat checked, photographed or reported. With `onAnswer`, the office can reply to each problem. */
export function DeliveryEvidence({ row, busy, onAnswer }: { row: Requisition; busy?: boolean; onAnswer?: Answer }) {
  const items = row.data.items || [];
  if (!row.data.delivery) return null;
  return <section className={styles.delivery} aria-label="Delivery check"><h3>Delivery check by the boat</h3><p>{deliveredCount(row)} of {items.length} items received with a photo</p><ul>{items.map((item, index) => {
    const check: DeliveredItem | undefined = row.data.delivery?.items[index], state = itemState(row, index), resent = state === "unchecked" && !!check?.past?.length;
    // A problem the captain is still writing is not shown until it is sent.
    const problem = state === "reported" || state === "closed" ? check?.problem : undefined;
    return <li key={index} data-problem={state === "reported" || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {check?.photo ? <a href={photoUrl(check.photo)} target="_blank" rel="noreferrer"><img src={photoUrl(check.photo)} alt={`Photo of ${item.name}`} loading="lazy" /></a> : <span>No photo</span>}
      <div><strong>{item.name}</strong><p>{item.quantity} {item.unit}</p><StatusBadge status={state === "arrived" ? "Completed" : state === "reported" ? "Problem reported" : "Draft"}>{resent ? "Sending again" : stateName[state]}</StatusBadge>
        {problem && <p className={styles.deliveryNote}>{describe(problem, item.quantity)}</p>}
        {check?.reply && <p>Office: closed without it. {check.reply.note}</p>}
        {check && <small>{when(check.at)}</small>}
        {check?.past?.map((round, turn) => <small key={turn}>{when(round.reportedAt)}: {describe(round.problem, item.quantity)}. Office: will send again. {round.reply.note}{round.photo && <> <a href={photoUrl(round.photo)} target="_blank" rel="noreferrer">See photo</a></>}</small>)}
      </div>
      {state === "reported" && onAnswer && <Reply name={item.name} busy={!!busy} onAnswer={(action, note) => onAnswer(index, action, note)} />}
    </li>;
  })}</ul></section>;
}

function Reply({ name, busy, onAnswer }: { name: string; busy: boolean; onAnswer: (action: DeliveryAnswer, note: string) => Promise<void> }) {
  const [note, setNote] = useState(""), [missing, setMissing] = useState(false);
  return <div className={styles.deliveryReply} role="group" aria-label={`Answer for ${name}`}>
    <label>Note to the boat (needed if you close the item)<input value={note} maxLength={300} disabled={busy} onChange={(event) => { setNote(event.target.value); setMissing(false); }} /></label>
    {missing && <p role="alert" className={styles.error}>Write why this item will not be delivered.</p>}
    <div className={styles.actions}><button type="button" disabled={busy} onClick={() => note.trim() ? void onAnswer("close", note) : setMissing(true)}>Close without it</button></div>
  <button type="button" disabled={busy} onClick={() => void onAnswer("resend", note)}>Will send again</button></div>;
}
