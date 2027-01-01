"use client";
import { useState } from "react";
import { logDispatch, moveJob, type JobSaved } from "@/app/dispatch-actions";
import type { FleetRow } from "@/app/fleet-actions";
import { boatDetails, boats, boatStatus, setBoats } from "@/lib/boats";
import type { Words } from "@/lib/captain-today";
import { boatJobs, manilaNow, type DispatchRecord } from "@/lib/dispatch";
import type { RecordItem } from "@/lib/mock";
import { mayDispatch, mayReportJob } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { Choices, Problem } from "./captain-parts";
import styles from "./boat-jobs.module.css";

type Say = (words: Words) => string;
type Props = { boat: number; records: RecordItem[]; onRows: (rows: FleetRow[]) => void; say?: Say };
const english: Say = ([en]) => en;
const when = (say: Say, value?: string) => value ? new Date(`${value}:00+08:00`).toLocaleString(say(["en-GB", "fil-PH"]), { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "";

function useSave(onRows: Props["onRows"], say: Say) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const run = async (action: () => Promise<JobSaved>, after: () => void) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { const result = await action(); if (result.error !== undefined) setProblem(result.error); else { setBoats(result.boats); onRows(result.rows); after(); } }
    catch { setProblem(say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."])); }
    setBusy(false);
  };
  return { busy, problem, setProblem, run };
}

/** The job a boat is on, the ones planned next and the latest finished ones. The boat's own account sees the same, with its own buttons. */
export function BoatJobs({ boat, records, onRows, say = english }: Props) {
  const access = useAccess(), office = mayDispatch(access), report = office || mayReportJob(access, boat);
  const { running, planned, finished } = boatJobs(records, boat), { busy, problem, setProblem, run } = useSave(onRows, say);
  const [open, setOpen] = useState(""), [place, setPlace] = useState("");
  const show = (id: string, where = "") => { setOpen(id); setPlace(where); setProblem(""); };
  const move = (job: DispatchRecord, step: "start" | "finish" | "cancel") => run(() => moveJob(boat, job.id, step, place), () => show(""));
  const about = (job: DispatchRecord) => <><span>{say(["To", "Papunta sa"])} {job.dispatch.destination}{job.dispatch.customer && ` · ${job.dispatch.customer}`}</span>{job.detail && <span>{job.detail}</span>}</>;
  const sample = (job: DispatchRecord) => job.sample && ` (${say(["sample", "halimbawa"])})`;
  if (access.assignedVessel && !running && !planned.length) return null;
  return <section className={styles.jobs} data-plain={access.assignedVessel || undefined} aria-label={say(["Jobs", "Mga trabaho"])}>
    <h2>{running ? say(["On a job now", "Nasa trabaho ngayon"]) : planned.length ? say(["Next job", "Susunod na trabaho"]) : "Jobs"}</h2>
    {running && <div className={styles.job} data-running>
      <div><strong>{running.name}{sample(running)}</strong>{about(running)}<span>{say(["Started", "Nagsimula"])} {when(say, running.dispatch.started)}</span></div>
      {report && open !== `finish-${running.id}` && <button type="button" className={styles.primary} onClick={() => show(`finish-${running.id}`, running.dispatch.destination)}>{say(["Job finished", "Tapos na ang trabaho"])}</button>}
      {open === `finish-${running.id}` && <form onSubmit={(event) => { event.preventDefault(); void move(running, "finish"); }}><label>{say(["Where is the boat now?", "Nasaan na ang bangka?"])}<input required maxLength={120} list={`places-${boat}`} value={place} onChange={(event) => setPlace(event.target.value)} /></label>
        <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save: job finished", "I-save: tapos na"])}</button><button type="button" disabled={busy} onClick={() => show("")}>{say(["Not yet", "Hindi pa"])}</button></div></form>}
    </div>}
    {!running && !access.assignedVessel && boatStatus(boat) === "On a job" && <p>This boat is marked “On a job”, but no job was logged.</p>}
    {!running && !planned.length && boatStatus(boat) !== "On a job" && <p>No job right now.</p>}
    {planned.map((job, index) => <div key={job.id} className={styles.job}>
      <div>{(running || index > 0) && <small>{say(["Planned", "Nakaplano"])}</small>}<strong>{job.name}{sample(job)}</strong>{about(job)}<span>{say(["Planned for", "Nakatakda sa"])} {when(say, job.dispatch.planned)}</span></div>
      {open === `cancel-${job.id}` ? <div className={styles.buttons}><span>Cancel this job?</span><button type="button" disabled={busy} onClick={() => void move(job, "cancel")}>{busy ? "Saving…" : "Yes, cancel it"}</button><button type="button" disabled={busy} onClick={() => show("")}>Keep it</button></div>
        : <div className={styles.buttons}>{report && !running && <button type="button" className={styles.primary} disabled={busy} onClick={() => void move(job, "start")}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Start this job", "Simulan ang trabaho"])}</button>}{office && <button type="button" disabled={busy} onClick={() => show(`cancel-${job.id}`)}>Cancel job</button>}</div>}
    </div>)}
    <Problem>{problem}</Problem>
    {!access.assignedVessel && finished.length > 0 && <details><summary>Finished jobs ({finished.length})</summary><ul>{finished.slice(0, 20).map((job) => <li key={job.id}><strong>{job.name}{sample(job)}</strong>{about(job)}<span>{when(say, job.dispatch.started)} to {when(say, job.dispatch.finished)}</span></li>)}</ul></details>}
    <Places boat={boat} records={records} />
  </section>;
}
/** Places already used, so the same port is not typed in different ways. */
function Places({ boat, records }: { boat: number; records: RecordItem[] }) {
  const places = [...new Set([...boats.map((item) => boatDetails(item).location), ...records.flatMap((record) => record.dispatch ? [record.dispatch.destination, record.dispatch.endedAt || ""] : [])])].filter(Boolean).slice(0, 40);
  return <datalist id={`places-${boat}`}>{places.map((name) => <option key={name} value={name} />)}</datalist>;
}

/** The office sends a boat to a job now, or writes down one that is planned. */
export function DispatchForm({ boat, onRows, onDone, onCancel }: { boat: number; onRows: Props["onRows"]; onDone: (now: boolean) => void; onCancel: () => void }) {
  const { busy, problem, setProblem, run } = useSave(onRows, english);
  const [value, setValue] = useState(() => ({ job: "", destination: "", customer: "", notes: "", when: manilaNow() })), [start, setStart] = useState("now");
  const field = (key: keyof typeof value) => ({ value: value[key], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setValue((old) => ({ ...old, [key]: event.target.value })); setProblem(""); } });
  return <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void run(() => logDispatch(boat, { ...value, now: start === "now" }), () => onDone(start === "now")); }}>
    <label>What is the job?<input required maxLength={200} placeholder="Harbor assist, MV Ocean Star" {...field("job")} /></label>
    <label>Where is the boat going?<input required maxLength={120} list={`places-${boat}`} {...field("destination")} /></label>
    <label>Customer (optional)<input maxLength={120} {...field("customer")} /></label>
    <Choices label="Has it started?" value={start} onChange={(next) => { setStart(next); setValue((old) => ({ ...old, when: next === "now" ? manilaNow() : "" })); setProblem(""); }} options={[{ value: "now", label: "Started already" }, { value: "later", label: "Planned for later" }]} />
    <label>{start === "now" ? "Started" : "Planned start"}<input type="datetime-local" required {...field("when")} /></label>
    <label>Notes (optional)<textarea rows={2} maxLength={1000} {...field("notes")} /></label>
    <p>{start === "now" ? `Sedar ${boat} will change to “On a job”, and the captain sees this on the Today page.` : "The status changes when the office or the captain presses “Start this job”."}</p>
    <Problem>{problem}</Problem>
    <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : start === "now" ? "Send the boat" : "Save planned job"}</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
