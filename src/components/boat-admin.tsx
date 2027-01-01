"use client";
import { useState } from "react";
import Link from "next/link";
import { addBoat, clearSampleData, fillSampleData, removeBoat, type BoatsSaved } from "@/app/boat-actions";
import { boatStatuses, maxBoat, setBoats, type Boat, type BoatStatus } from "@/lib/boats";
import { BoatForm } from "./boat-form";
import { StatusBadge } from "./status-badge";
import styles from "./boat-admin.module.css";

export function BoatAdmin({ initial }: { initial: Boat[] }) {
  const [list, setList] = useState(initial), [open, setOpen] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [saved, setSaved] = useState("");
  const free = () => { let next = 1; while (list.some((boat) => boat.number === next)) next++; return String(next); };
  const [number, setNumber] = useState(""), [status, setStatus] = useState<BoatStatus>("Available"), [sample, setSample] = useState(true);
  const show = (id: string) => { setOpen(id); setProblem(""); setSaved(""); };
  const accept = (fresh: Boat[], message: string) => { setBoats(fresh); setList(fresh); setOpen(""); setSaved(message); };
  async function run<T>(action: () => Promise<T & { error?: string }>, done: (result: T) => void) {
    if (busy) return;
    setBusy(true); setProblem(""); setSaved("");
    try { const result = await action(); if (result.error) setProblem(result.error); else done(result); }
    catch { setProblem("Not saved. Check the connection and try again."); }
    finally { setBusy(false); }
  }
  const change = (action: () => Promise<BoatsSaved>, message: string) => run(action as () => Promise<{ boats: Boat[]; error?: string }>, (result) => accept(result.boats, message));
  return <div className={styles.page}>
    <p role="status" className={saved ? styles.saved : "sr-only"}>{saved}</p>
    {problem && <p role="alert" className={styles.problem}>{problem}</p>}
    <section className={styles.card}>
      <div className={styles.top}><h2>{list.length} {list.length === 1 ? "boat" : "boats"}</h2>{open !== "add" && <button type="button" className={styles.primary} onClick={() => { setNumber(free()); show("add"); }}>Add a boat</button>}</div>
      {open === "add" && <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void change(() => addBoat(Number(number), status, sample), `Sedar ${Number(number)} was added. Give it an account in User permissions when it is ready.`); }}>
        <label>Boat number<input type="number" required min={1} max={maxBoat} value={number} onChange={(event) => setNumber(event.target.value)} /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as BoatStatus)}>{boatStatuses.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className={styles.check}><input type="checkbox" checked={sample} onChange={(event) => setSample(event.target.checked)} />Fill it with sample data</label>
        <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Adding…" : "Add boat"}</button><button type="button" disabled={busy} onClick={() => show("")}>Cancel</button></div>
      </form>}
      <ul className={styles.list}>{list.map((boat) => <li key={boat.number}>
        <div className={styles.row}><Link href={`/boats/${boat.number}`}>Sedar {boat.number}</Link><StatusBadge status={boat.status} /><span>{boat.details.location || "Batangas Port"}</span>
          <div className={styles.buttons}><button type="button" aria-label={`Edit Sedar ${boat.number}`} onClick={() => show(open === `edit-${boat.number}` ? "" : `edit-${boat.number}`)}>Edit</button><button type="button" aria-label={`Remove Sedar ${boat.number}`} onClick={() => show(`remove-${boat.number}`)}>Remove</button></div></div>
        {open === `edit-${boat.number}` && <BoatForm boat={boat} onCancel={() => show("")} onSaved={(fresh) => accept(fresh, `Sedar ${boat.number} was saved.`)} />}
        {open === `remove-${boat.number}` && <div className={styles.confirm}><p>Take Sedar {boat.number} out of the dashboard? Its records are kept and come back if you add it again.</p><div className={styles.buttons}><button type="button" className={styles.danger} disabled={busy} onClick={() => void change(() => removeBoat(boat.number), `Sedar ${boat.number} was removed from the list.`)}>{busy ? "Removing…" : "Remove boat"}</button><button type="button" disabled={busy} onClick={() => show("")}>Keep it</button></div></div>}
      </li>)}</ul>
    </section>
    <section className={styles.card}><h2>Sample data for the demo</h2><p>Fills empty parts of every boat: crew, documents, drills, oil analysis, jobs and opening stock. Records that already exist are not changed.</p>
      <div className={styles.buttons}><button type="button" className={styles.primary} disabled={busy} onClick={() => void run(fillSampleData as () => Promise<{ added: number; error?: string }>, ({ added }) => setSaved(added ? `${added} sample records were added.` : "Every boat already has data. Nothing was added."))}>{busy ? "Working…" : "Fill with sample data"}</button>
        {open === "clear" ? <><span>Remove all sample records?</span><button type="button" className={styles.danger} disabled={busy} onClick={() => void run(clearSampleData as () => Promise<{ error?: string }>, () => { setOpen(""); setSaved("The sample records were removed."); })}>Yes, remove them</button><button type="button" disabled={busy} onClick={() => show("")}>Keep them</button></> : <button type="button" disabled={busy} onClick={() => show("clear")}>Remove sample data</button>}</div>
    </section>
  </div>;
}
