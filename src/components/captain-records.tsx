"use client";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { attachmentUrl } from "@/lib/attachments";
import { recordReason, type Words } from "@/lib/captain-today";
import { documentExpiry, documentGroup } from "@/lib/documents";
import type { RecordItem } from "@/lib/mock";
import { mayEdit, mayView, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { CrewDrills } from "./drill-attendance";
import { FoldList } from "./fold-list";
import { ShellIcon } from "./shell-icon";
import today from "./captain-today.module.css";
import styles from "./captain-records.module.css";

type Props = {
  mode: "documents" | "crew"; boat: number; records: RecordItem[]; lang: string; saving: boolean;
  onAdd: () => void; onUpload: (record: RecordItem) => void; onRenew: (record: RecordItem) => void;
};

/** Documents and Crew for the tugboat's own account: a plain list, then one page per record. */
export function CaptainRecords({ mode, boat, records, lang, saving, onAdd, onUpload, onRenew }: Props) {
  const access = useAccess();
  const crew = mode === "crew", home = vesselPath(access, boat, mode);
  // Adding a person and changing their papers are two settings.
  const canAdd = mayEdit(access, crew ? "crew" : "documents"), canEdit = mayEdit(access, crew ? "crew-papers" : "documents"), papers = !crew || mayView(access, "crew-papers");
  const say = ([en, fil]: Words) => lang === "fil" ? fil : en;
  const opened = useSearchParams().get("record");
  const [search, setSearch] = useState("");
  const all = records.filter((record) => record.boat === boat && record.section === mode)
    .sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity) || a.name.localeCompare(b.name));
  const expiry = (record: RecordItem) => {
    const date = documentExpiry(record);
    return date ? new Intl.DateTimeFormat(lang === "fil" ? "fil-PH" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date) : "";
  };
  const group = (record: RecordItem) => { const value = documentGroup(record); return value === "Expired" ? "expired" : value === "Expiring soon" ? "soon" : "fine"; };
  const reason = (record: RecordItem) => !papers ? record.detail : group(record) !== "fine" ? say(recordReason(record)) : record.days === undefined ? say(crew ? ["No expiry date recorded", "Walang nakatalang petsa ng pagkapaso"] : ["Does not expire", "Walang pagkapaso"]) : say([`Good until ${expiry(record)}`, `Maayos hanggang ${expiry(record)}`]);
  const renewing = (record: RecordItem) => record.renewal ? say([". Renewal started.", ". Sinimulan na ang renewal."]) : "";

  const record = opened ? all.find((item) => item.id === opened) : undefined;
  if (opened) return <div className={`${today.page} ${styles.detail}`}>
    <Link className={styles.back} href={home}><span aria-hidden="true">←</span> {say(crew ? ["Back to Crew", "Bumalik sa mga tauhan"] : ["Back to Documents", "Bumalik sa mga dokumento"])}</Link>
    {!record ? <p className={styles.empty}>{say(["This record is no longer here.", "Wala na rito ang talang ito."])}</p> : <>
      <div><h1>{record.name}</h1>{crew && record.role && <p className={styles.role}>{record.role}</p>}</div>
      {papers && <p className={styles.state} data-group={group(record)}>{crew && record.days !== undefined && group(record) !== "fine" ? say(["Crew papers: ", "Papeles: "]) : ""}{reason(record)}{renewing(record)}</p>}

      {canEdit && (group(record) !== "fine" || record.renewal) ? <section>
        <h2>{say(["What to do", "Ano ang gagawin"])}</h2>
        <ol className={styles.steps}>
          <li data-done={record.renewal || undefined}><strong>{say(["Arrange the renewal", "Asikasuhin ang renewal"])}</strong>
            {record.renewal ? <span>{say(["Done. The office can see it.", "Tapos na. Nakikita na ito ng opisina."])}</span> : <button type="button" data-primary disabled={saving} onClick={() => onRenew(record)}>{say(["I have started the renewal", "Sinimulan ko na ang renewal"])}</button>}</li>
          <li><strong>{say(["When you have the new certificate, add it here", "Kapag nasa iyo na ang bagong sertipiko, idagdag ito rito"])}</strong>
            <button type="button" data-primary={record.renewal || undefined} onClick={() => onUpload(record)}>{say(["Upload new copy", "I-upload ang bagong kopya"])}</button></li>
        </ol>
      </section> : !canEdit && group(record) !== "fine" && <p className={styles.office}>{say(crew ? ["Only the office can change crew papers. If this was already renewed, send them the new copy.", "Ang opisina lang ang makakapagbago ng papeles ng tauhan. Kung na-renew na ito, ipadala sa kanila ang bagong kopya."] : ["Only the office can change this document.", "Ang opisina lang ang makakapagbago ng dokumentong ito."])}</p>}

      <section>
        <h2>{say(["Details", "Detalye"])}</h2>
        <dl className={today.box}>
          {papers && <div><dt>{say(["Expiry date", "Petsa ng pagkapaso"])}</dt><dd>{expiry(record) || say(crew ? ["Not recorded", "Hindi nakatala"] : ["None", "Wala"])}</dd></div>}
          {record.detail && <div><dt>{say(crew ? ["Onboard", "Pagsakay"] : ["Issued by or number", "Nagbigay o numero"])}</dt><dd>{record.detail}</dd></div>}
        </dl>
      </section>

      {papers && <section>
        <h2>{say(["Saved copies", "Mga naka-save na kopya"])}</h2>
        {record.attachments?.length ? <ul className={styles.copies}>{record.attachments.map((id, index) => <li key={id}><a href={attachmentUrl(id)} target="_blank" rel="noreferrer">
          <Image unoptimized src={attachmentUrl(id)} width={96} height={72} alt="" />{index ? say([`Old copy ${index}`, `Lumang kopya ${index}`]) : say(["Open the newest copy", "Buksan ang pinakabagong kopya"])}</a></li>)}</ul>
          : <p className={styles.empty}>{say(["No copy saved yet.", "Wala pang naka-save na kopya."])}</p>}
        {canEdit && group(record) === "fine" && !record.renewal && <button type="button" onClick={() => onUpload(record)}>{say(["Upload new copy", "I-upload ang bagong kopya"])}</button>}
      </section>}

      {crew && <CrewDrills person={record} records={records} say={say} />}

      {record.history.length > 0 && <details className={styles.history}><summary>{say(["History", "Kasaysayan"])}</summary><ul>{record.history.map((entry, index) => <li key={`${index}-${entry}`}>{entry}</li>)}</ul></details>}
    </>}
  </div>;

  const words = search.trim().toLowerCase();
  const shown = all.filter((item) => `${item.name} ${item.role || ""} ${item.detail}`.toLowerCase().includes(words));
  const groups: { id: string; title: Words }[] = [
    { id: "expired", title: ["Expired", "Paso na"] }, { id: "soon", title: ["Expiring soon", "Malapit nang mapaso"] }, { id: "fine", title: papers ? ["No action needed", "Walang kailangang gawin"] : ["Everyone onboard", "Lahat ng tauhan"] },
  ];
  return <div className={today.page}>
    <div className={styles.head}><h1>{say(crew ? ["Crew", "Mga tauhan"] : ["Documents", "Mga dokumento"])}</h1>
      {canAdd && <button type="button" onClick={onAdd}><span aria-hidden="true">+</span> {say(crew ? ["Add a crew member", "Magdagdag ng tauhan"] : ["Add a document", "Magdagdag ng dokumento"])}</button>}</div>
    {all.length > 6 && <label className={styles.search}><span>{say(crew ? ["Find a name or position", "Maghanap ng pangalan o posisyon"] : ["Find a document", "Maghanap ng dokumento"])}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
    {!shown.length && <p role="status" className={styles.empty}>{words ? say(["Nothing found. Try another word.", "Walang nahanap. Subukan ang ibang salita."]) : say(["Nothing recorded yet.", "Wala pang nakatala."])}</p>}
    {groups.map(({ id, title }) => {
      const rows = shown.filter((item) => group(item) === id);
      const list = rows.map((item) => {
        const action: Words = canEdit && id !== "fine" ? item.renewal ? ["Upload new copy", "I-upload ang bago"] : ["Renew", "I-renew"] : ["Look", "Tingnan"];
        return <li key={item.id}><ShellIcon name={mode} /><div><strong>{item.name}</strong>{crew && item.role && <em className={styles.position}>{item.role}</em>}<span>{reason(item)}{renewing(item)}</span></div>
          <Link href={`${home}?record=${encodeURIComponent(item.id)}`} aria-label={`${say(action)}: ${item.name}`}>{say(action)}</Link></li>;
      }), heading = `${say(title)} (${rows.length})`;
      // A search opens the closed list, so nothing that matches stays hidden.
      if (id === "fine") return rows.length > 0 && <FoldList key={id} title={heading} forceOpen={!!words} fold={shown.length > rows.length || !!words}>{list}</FoldList>;
      return rows.length > 0 && <section key={id} className={today.tasks} data-late={id === "expired" || undefined}><h2>{heading}</h2><ul>{list}</ul></section>;
    })}
  </div>;
}
