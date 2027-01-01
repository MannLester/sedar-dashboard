"use client";
import { useState } from "react";
import { completeMaterialRequest, reportDeliveryProblems, saveDeliveredItem, type DeliveryChange, type Requisition } from "@/app/requisition-actions";
import { shrinkPhoto } from "@/lib/attachments";
import type { Words } from "@/lib/captain-today";
import { checkedCount, deliveryComplete, itemState, problemTypes, problemValid, readyToReport, stillToCome, type ProblemType } from "@/lib/material-request";
import { Amount, Choices, Problem, type Say } from "./captain-parts";
import styles from "./captain-forms.module.css";

const problemWords: Record<ProblemType, Words> = { missing: ["Missing", "Hindi dumating"], count: ["Wrong count", "Mali ang bilang"], broken: ["Broken", "Sira"], wrong: ["Wrong item", "Maling item"] };
const photoUrl = (id: string) => `/api/requisition-files?id=${encodeURIComponent(id)}`;
type Draft = { index: number; type: ProblemType | ""; count: string; note: string };

/**
 * The captain checks each item that came: a tick and a photo, or a problem with a note.
 * One button appears once everything is checked: finish the request, or send the problems to the office.
 */
export function CaptainDelivery({ row, boat, canEdit, say, onChange }: { row: Requisition; boat: number; canEdit: boolean; say: Say; onChange: (rows: Requisition[]) => void }) {
  const [busy, setBusy] = useState<{ index: number; photo?: boolean; received?: boolean } | null>(null), [problem, setProblem] = useState<{ index: number; text: string } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const items = row.data.items || [], checked = checkedCount(row), states = items.map((_, index) => itemState(row, index));
  const waiting = states.includes("reported"), closed = states.includes("closed");
  const again = say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."]);
  const run = async (next: NonNullable<typeof busy>, action: () => Promise<Requisition[]>, failed = again) => {
    if (busy) return;
    setBusy(next); setProblem(null);
    try { onChange(await action()); return true; }
    catch { setProblem({ index: next.index, text: failed }); }
    finally { setBusy(null); }
  };
  const save = (index: number, change: DeliveryChange) => saveDeliveredItem(boat, row.id, index, change);
  const addPhoto = (index: number, file: File) => run({ index, photo: true }, async () => {
    const form = new FormData();
    form.set("boat", String(boat)); form.set("kind", "SR"); form.set("purpose", "delivery"); form.set("file", await shrinkPhoto(file));
    const response = await fetch("/api/requisition-files", { method: "POST", body: form });
    if (!response.ok) throw new Error("Photo not uploaded.");
    return save(index, { photo: (await response.json()).id });
  }, say(["The photo was not saved. Use a clear photo and try again.", "Hindi na-save ang larawan. Gumamit ng malinaw na larawan at subukang muli."]));
  const saveProblem = async (index: number) => {
    if (!draft) return;
    const quantity = stillToCome(row, index);
    const fail = (words: Words) => setProblem({ index, text: say(words) });
    if (!draft.type) return fail(["Choose what is wrong.", "Piliin kung ano ang problema."]);
    if (draft.type === "count" && (!draft.count.trim() || !(Number(draft.count) > 0))) return fail(["Enter how many came. If none came, choose Missing.", "Ilagay kung ilan ang dumating. Kung wala, piliin ang Hindi dumating."]);
    if (draft.type === "count" && Number(draft.count) === quantity) return fail(["That is the right number. Check the count again.", "Iyan ang tamang bilang. Bilangin muli."]);
    if (!draft.note.trim()) return fail(["Write a short note for the office.", "Sumulat ng maikling paliwanag para sa opisina."]);
    const value = { type: draft.type, note: draft.note.trim(), ...(draft.type === "count" ? { count: Number(draft.count) } : {}) };
    if (problemValid(value, quantity) && await run({ index }, () => save(index, { problem: value }))) setDraft(null);
  };

  return <section className={styles.card}>
    <div><h2>{say(["Check the delivery", "Suriin ang dumating"])}</h2><p className={styles.lead}>{say(["Tick each item when it is onboard, and add a photo of it. If something is wrong, tell the office.", "Lagyan ng tsek at larawan ang bawat item na nasa bangka na. Kung may mali, sabihin sa opisina."])}</p></div>
    <p role="status" className={styles.after}>{say([`${checked} of ${items.length} checked`, `${checked} sa ${items.length} ang nasuri`])}</p>
    {items.map((item, index) => {
      const due = stillToCome(row, index), saved = row.data.delivery?.items[index], state = states[index], mine = busy?.index === index, photo = saved?.photo;
      const ticked = mine && busy.received !== undefined ? busy.received : !!saved?.received, writing = draft?.index === index, issue = saved?.problem;
      const last = saved?.past?.at(-1), locked = state === "reported" || state === "closed", needsPhoto = !(writing ? draft.type === "missing" : issue?.type === "missing");
      const photoWords: Words = photo ? ["Change the photo", "Palitan ang larawan"] : ["Add a photo", "Maglagay ng larawan"];
      return <div key={index} className={styles.item} role="group" aria-label={item.name} data-done={state === "arrived" || state === "closed" || undefined} data-problem={state === "problem" || state === "reported" || undefined}>
        <div><h3>{item.name}</h3><p>{due !== item.quantity && !locked ? say([`${due.toLocaleString()} more ${item.unit} to come, of ${item.quantity.toLocaleString()}`, `${due.toLocaleString()} ${item.unit} pa ang darating, sa ${item.quantity.toLocaleString()}`]) : `${item.quantity.toLocaleString()} ${item.unit}`}</p></div>
        {last && !locked && <p className={styles.office}><strong>{say(["The office will send this again.", "Ipapadala itong muli ng opisina."])}</strong> {last.reply.note} {say(["Check it again when it arrives.", "Suriin muli pagdating."])}</p>}
        {!locked && !writing && !issue && <label className={styles.tick}><input type="checkbox" checked={ticked} disabled={!canEdit || !!busy} onChange={(event) => { const received = event.target.checked; void run({ index, received }, () => save(index, { received })); }} /><span>{say(["This item has arrived", "Dumating na ang item na ito"])}</span></label>}
        {issue && !writing && <div className={styles.issue}><strong>{say(problemWords[issue.type])}{issue.type === "count" && ` (${say([`${issue.count} of ${due} came`, `${issue.count} sa ${due} ang dumating`])})`}</strong><p>{issue.note}</p></div>}
        {writing && <div className={styles.report}>
          <Choices label={say(["What is wrong?", "Ano ang problema?"])} options={problemTypes.map((value) => ({ value, label: say(problemWords[value]) }))} value={draft.type} onChange={(type) => { setDraft({ ...draft, type: type as ProblemType }); setProblem(null); }} />
          {draft.type === "count" && <Amount id={`came-${index}`} label={say([`How many came? There should be ${due}.`, `Ilan ang dumating? Dapat ay ${due}.`])} value={draft.count} say={say} onChange={(count) => { setDraft({ ...draft, count }); setProblem(null); }} />}
          <div className={styles.field}><label htmlFor={`note-${index}`}>{say(["Note for the office", "Paliwanag para sa opisina"])}</label><textarea id={`note-${index}`} rows={3} maxLength={300} value={draft.note} onChange={(event) => { setDraft({ ...draft, note: event.target.value }); setProblem(null); }} /></div>
        </div>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <a href={photoUrl(photo)} target="_blank" rel="noreferrer"><img className={styles.evidence} src={photoUrl(photo)} alt={say([`Photo of ${item.name}`, `Larawan ng ${item.name}`])} /></a>}
        {canEdit && !locked && needsPhoto && <label className={`${styles.secondary} ${styles.upload}`} data-busy={!!busy || undefined}>{mine && busy.photo ? say(["Saving the photo…", "Sine-save ang larawan…"]) : say(photoWords)}<input type="file" accept="image/*" disabled={!!busy} aria-label={`${say(photoWords)}: ${item.name}`} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void addPhoto(index, file); }} /></label>}
        {(ticked || issue && needsPhoto) && !writing && !photo && !mine && <p data-warning>{say(["A photo is still needed.", "Kailangan pa ng larawan."])}</p>}
        {!ticked && !issue && !writing && photo && !mine && <p data-warning>{say(["Still needs a tick.", "Kailangan pa ng tsek."])}</p>}
        <Problem>{problem?.index === index ? problem.text : ""}</Problem>
        {canEdit && writing && <><button type="button" className={styles.primary} disabled={!!busy} onClick={() => void saveProblem(index)}>{mine && !busy.photo ? say(["Saving…", "Sine-save…"]) : say(["Save this problem", "I-save ang problemang ito"])}</button><button type="button" className={styles.link} disabled={!!busy} onClick={() => { setDraft(null); setProblem(null); }}>{say(["Cancel", "Kanselahin"])}</button></>}
        {canEdit && !locked && !writing && <button type="button" className={styles.link} disabled={!!busy} onClick={() => { setDraft({ index, type: issue?.type || "", count: issue?.count ? String(issue.count) : "", note: issue?.note || "" }); setProblem(null); }}>{issue ? say(["Change this problem", "Baguhin ang problemang ito"]) : say(["There is a problem", "May problema"])}</button>}
        {canEdit && state !== "reported" && !locked && !writing && issue && <button type="button" className={styles.link} disabled={!!busy} onClick={() => void run({ index }, () => save(index, { problem: null }))}>{say(["Remove this problem", "Alisin ang problemang ito"])}</button>}
        {state === "reported" && <p data-warning>{say(["Sent. Waiting for the office to answer.", "Naipadala na. Hinihintay ang sagot ng opisina."])}</p>}
        {state === "closed" && <p className={styles.office}><strong>{say(["The office closed this item.", "Isinara ng opisina ang item na ito."])}</strong> {saved?.reply?.note}</p>}
      </div>;
    })}
    {canEdit && deliveryComplete(row) ? <button type="button" className={styles.primary} disabled={!!busy || !!draft} onClick={() => void run({ index: -1 }, () => completeMaterialRequest(boat, row.id))}>{busy?.index === -1 ? say(["Saving…", "Sine-save…"]) : closed ? say(["Finish this request", "Tapusin ang hiling"]) : say(["Everything arrived. Finish this request", "Dumating na lahat. Tapusin ang hiling"])}</button>
      : canEdit && readyToReport(row) ? <button type="button" className={styles.primary} disabled={!!busy || !!draft} onClick={() => void run({ index: -1 }, () => reportDeliveryProblems(boat, row.id))}>{busy?.index === -1 ? say(["Sending…", "Ipinapadala…"]) : say(["Send problems to the office", "Ipadala ang problema sa opisina"])}</button>
      : canEdit && !(waiting && checked === items.length) && <p className={styles.hint}>{say(["A button appears here when every item is checked. Your work is saved.", "May lalabas na button dito kapag nasuri na ang lahat. Naka-save ang ginawa mo."])}</p>}
    <Problem>{problem?.index === -1 ? problem.text : ""}</Problem>
  </section>;
}
