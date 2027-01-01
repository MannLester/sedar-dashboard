"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { advanceRequisition, loadRequisitions, type Requisition } from "@/app/requisition-actions";
import { requestStep, requestTitle, type RequestStep } from "@/lib/captain-requests";
import type { Words } from "@/lib/captain-today";
import { requestsChanged } from "@/lib/inventory-alerts";
import { requestUrl } from "@/lib/linked-pages";
import { onForm } from "@/lib/material-request";
import { turnNames } from "@/lib/signing";
import { mayEdit, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { CaptainDelivery } from "./captain-delivery";
import { CaptainRepairForm, CaptainSupplyForm } from "./captain-request-forms";
import { BackLink, Problem, type Say } from "./captain-parts";
import { JobRequisitionPaper } from "./job-requisition-form";
import { MaterialRequisitionForm } from "./material-requisition-form";
import { ShellIcon } from "./shell-icon";
import { useWords } from "./use-language";
import today from "./captain-today.module.css";
import styles from "./captain-forms.module.css";

/** A list that was already on its way must not undo a tick that was saved after it. */
const newest = (fresh: Requisition[], old: Requisition[] | null) => fresh.map((row) => { const kept = old?.find((item) => item.id === row.id); return row.status === "Approved" && kept && (kept.status === "Completed" || (kept.data.delivery?.version || 0) > (row.data.delivery?.version || 0)) ? kept : row; });
/** Requests for the tugboat's own account: ask for something, see where it is, say when it arrived. */
export function CaptainRequests({ boat }: { boat: number }) {
  const access = useAccess();
  const say: Say = useWords();
  const params = useSearchParams(), router = useRouter();
  const opened = Number(params.get("request")) || 0;
  const home = vesselPath(access, boat, "requisitions");
  const canEdit = mayEdit(access, "vessel-requisitions");
  const [rows, setRows] = useState<Requisition[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      loadRequisitions(boat).then((fresh) => { if (active) { setRows((old) => newest(fresh, old)); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [boat, opened]);
  const date = (value: string) => new Date(value).toLocaleDateString(say(["en-GB", "fil-PH"]), { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });
  const offline = failed && <Problem>{say(["No connection. This may be old.", "Walang koneksyon. Maaaring luma na ito."])}</Problem>;
  const loading = !rows && !failed && <p role="status">{say(["Loading…", "Naglo-load…"])}</p>;

  if (opened) {
    const row = rows?.find((item) => item.id === opened);
    if (params.has("fix") && row?.data.returned) {
      const form = { boat, onSent: () => {}, revise: { row, onDone: (fresh: Requisition[]) => { setRows(fresh); requestsChanged(); router.replace(`${requestUrl(access, boat, row.kind, row.id)}&sent=1`); } } }, key = `${row.id}-${row.data.round || 0}`;
      return row.data.jobForm ? <CaptainRepairForm key={key} {...form} /> : <CaptainSupplyForm key={key} prefill={[]} {...form} />;
    }
    return <div className={`${today.page} ${styles.narrow}`}>
      <div className={styles.noPrint}><BackLink href={params.has("form") ? requestUrl(access, boat, row?.kind || "SR", opened) : home}>{params.has("form") ? say(["Back to the request", "Bumalik sa hiling"]) : say(["Back to Requests", "Bumalik sa mga hiling"])}</BackLink></div>
      {offline}{loading}
      {rows && !row && <p className={styles.lead}>{say(["This request is no longer here.", "Wala na rito ang hiling na ito."])}</p>}
      {row && (params.has("form") && onForm(row)
        ? <><button type="button" className={`${styles.secondary} ${styles.noPrint}`} onClick={() => window.print()}>{say(["Print", "I-print"])}</button><div className={styles.paper}>{row.data.jobForm ? <JobRequisitionPaper row={row} /> : <MaterialRequisitionForm key={row.id} boat={boat} saved={row.data} />}</div></>
        : <RequestPage key={row.id} {...{ row, boat, canEdit, say, date }} sent={params.has("sent")} onChange={(fresh) => { setRows(fresh); requestsChanged(); }} />)}
    </div>;
  }
  const groups: { id: RequestStep; title: Words }[] = [
    { id: "fix", title: ["Sent back to you", "Ibinalik sa iyo"] }, { id: "draft", title: ["Not sent yet", "Hindi pa naipapadala"] }, { id: "open", title: ["Approved", "Aprubado na"] },
    { id: "waiting", title: ["Waiting for the office", "Hinihintay ang opisina"] }, { id: "done", title: ["Finished", "Tapos na"] },
  ];
  return <div className={today.page}>
    <h1>{say(["Requests", "Mga hiling"])}</h1>
    {canEdit && <div className={styles.ask}><Link className={styles.primary} href={`${home}/new?type=SR`}>{say(["Ask for supplies", "Humiling ng suplay"])}</Link><Link className={styles.primary} href={`${home}/new?type=SJR`}>{say(["Ask for a repair", "Humiling ng pagkumpuni"])}</Link></div>}
    {offline}{loading}
    {rows && !rows.length && <p className={styles.lead}>{say(["No requests yet.", "Wala pang hiling."])}</p>}
    {rows && groups.map(({ id, title }) => {
      const mine = rows.filter((row) => requestStep(row).step === id);
      return mine.length > 0 && <section key={id} className={today.tasks} data-fine={id !== "draft" && id !== "fix" || undefined}><h2>{say(title)} ({mine.length})</h2><ul>{mine.map((row) => <li key={row.id}>
        <ShellIcon name={row.kind === "SJR" ? "maintenance" : "inventory"} /><div><strong>{requestTitle(row)}</strong><span>{say(requestStep(row).words)} {row.kind}-{row.id} · {date(row.created_at)}</span></div>
        <Link href={requestUrl(access, boat, row.kind, row.id)} aria-label={`${say(id === "fix" ? ["Fix", "Itama"] : ["Look", "Tingnan"])}: ${requestTitle(row)}`}>{say(id === "fix" ? ["Fix", "Itama"] : id === "draft" ? ["Finish", "Tapusin"] : ["Look", "Tingnan"])}</Link>
      </li>)}</ul></section>;
    })}
  </div>;
}

function RequestPage({ row, boat, canEdit, say, date, sent, onChange }: { row: Requisition; boat: number; canEdit: boolean; say: Say; date: (value: string) => string; sent: boolean; onChange: (rows: Requisition[]) => void }) {
  const access = useAccess(), checking = !!row.data.materialForm && row.status === "Approved";
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const { step, words, confirm } = requestStep(row), repair = row.kind === "SJR", material = !!row.data.materialForm;
  const run = async (action: () => Promise<Requisition[]>) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { onChange(await action()); setAsking(false); }
    catch { setProblem(say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."])); }
    finally { setBusy(false); }
  };
  const steps: { words: Words; at?: string | null; done: boolean }[] = [
    { words: ["Sent to the office", "Naipadala sa opisina"], at: step === "draft" ? null : row.data.returns?.at(-1)?.resentAt || row.created_at, done: step !== "draft" },
    ...(material ? [
      { words: ["The office received it", "Natanggap ng opisina"] as Words, at: row.data.materialReceipt?.at, done: !!row.data.materialReceipt },
      { words: ["The office verified it", "Na-verify ng opisina"] as Words, at: row.data.materialVerification?.at, done: !!row.data.materialVerification },
    ] : []),
    ...(row.data.jobForm ? [
      { words: ["The office received it", "Natanggap ng opisina"] as Words, at: row.data.jobReceipt?.at, done: !!row.data.jobReceipt },
      { words: ["Technical verified it", "Na-verify ng technical"] as Words, at: row.data.jobVerification?.at, done: !!row.data.jobVerification },
      { words: ["The supervisor noted it", "Nabasa ng supervisor"] as Words, at: row.data.jobNote?.at, done: !!row.data.jobNote },
    ] : []),
    { words: ["The office approved it", "Inaprubahan ng opisina"], at: row.approved_at, done: !!row.approved_at },
    { words: repair ? ["The repair is finished", "Tapos na ang pagkumpuni"] : ["The items arrived", "Dumating na ang mga hiniling"], at: row.completed_at, done: step === "done" },
    ...(row.data.stock?.lines?.some((line) => line.supply || line.direct) ? [{ words: ["Added to your boat’s inventory", "Naidagdag sa imbentaryo ng bangka"] as Words, at: row.data.stock.at, done: true }] : []),
  ];
  return <>
    {sent && step === "waiting" && <p role="status" className={styles.saved}>{say(["Sent", "Naipadala na"])}<small>{say(["The office can see your request now.", "Makikita na ng opisina ang hiling mo."])}</small></p>}
    <div><h1>{requestTitle(row)}</h1><p className={styles.lead}>{say(repair ? ["Repair request", "Hiling na pagkumpuni"] : ["Supply request", "Hiling na suplay"])} {row.kind}-{row.id}</p></div>
    {step === "fix" && row.data.returned && <section className={styles.card}>
      <h2>{say(["The office sent this back", "Ibinalik ito ng opisina"])}</h2>
      <div className={styles.issue}><strong>{row.data.returned.note}</strong><p>{[row.data.returned.name, row.data.returned.role].filter(Boolean).join(", ")}</p></div>
      {canEdit && <Link className={styles.primary} href={`${requestUrl(access, boat, row.kind, row.id)}&fix=1`}>{say(["Fix this request", "Itama ang hiling na ito"])}</Link>}
    </section>}
    <section className={styles.card}>
      <h2>{say(words)}</h2>
      {step === "waiting" && row.turn && <p className={styles.lead}>{row.turn.people.length ? say([`Next to sign: ${turnNames(row.turn)}`, `Susunod na pipirma: ${turnNames(row.turn)}`]) : say(["The office still has to choose who signs next.", "Pipiliin pa ng opisina kung sino ang susunod na pipirma."])}</p>}
      <ol className={styles.progress}>{steps.map((item) => <li key={item.words[0]} data-done={item.done || undefined}>{say(item.words)}{item.at && <small>{date(item.at)}</small>}</li>)}</ol>
      {row.data.jobPlan?.doneBy && <p className={styles.lead}>{say(["Who will do it", "Sino ang gagawa"])}: <strong>{row.data.jobPlan.doneBy}</strong></p>}
      {row.data.jobPlan?.releaseDate && <p className={styles.lead}>{say(["Expected to be finished", "Inaasahang matapos"])}: <strong>{date(row.data.jobPlan.releaseDate)}</strong></p>}
      <Problem>{problem}</Problem>
      {canEdit && step === "draft" && <button type="button" className={styles.primary} disabled={busy} onClick={() => void run(() => advanceRequisition(boat, row.id, "Pending Approval"))}>{busy ? say(["Sending…", "Ipinapadala…"]) : say(["Send to the office", "Ipadala sa opisina"])}</button>}
      {canEdit && confirm && !asking && <button type="button" className={styles.primary} onClick={() => setAsking(true)}>{say(confirm)}</button>}
      {canEdit && confirm && asking && <div className={styles.item} role="group" aria-label={say(["Are you sure?", "Sigurado ka ba?"])}>
        <h3>{say(["Are you sure?", "Sigurado ka ba?"])}</h3><p>{say(repair ? ["This tells the office the repair is finished. It cannot be undone here.", "Sasabihin nito sa opisina na tapos na ang pagkumpuni. Hindi na ito mababawi rito."] : ["This tells the office everything on the list is onboard. It cannot be undone here.", "Sasabihin nito sa opisina na nasa bangka na ang lahat ng nasa listahan. Hindi na ito mababawi rito."])}</p>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void run(() => advanceRequisition(boat, row.id, "Completed"))}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Yes, I am sure", "Oo, sigurado ako"])}</button>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => setAsking(false)}>{say(["Not yet", "Hindi pa"])}</button>
      </div>}
    </section>
    {checking && <CaptainDelivery {...{ row, boat, canEdit, say, onChange }} />}
    {!(checking) && <section className={styles.card}>
      <h2>{say(repair ? ["What needs repair", "Ano ang kukumpunihin"] : ["What was asked for", "Ano ang hiniling"])}</h2>
      <ul className={styles.lines}>{repair ? row.data.jobForm ? <li>{row.data.title}</li> : (row.data.scope || []).map((line, index) => <li key={index}>{line.description}</li>)
        : (row.data.items || []).map((item, index) => <li key={index}><span>{item.name}{item.remarks && <small>{item.remarks}</small>}{row.data.delivery?.items[index]?.reply && <small>{say(["Not delivered", "Hindi naihatid"])}: {row.data.delivery.items[index].reply!.note}</small>}</span><strong>{item.quantity.toLocaleString()} {item.unit}{row.data.delivery?.items[index]?.photo && <a className={styles.sub} href={`/api/requisition-files?id=${encodeURIComponent(row.data.delivery.items[index].photo!)}`} target="_blank" rel="noreferrer">{say(["See photo", "Tingnan ang larawan"])}</a>}</strong></li>)}</ul>
      {repair && row.data.justification && <p className={styles.lead}>{row.data.justification}</p>}
      {!!row.data.attachments?.length && <div>{row.data.attachments.map((file, index) => <a key={file.id} className={styles.back} href={`/api/requisition-files?id=${encodeURIComponent(file.id)}`} target="_blank" rel="noreferrer">{say([`Open photo ${index + 1}`, `Buksan ang larawan ${index + 1}`])}</a>)}</div>}
    </section>}
    {onForm(row) && step !== "draft" && <Link className={styles.secondary} href={`${requestUrl(access, boat, row.kind, row.id)}&form=1`}>{say(["See or print the official form", "Tingnan o i-print ang opisyal na form"])}</Link>}
  </>;
}
