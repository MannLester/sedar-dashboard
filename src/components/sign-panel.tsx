"use client";
import { useState } from "react";
import { sendBackMaterialRequest, signMaterialRequest, type Requisition } from "@/app/requisition-actions";
import { signatureComplete, type RequestSignature } from "@/lib/material-request";
import { RequestSignaturePad } from "./material-requisition-form";
import styles from "./signing.module.css";

const changed = "Not saved. Someone may have signed already, or the connection dropped. Check the request and try again.";
/** Where the person whose turn it is signs, or sends the request back with a reason. */
export function SignPanel({ row, name, onDone }: { row: Requisition; name: string; onDone: (message: string) => void }) {
  const [signature, setSignature] = useState<RequestSignature>([]), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const [returning, setReturning] = useState(false), [note, setNote] = useState("");
  const turn = row.turn;
  if (!turn?.mine) return null;
  const last = turn.key === "materialApproval", round = row.data.round || 0;
  const run = async (action: () => Promise<void>, message: string) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { await action(); onDone(message); }
    catch { setProblem(changed); setBusy(false); onDone(""); }
  };
  return <section className={styles.panel} aria-label={turn.label}>
    <div><h3>{turn.label}</h3><p>{name}{!turn.any && `, ${turn.role}`}</p></div>
    {returning ? <>
      <label className={styles.field}>What needs to change?<textarea rows={3} maxLength={500} value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setProblem(""); }} /></label>
      <p>Sedar {row.boat} will see this note. All signatures start over after they correct the request.</p>
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      <div className={styles.buttons}><button type="button" className={styles.primary} disabled={busy} onClick={() => note.trim() ? void run(() => sendBackMaterialRequest(row.id, turn.key, round, note), `SR-${row.id} was sent back to Sedar ${row.boat}.`) : setProblem("Write what needs to change.")}>{busy ? "Sending…" : "Send back to the boat"}</button><button type="button" className={styles.secondary} disabled={busy} onClick={() => { setReturning(false); setProblem(""); }}>Cancel</button></div>
    </> : <>
      <div className={styles.pad}><RequestSignaturePad signature={signature} onChange={setSignature} disabled={busy} label={`${turn.label} signature pad`} /></div>
      <p>{last ? "This is the last signature. The items can be delivered once you sign." : "Sign inside the box. Your name and the date are added for you."}</p>
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      <div className={styles.buttons}>
        <button type="button" className={styles.primary} disabled={busy || !signatureComplete(signature)} onClick={() => void run(() => signMaterialRequest(row.id, turn.key, round, signature), last ? `SR-${row.id} is approved. Sedar ${row.boat} can now check the delivery when it arrives.` : `You signed SR-${row.id}.`)}>{busy ? "Saving…" : last ? "Sign and approve" : `Sign: ${turn.label}`}</button>
        <button type="button" className={styles.secondary} disabled={busy || !signature.length} onClick={() => setSignature([])}>Clear</button>
        <button type="button" className={styles.link} disabled={busy} onClick={() => setReturning(true)}>Send back</button>
      </div>
    </>}
  </section>;
}

/** Each time the request was sent back, newest first, so the next signatory knows what changed. */
export function SentBackNotes({ row }: { row: Requisition }) {
  const all = [...(row.data.returned ? [{ ...row.data.returned, resentAt: "" }] : []), ...[...row.data.returns || []].reverse()];
  const date = (value: string) => new Date(value).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" });
  return all.length ? <section className={styles.notes} aria-label="Sent back">{all.map((item) => <div key={item.at}><strong>{item.resentAt ? `Sent back ${date(item.at)}, corrected ${date(item.resentAt)}` : `Sent back ${date(item.at)}. Waiting for Sedar ${row.boat} to correct it.`}</strong><p>{item.note}</p><small>{[item.name, item.role].filter(Boolean).join(", ")}</small></div>)}</section> : null;
}
