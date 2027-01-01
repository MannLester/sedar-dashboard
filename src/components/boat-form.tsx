"use client";
import { useState } from "react";
import { saveBoat } from "@/app/boat-actions";
import { boatDetailFields, boatStatuses, setBoats, type Boat, type BoatDetails, type BoatStatus } from "@/lib/boats";
import styles from "./boat-admin.module.css";

/** A boat's status, place and particulars. Blank particulars keep showing the sample value. */
export function BoatForm({ boat, onSaved, onCancel }: { boat: Boat; onSaved: (boats: Boat[]) => void; onCancel: () => void }) {
  const [status, setStatus] = useState<BoatStatus>(boat.status), [details, setDetails] = useState<BoatDetails>(boat.details), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setProblem("");
    try {
      const result = await saveBoat(boat.number, status, details);
      if (result.error !== undefined) setProblem(result.error); else { setBoats(result.boats); onSaved(result.boats); }
    } catch { setProblem("Not saved. Check the connection and try again."); }
    setBusy(false);
  }
  return <form className={styles.form} onSubmit={save}>
    <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as BoatStatus)}>{boatStatuses.map((name) => <option key={name}>{name}</option>)}</select></label>
    {[["location", "Where it is now"] as const, ...boatDetailFields].map(([key, label]) => <label key={key}>{label}<input maxLength={120} value={details[key] || ""} onChange={(event) => setDetails((old) => ({ ...old, [key]: event.target.value }))} /></label>)}
    {problem && <p role="alert" className={styles.problem}>{problem}</p>}
    <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
