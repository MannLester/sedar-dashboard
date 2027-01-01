"use client";
import { useRef, useState } from "react";
import { givenSignatures, jobProblem } from "@/lib/material-request";
import { personName } from "@/lib/signing";
import { useAccess } from "./access-provider";
import { JobPictures } from "./job-requisition-form";
import { SentBackNotes, SignPanel } from "./sign-panel";
import type { ToSignState } from "./use-to-sign";
import styles from "./signing.module.css";

const date = (value: string) => new Date(value).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" });
const DAY = 86400000;
/** Counted from the moment it became this person's turn. */
function waiting(since: string, now: number) {
  const days = Math.floor((now - Date.parse(since)) / DAY);
  return days < 1 ? "Came in today" : `Waiting ${days} ${days === 1 ? "day" : "days"}`;
}

export function ToSignPage({ signer, roles, rows, loaded, failed, refresh }: ToSignState) {
  const access = useAccess(), top = useRef<HTMLDivElement>(null);
  const [now] = useState(() => Date.now()), [opened, setOpened] = useState(0), [message, setMessage] = useState("");
  const row = rows.find((item) => item.id === opened) || rows[0], me = row?.turn?.people.find((person) => person.email === access.email);
  const others = row?.turn?.people.filter((person) => person !== me) || [];
  const show = (id: number) => { setOpened(id); setMessage(""); top.current?.scrollIntoView({ block: "start" }); };
  const signed = row ? givenSignatures(row) : [], job = row?.data.jobForm;
  const sent = (item: typeof rows[number]) => `${item.kind === "SJR" ? "Repair" : "Supply"} request ${item.kind}-${item.id}, Sedar ${item.boat}`;
  return <div className={styles.page} ref={top}>
    <div><h1>Waiting for my signature{loaded && ` (${rows.length})`}</h1>{roles.length > 0 && <p>Your {roles.length === 1 ? "role" : "roles"}: {roles.join(", ")}</p>}</div>
    {failed && <p role="alert" className={styles.problem}>This list could not be checked. Trying again shortly.</p>}
    {message && <p role="status" className={styles.saved}>{message}</p>}
    {!loaded ? <p role="status">Loading…</p> : !signer && !failed ? <p className={styles.card}>This account does not sign documents.</p> : !row ? !failed && <p className={styles.card}>Nothing to sign right now.</p> : <div className={styles.split} data-open={rows.some((item) => item.id === opened) || undefined}>
      <ul className={styles.list}>{rows.map((item) => <li key={item.id}><button type="button" aria-pressed={item.id === row.id} onClick={() => show(item.id)}>
        <strong>{item.data.materialForm?.purpose || item.data.title}</strong><span>{sent(item)}</span><em>{waiting(givenSignatures(item).at(-1)?.given.at || item.data.returns?.at(-1)?.resentAt || item.created_at, now)}</em>
      </button></li>)}</ul>
      <article className={styles.card}>
        <button type="button" className={`${styles.link} ${styles.back}`} onClick={() => setOpened(0)}>Back to the list</button>
        <div><h2>{row.data.materialForm?.purpose || row.data.title}</h2><p>{sent(row)}{(job || row.data.materialForm) && `, ${(job || row.data.materialForm)!.department} department`}</p></div>
        <SentBackNotes row={row} />
        {job ? <section><h3>The repair</h3><p>{jobProblem(row.data)}</p><ul className={styles.lines}>{[["Part of the boat", row.data.system], ["Location", job.location], ["How urgent", row.data.priority === "Routine" ? "It can wait" : row.data.priority === "Drydock" ? "Next drydock" : row.data.priority], ["Needed by", date(row.data.targetDate || "")], ["Work specification", job.workSpec], ["Remarks", job.remarks]].map(([label, text]) => text && <li key={label}><span><b>{label}</b> {text}</span><span /></li>)}</ul><JobPictures files={row.data.attachments} /></section>
          : <section><h3>What was asked for</h3><ul className={styles.lines}>{row.data.items?.map((item, index) => <li key={index}><span>{item.name}<small>Left onboard: {item.current} {item.unit}{item.remarks && `. ${item.remarks}`}</small></span><strong>{item.quantity.toLocaleString()} {item.unit}</strong></li>)}</ul></section>}
        <section><h3>Already signed</h3><ul className={styles.lines}><li><span><b>Requested by</b> {job?.requesterName || row.data.materialForm?.requestedBy || row.requested_by}</span><span>{date(row.data.returns?.at(-1)?.resentAt || row.created_at)}</span></li>{signed.map(({ label, given }) => <li key={label}><span><b>{label}</b> {given.name || given.actor}{given.role && `, ${given.role}`}</span><span>{date(given.at)}</span></li>)}</ul></section>
        {others.length > 0 && <p>{row.turn?.any ? "Any office account" : others.map(personName).join(" and ")} can also sign this. One signature is enough.</p>}
        <SignPanel key={`${row.id}-${row.turn?.key}-${row.data.round || 0}`} row={row} name={me ? personName(me) : access.email} onDone={(text) => { if (text) { setMessage(text); setOpened(0); top.current?.scrollIntoView({ block: "start" }); } void refresh(); }} />
      </article>
    </div>}
  </div>;
}
