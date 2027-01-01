"use client";
import { useState } from "react";
import { completeMaterialRequest, saveDeliveredItem, type Requisition } from "@/app/requisition-actions";
import { shrinkPhoto } from "@/lib/attachments";
import { deliveredCount, deliveryComplete } from "@/lib/material-request";
import { Problem, type Say } from "./captain-parts";
import styles from "./captain-forms.module.css";

/** The captain ticks each item that came and adds its photo. The finish button appears only when every item has both. */
export function CaptainDelivery({ row, boat, canEdit, say, onChange }: { row: Requisition; boat: number; canEdit: boolean; say: Say; onChange: (rows: Requisition[]) => void }) {
  const [busy, setBusy] = useState<{ index: number; received?: boolean } | null>(null), [problem, setProblem] = useState<{ index: number; text: string } | null>(null);
  const items = row.data.items || [], checked = deliveredCount(row);
  const run = async (next: { index: number; received?: boolean }, action: () => Promise<Requisition[]>, failed: string) => {
    if (busy) return;
    setBusy(next); setProblem(null);
    try { onChange(await action()); }
    catch { setProblem({ index: next.index, text: failed }); }
    finally { setBusy(null); }
  };
  const again = say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."]);
  const addPhoto = (index: number, file: File) => run({ index }, async () => {
    const form = new FormData();
    form.set("boat", String(boat)); form.set("kind", "SR"); form.set("purpose", "delivery"); form.set("file", await shrinkPhoto(file));
    const response = await fetch("/api/requisition-files", { method: "POST", body: form });
    if (!response.ok) throw new Error("Photo not uploaded.");
    return saveDeliveredItem(boat, row.id, index, { photo: (await response.json()).id });
  }, say(["The photo was not saved. Use a clear photo and try again.", "Hindi na-save ang larawan. Gumamit ng malinaw na larawan at subukang muli."]));

  return <section className={styles.card}>
    <div><h2>{say(["Check the delivery", "Suriin ang dumating"])}</h2><p className={styles.lead}>{say(["Tick each item when it is onboard, and add a photo of it.", "Lagyan ng tsek ang bawat item na nasa bangka na, at lagyan ng larawan."])}</p></div>
    <p role="status" className={styles.after}>{say([`${checked} of ${items.length} done`, `${checked} sa ${items.length} ang tapos`])}</p>
    {items.map((item, index) => {
      const saved = row.data.delivery?.items[index], mine = busy?.index === index, photo = saved?.photo, ticked = mine && busy.received !== undefined ? busy.received : !!saved?.received;
      return <div key={index} className={styles.item} role="group" aria-label={item.name} data-done={(ticked && !!photo) || undefined}>
        <div><h3>{item.name}</h3><p>{item.quantity.toLocaleString()} {item.unit}</p></div>
        <label className={styles.tick}><input type="checkbox" checked={ticked} disabled={!canEdit || !!busy} onChange={(event) => { const received = event.target.checked; void run({ index, received }, () => saveDeliveredItem(boat, row.id, index, { received }), again); }} /><span>{say(["This item has arrived", "Dumating na ang item na ito"])}</span></label>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <a href={`/api/requisition-files?id=${encodeURIComponent(photo)}`} target="_blank" rel="noreferrer"><img className={styles.evidence} src={`/api/requisition-files?id=${encodeURIComponent(photo)}`} alt={say([`Photo of ${item.name}`, `Larawan ng ${item.name}`])} /></a>}
        {canEdit && <label className={`${styles.secondary} ${styles.upload}`} data-busy={!!busy || undefined}>{mine && busy.received === undefined ? say(["Saving the photo…", "Sine-save ang larawan…"]) : photo ? say(["Change the photo", "Palitan ang larawan"]) : say(["Add a photo", "Maglagay ng larawan"])}<input type="file" accept="image/*" disabled={!!busy} aria-label={`${photo ? say(["Change the photo", "Palitan ang larawan"]) : say(["Add a photo", "Maglagay ng larawan"])}: ${item.name}`} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void addPhoto(index, file); }} /></label>}
        {ticked && !photo && !mine && <p data-warning>{say(["A photo is still needed.", "Kailangan pa ng larawan."])}</p>}
        {!ticked && photo && !mine && <p data-warning>{say(["Still needs a tick.", "Kailangan pa ng tsek."])}</p>}
        <Problem>{problem?.index === index ? problem.text : ""}</Problem>
      </div>;
    })}
    {canEdit && deliveryComplete(row) ? <><button type="button" className={styles.primary} disabled={!!busy} onClick={() => void run({ index: -1 }, () => completeMaterialRequest(boat, row.id), again)}>{busy?.index === -1 ? say(["Saving…", "Sine-save…"]) : say(["Everything arrived. Finish this request", "Dumating na lahat. Tapusin ang hiling"])}</button><Problem>{problem?.index === -1 ? problem.text : ""}</Problem></>
      : canEdit && <p className={styles.hint}>{say(["The finish button appears when every item has a tick and a photo. If something is missing, leave it unticked. Your work is saved.", "Lalabas ang button para tapusin kapag may tsek at larawan na ang lahat. Kung may kulang, huwag muna itong lagyan ng tsek. Naka-save ang ginawa mo."])}</p>}
  </section>;
}
