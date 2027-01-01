"use client";
/* eslint-disable @next/next/no-img-element -- supporting photos come from a private route */
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createRequisition, resendRequest, type Requisition, type RequisitionData } from "@/app/requisition-actions";
import { jobProblem, jobSignatures, signatureComplete, type RequestSignature } from "@/lib/material-request";
import { mayEdit, vesselPath } from "@/lib/permissions";
import { uploadSupport } from "@/lib/request-files";
import { useAccess } from "./access-provider";
import { RequestSignaturePad } from "./material-requisition-form";
import { useClearWhenLeft } from "./use-clear-when-left";
import paper from "./material-requisition-form.module.css";
import styles from "./job-requisition-form.module.css";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const day = (value?: string) => value ? new Date(value.length === 10 ? `${value}T12:00:00+08:00` : value).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" }) : "";
export const jobSystems = ["Main Engines", "Twin Z-Drive", "Towing Winch", "Hull & Rudder", "Safety & Fire", "Other"];
const fileUrl = (id: string) => `/api/requisition-files?id=${encodeURIComponent(id)}`;
const isPdf = (name: string) => /\.pdf$/i.test(name);

/** Photos of the job, as the "Drawing / Picture" box shows them. A PDF is opened instead. */
export function JobPictures({ files }: { files?: { id: string; name: string }[] }) {
  return files?.length ? <ul className={styles.pictures}>{files.map((file, index) => <li key={file.id}><a href={fileUrl(file.id)} target="_blank" rel="noreferrer">{isPdf(file.name) ? file.name : <img src={fileUrl(file.id)} alt={`Photo ${index + 1}`} />}</a></li>)}</ul> : null;
}
const Header = ({ control }: { control: string }) => <>
  <div className={paper.formHeader}><strong>SMS-C</strong><div><strong>SEDAR TUG SERVICES CORP.</strong><p>Batangas, Philippines</p><b>SAFETY MANAGEMENT SYSTEM PART C<br />CHECKLIST &amp; FORMS</b></div><div>Rev. No: 3 - 11/24<br />Eff. Date: 04 Nov. 2024<br />Form No: SM-024</div></div>
  <p className={styles.control}>Control no. <strong>{control}</strong></p>
  <h2>SHIP JOB REQUISITION FORM</h2>
</>;

/** Form SM-024 filled in from a saved request, ready to read or print. */
export function JobRequisitionPaper({ row }: { row: Requisition }) {
  const { data } = row, form = data.jobForm!, plan = data.jobPlan;
  const line = (label: string, value?: string) => <div><dt>{label}</dt><dd>{value || "\u00a0"}</dd></div>;
  const sign = (label: string, under: string, name?: string, signature?: RequestSignature, at?: string) => <div><strong>{label}</strong>
    {signature ? <><RequestSignaturePad signature={signature} disabled label={`${label} signature`} /><p>{name}</p></> : <div className={styles.blank} />}<small>{under}</small><p>Date: {day(at)}</p></div>;
  const under = ["Printed Name and Signature", "Technical Personnel", "Supervisor / Dept. Head", "President"];
  const office = jobSignatures.map(({ key, label }, index) => { const given = data[key]; return sign(key === "jobReceipt" ? "Requisition Rec’d by" : label, under[index], given && [given.name || given.actor, given.role].filter(Boolean).join(", "), given?.signature, given?.at); });
  return <section className={`${paper.page} ${styles.sheet}`} aria-label="Ship Job Requisition Form"><div className={paper.paper}>
    <Header control={`SJR-${new Date(row.created_at).getFullYear()}-${String(row.id).padStart(3, "0")}`} />
    <dl className={styles.lines}>{line("Name of Ship", `M/TUG Sedar ${row.boat}`)}{line("Date Requested", day(form.requestDate))}{line("Job to be accomplished by", plan?.doneBy || form.suggested)}{line("Location", form.location)}{line("Department", form.department)}</dl>
    <dl className={`${styles.lines} ${styles.wide}`}>{line("Description of Problems", jobProblem(data))}</dl>
    <div className={styles.boxes}><div><strong>Work Specification</strong><p>{form.workSpec}</p></div><div><strong>Drawing / Picture</strong><JobPictures files={data.attachments} /></div></div>
    <dl className={`${styles.lines} ${styles.wide}`}>{line("Remarks", form.remarks)}</dl>
    <div className={styles.signatures}>
      {sign("Requested by", "Printed Name and Signature", form.requesterName, form.signature, form.requestDate)}{office[1]}{office[2]}{office[3]}{office[0]}
      <div><strong>Tentative Date of Release/Delivery</strong><div className={styles.release}>{day(plan?.releaseDate)}</div></div>
    </div>
  </div></section>;
}

/** The office fills in the same form on screen. The captain answers plain questions instead. */
export function JobRequisitionForm({ boat, onSent, revise }: { boat: number; onSent?: () => void; revise?: { row: Requisition; onDone: (rows: Requisition[]) => void; onCancel: () => void } }) {
  const access = useAccess(), router = useRouter(), finish = useClearWhenLeft(onSent);
  const old = revise?.row.data, form = old?.jobForm;
  const [value, setValue] = useState({ doneBy: form?.suggested || "", location: form?.location || "", department: form?.department || "", problem: old ? jobProblem(old) : "", workSpec: form?.workSpec || "", remarks: form?.remarks || "", name: form?.requesterName || "", system: old?.system || "", priority: old?.priority || "", needed: old?.targetDate || "" });
  const [kept, setKept] = useState(old?.attachments || []), [files, setFiles] = useState<File[]>([]);
  const [signature, setSignature] = useState<RequestSignature>([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const editable = mayEdit(access, "vessel-maintenance") && access.id !== "local-demo";
  const field = (key: keyof typeof value) => ({ value: value[key], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { setValue((all) => ({ ...all, [key]: event.target.value })); setError(""); } });
  const addFiles = (incoming: File[]) => {
    if (kept.length + files.length + incoming.length > 5 || incoming.some((file) => file.size > 5000000)) return setError("Choose up to five files, each no larger than 5 MB.");
    setFiles((all) => [...all, ...incoming]); setError("");
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !editable) return;
    if (!signatureComplete(signature)) return setError("Sign in the Requested by box first.");
    setBusy(true); setError("");
    const problem = value.problem.trim(), text = (input: string) => input.trim() || undefined;
    try {
      const attachments = [...kept];
      for (const file of files) attachments.push(await uploadSupport(boat, file));
      const data: RequisitionData = { title: problem.split("\n")[0].slice(0, 250), justification: problem, system: value.system, priority: value.priority, targetDate: value.needed, attachments,
        jobForm: { requestDate: today(), department: value.department.trim(), location: value.location.trim(), workSpec: text(value.workSpec), remarks: text(value.remarks), suggested: text(value.doneBy), requesterName: value.name.trim(), requestedBy: access.email, signature } };
      if (revise) return revise.onDone(await resendRequest(boat, revise.row.id, data));
      await createRequisition(boat, "SJR", data);
      finish(); router.push(`${vesselPath(access, boat, "requisitions")}?created=submitted&type=SJR`);
    } catch { setError("Not sent. Check the connection and try again."); setBusy(false); }
  }
  return <section className={paper.page} aria-label="New ship job requisition">
    {!revise && <><p className={paper.eyebrow}>VESSEL OPERATIONS / REPAIR REQUEST</p><h1>Ship Job Requisition Form</h1></>}
    {!editable && <p role="status" className={paper.error}>This account can only look at repair requests.</p>}
    <form onSubmit={submit}><fieldset disabled={busy || !editable} className={`${paper.fields} ${styles.edit}`}><div className={paper.paper}>
      <Header control={revise ? `SJR-${revise.row.id}` : "Given when sent"} />
      <div className={styles.grid}>
        <label>Name of Ship<input readOnly value={`M/TUG Sedar ${boat}`} /></label><label>Date Requested<input readOnly value={day(today())} /></label>
        <label>Job to be accomplished by (optional)<input maxLength={250} placeholder="Contractor or crew, if known" {...field("doneBy")} /></label><label>Location<input required maxLength={250} {...field("location")} /></label>
        <label>Department<input required maxLength={250} list="job-departments" {...field("department")} /><datalist id="job-departments"><option value="Engine" /><option value="Deck" /></datalist></label>
        <label>Part of the boat<select required {...field("system")}><option value="">Choose one</option>{[...new Set([...jobSystems, ...(value.system ? [value.system] : [])])].map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>How urgent?<select required {...field("priority")}><option value="">Choose one</option><option>Urgent</option><option value="Routine">It can wait</option><option value="Drydock">Next drydock</option></select></label><label>Needed by<input type="date" required min={revise ? undefined : today()} {...field("needed")} /></label>
        <label className={styles.full}>Description of Problems<textarea required rows={3} maxLength={2000} {...field("problem")} /></label>
        <label>Work Specification (optional)<textarea rows={8} maxLength={4000} {...field("workSpec")} /></label>
        <div className={styles.drawing}><strong>Drawing / Picture (optional)</strong><label className={styles.upload}>Add photos or a PDF<input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { addFiles(Array.from(event.target.files || [])); event.target.value = ""; }} /></label>
          <ul>{kept.map((file) => <li key={file.id}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setKept((all) => all.filter((item) => item !== file))}>Remove</button></li>)}{files.map((file, index) => <li key={`${file.name}-${index}`}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((all) => all.filter((item) => item !== file))}>Remove</button></li>)}</ul></div>
        <label className={styles.full}>Remarks (optional)<textarea rows={2} maxLength={2000} {...field("remarks")} /></label>
        <label>Requested by (printed name)<input required maxLength={250} {...field("name")} /></label>
        <div className={styles.drawing}><strong>Signature</strong><RequestSignaturePad signature={signature} onChange={(next) => { setSignature(next); setError(""); }} disabled={busy || !editable} label="Requested by signature" /><button type="button" onClick={() => setSignature([])}>Clear signature</button></div>
      </div>
    </div></fieldset>
      {error && <p role="alert" className={paper.error}>{error}</p>}
      <div className={paper.actions}>{revise ? <button type="button" className={styles.cancel} disabled={busy} onClick={revise.onCancel}>Cancel</button> : <Link href={`${vesselPath(access, boat, "requisitions")}?type=SJR`}>Cancel</Link>}{editable && <button type="submit" disabled={busy}>{busy ? "Sending…" : revise ? "Send again" : "Send for signatures"}</button>}</div>
    </form>
  </section>;
}
