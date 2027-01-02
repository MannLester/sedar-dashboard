"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { attachmentUrl, saveAttachment, shrinkPhoto } from "@/lib/attachments";
import { engineName, recordReason, type Words } from "@/lib/captain-today";
import { engineForMeterRow, serviceHoursLeft, status, type RecordItem } from "@/lib/mock";
import { mayView, vesselPath } from "@/lib/permissions";
import { DrillAttendance } from "./drill-attendance";
import { alertDrill, attendance, buildDrillBook, drillAlerts, drillNextDue, drillTitle, toYmd, type DrillBookEntry, type DrillCadence } from "@/lib/safety-drills";
import { currentOil, oilAlerts } from "@/lib/oil-analysis";
import { oilWords } from "./oil-analysis";
import { engineRows } from "@/lib/vessel-activity";
import { useAccess } from "./access-provider";
import { Amount, BackLink, Problem, reveal, type Say } from "./captain-parts";
import { FoldList } from "./fold-list";
import { ShellIcon } from "./shell-icon";
import { useClearWhenLeft } from "./use-clear-when-left";
import { useWords } from "./use-language";
import { canEditMaintenance } from "./vessel-pms-console";
import today from "./captain-today.module.css";
import styles from "./captain-forms.module.css";

const pad = (value: number) => String(value).padStart(2, "0");
const stamp = (date: Date) => `${toYmd(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const longDate = (say: Say, ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString(say(["en-GB", "fil-PH"]), { day: "numeric", month: "long", year: "numeric" });
const drillName = (entry: DrillBookEntry) => drillTitle(entry.def);
const cadence: Record<DrillCadence, Words> = { Monthly: ["Every month", "Buwan-buwan"], "Every 3 Months": ["Every 3 months", "Kada 3 buwan"], "Every 6 Months": ["Every 6 months", "Kada 6 buwan"], Annually: ["Every year", "Taon-taon"] };

/** Maintenance for the tugboat's own account: every engine and every drill that needs doing, on one page. */
export function CaptainMaintenance({ boat, records }: { boat: number; records: RecordItem[] }) {
  const access = useAccess(), editable = canEditMaintenance(access), logs = canEditMaintenance(access, "drills");
  const say: Say = useWords();
  const base = vesselPath(access, boat, "parts");
  const engines = engineRows(records, boat).slice().sort((a, b) => (serviceHoursLeft(a) ?? Infinity) - (serviceHoursLeft(b) ?? Infinity));
  const mine = records.filter((record) => record.boat === boat), drills = drillAlerts(mine).filter((alert) => status(alert) !== "green"), oil = oilAlerts(mine).filter((alert) => status(alert) !== "green"), unrecorded = buildDrillBook(mine).filter((entry) => !entry.logged).length;
  return <div className={today.page}>
    <h1>{say(["Maintenance", "Pagpapanatili"])}</h1>
    <section className={today.tasks} data-fine><h2>{say(["Engines", "Mga makina"])}</h2>
      {engines.length ? <ul>{engines.map((engine) => {
        const id = engineForMeterRow(engine.id)!, due = (serviceHoursLeft(engine) ?? 1) <= 0, name = say(engineName(id)), action = say(due && editable ? ["Do checklist", "Gawin ang checklist"] : ["Look", "Tingnan"]);
        return <li key={engine.id} data-state={status(engine)}><ShellIcon name="maintenance" /><div><strong>{name}</strong><span>{engine.hours === undefined ? say(["No hours recorded yet", "Wala pang nakatalang oras"]) : say(recordReason(engine))}</span></div>
          <Link data-main={due && editable || undefined} href={`${base}/pms?${new URLSearchParams({ engine: id, ...(due && editable ? { start: "1" } : {}) })}`} aria-label={`${action}: ${name}`}>{action}</Link></li>;
      })}</ul> : <p className={styles.lead}>{say(["No engines recorded yet.", "Wala pang nakatalang makina."])}</p>}
    </section>
    {mayView(access, "drills") && <section className={today.tasks} data-fine><h2>{say(["Safety drills", "Mga safety drill"])}</h2>
      {drills.length > 0 && <ul>{drills.map((drill) => <li key={drill.id} data-state={status(drill)}><ShellIcon name="shield" /><div><strong>{drill.name}</strong><span>{say(recordReason(drill))}</span></div>
        <Link data-main={logs && status(drill) === "red" || undefined} href={`${base}/drills${logs ? `?log=${encodeURIComponent(alertDrill(drill.id))}` : ""}`} aria-label={`${say(logs ? ["Record drill", "Itala ang drill"] : ["Look", "Tingnan"])}: ${drill.name}`}>{say(logs ? ["Record drill", "Itala ang drill"] : ["Look", "Tingnan"])}</Link></li>)}</ul>}
      {unrecorded > 0 ? <p className={styles.lead}>{say([`${unrecorded} ${unrecorded === 1 ? "drill has" : "drills have"} no date recorded yet.`, `${unrecorded} drill ang wala pang nakatalang petsa.`])}</p> : !drills.length && <p className={styles.lead}>{say(["No drills are due.", "Walang drill na kailangang gawin."])}</p>}
      <Link className={`${styles.secondary} ${styles.spaced}`} href={`${base}/drills`}>{say(["See all drills", "Tingnan ang lahat ng drill"])}</Link>
    </section>}
    {mayView(access, "oil") && <section className={today.tasks} data-fine><h2>{say(["Oil analysis", "Pagsusuri ng langis"])}</h2>
      {oil.length > 0 ? <ul>{oil.map((alert) => <li key={alert.id} data-state={status(alert)}><ShellIcon name="maintenance" /><div><strong>{say(oilWords(alert.id.split(":")[2]))}</strong><span>{say(recordReason(alert))}</span></div><Link href={`${base}/oil`} aria-label={`${say(["Look", "Tingnan"])}: ${alert.name}`}>{say(["Look", "Tingnan"])}</Link></li>)}</ul>
        : <p className={styles.lead}>{say(currentOil(mine, boat).length ? ["No oil sample is due.", "Walang sample ng langis na kailangang kunin."] : ["No oil sample recorded yet.", "Wala pang naitalang sample ng langis."])}</p>}
      <Link className={`${styles.secondary} ${styles.spaced}`} href={`${base}/oil`}>{say(["See oil analysis", "Tingnan ang pagsusuri ng langis"])}</Link>
    </section>}
  </div>;
}

type DrillProps = { boat: number; records: RecordItem[]; onPersist: (rows: RecordItem[]) => Promise<void> };
export function CaptainDrills({ boat, records, onPersist }: DrillProps) {
  const access = useAccess(), editable = canEditMaintenance(access, "drills");
  const say: Say = useWords();
  const params = useSearchParams(), base = vesselPath(access, boat, "parts");
  const [sent, setSent] = useState(0);
  const onSent = useCallback(() => setSent((count) => count + 1), []);
  const mine = records.filter((record) => record.boat === boat);
  const book = buildDrillBook(mine);
  const asked = editable ? book.find((entry) => entry.def.id === params.get("log")) : undefined;
  if (asked) return <DrillForm key={`${asked.def.id}:${sent}`} {...{ boat, entry: asked, crew: mine.filter((record) => record.section === "crew"), onPersist, onSent, say }} back={`${base}/drills`} />;

  const saved = book.find((entry) => entry.def.id === params.get("saved") && entry.logged);
  const alerts = new Map(drillAlerts(mine).map((alert) => [alertDrill(alert.id), alert]));
  const groups: { id: DrillBookEntry["status"]; title: Words }[] = [{ id: "Overdue", title: ["Late", "Huli na"] }, { id: "Due Soon", title: ["Coming up", "Malapit na"] }, { id: "Not recorded", title: ["Not recorded yet", "Hindi pa naitala"] }, { id: "Current", title: ["No action needed", "Walang kailangang gawin"] }];
  const logs = mine.filter((record) => record.section === "drills" && record.drill).sort((a, b) => b.drill!.conductedAt.localeCompare(a.drill!.conductedAt)).slice(0, 10);
  return <div className={today.page}>
    <BackLink href={base}>{say(["Back to Maintenance", "Bumalik sa Pagpapanatili"])}</BackLink>
    <h1>{say(["Safety drills", "Mga safety drill"])}</h1>
    {saved && <p role="status" ref={reveal} className={styles.saved}>{say([`Saved: ${drillName(saved)}`, `Na-save na: ${drillName(saved)}`])}<small>{say([`Next one is due on ${longDate(say, saved.nextDue)}.`, `Ang susunod ay sa ${longDate(say, saved.nextDue)}.`])}</small></p>}
    {groups.map(({ id, title }) => {
      const entries = book.filter((entry) => entry.status === id).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
      const list = entries.map((entry) => { const alert = alerts.get(entry.def.id); return <li key={entry.def.id}>
        <ShellIcon name="shield" /><div><strong>{drillName(entry)}</strong><span>{alert ? say(recordReason(alert)) : entry.logged ? say([`Next due ${longDate(say, entry.nextDue)}`, `Susunod: ${longDate(say, entry.nextDue)}`]) : say(["No date recorded yet", "Wala pang nakatalang petsa"])}</span>
          <em className={styles.sub}>{say(cadence[entry.def.cadence])}{entry.logged && `. ${say(["Last done", "Huling ginawa"])}: ${longDate(say, entry.lastConducted)}`}</em></div>
        {editable && <Link href={`${base}/drills?log=${encodeURIComponent(entry.def.id)}`} aria-label={`${say(["Record drill", "Itala ang drill"])}: ${drillName(entry)}`}>{say(["Record drill", "Itala ang drill"])}</Link>}
      </li>; }), heading = `${say(title)} (${entries.length})`;
      if (id === "Current") return entries.length > 0 && <FoldList key={id} title={heading} fold={entries.length < book.length}>{list}</FoldList>;
      return entries.length > 0 && <section key={id} className={today.tasks} data-late={id === "Overdue" || undefined}><h2>{heading}</h2><ul>{list}</ul></section>;
    })}
    <section><h2>{say(["Recorded drills", "Mga naitalang drill"])}</h2>
      {logs.length ? <ul className={today.box}>{logs.map((record) => <li key={record.id} className={today.plain}><strong>{record.name}</strong><span>{longDate(say, record.drill!.conductedAt.slice(0, 10))} · {record.drill!.officer}</span>{!!record.drill!.crewCount && <span>{say([`${record.drill!.crewCount} joined`, `${record.drill!.crewCount} ang sumali`])}{!!record.drill!.absent?.length && say([`. Absent: ${record.drill!.absent.map((person) => person.name).join(", ")}`, `. Wala: ${record.drill!.absent.map((person) => person.name).join(", ")}`])}</span>}{record.drill!.remarks && <span>{record.drill!.remarks}</span>}{record.attachments?.map((id) => <a key={id} className={styles.link} href={attachmentUrl(id)} target="_blank" rel="noreferrer">{say(["Open the photo or file", "Buksan ang larawan o file"])}</a>)}</li>)}</ul>
        : <p className={styles.lead}>{say(["No drills recorded here yet.", "Wala pang naitalang drill dito."])}</p>}
    </section>
  </div>;
}

function DrillForm({ boat, entry, crew: people, onPersist, onSent, say, back }: Omit<DrillProps, "records"> & { entry: DrillBookEntry; crew: RecordItem[]; onSent: () => void; say: Say; back: string }) {
  const router = useRouter(), finish = useClearWhenLeft(onSent);
  const [when, setWhen] = useState(() => stamp(new Date())), [officer, setOfficer] = useState(""), [crew, setCrew] = useState(""), [minutes, setMinutes] = useState(""), [remarks, setRemarks] = useState(""), [absent, setAbsent] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const pick = async (chosen?: File) => {
    if (!chosen) return;
    setProblem("");
    try {
      const ready = chosen.type === "application/pdf" ? chosen : await shrinkPhoto(chosen);
      if (ready.size > 3_000_000) throw new Error("Too large");
      setFile(ready);
    } catch { setProblem(say(["This file cannot be used. Take a photo, or choose a PDF smaller than 3 MB.", "Hindi magamit ang file na ito. Kumuha ng larawan, o pumili ng PDF na mas maliit sa 3 MB."])); }
  };
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when)) return setProblem(say(["Enter when the drill was done.", "Ilagay kung kailan ginawa ang drill."]));
    if (when > stamp(new Date())) return setProblem(say(["The date cannot be later than now.", "Hindi puwedeng mas huli sa ngayon ang petsa."]));
    if (!officer.trim()) return setProblem(say(["Write who led the drill.", "Isulat kung sino ang namuno sa drill."]));
    if (people.length && absent.length >= people.length) return setProblem(say(["Tick at least one person who joined.", "Lagyan ng tsek ang kahit isang sumali."]));
    setBusy(true); setProblem("");
    try {
      const day = when.slice(0, 10), count = Math.round(Number(crew)), length = Math.round(Number(minutes));
      const attachments = file ? [await saveAttachment(file, boat, "drills")] : [];
      await onPersist([{ id: crypto.randomUUID(), boat, section: "drills", name: entry.def.name, detail: `${entry.def.cadence} safety drill`, history: [`${day} · ${officer.trim()}`],
        drill: { conductedAt: when, nextDue: drillNextDue(day, entry.def.months), officer: officer.trim(), crewCount: count > 0 ? count : undefined, durationMinutes: length > 0 ? length : undefined, remarks: remarks.trim() || undefined, ...attendance(people, absent) },
        ...(attachments.length ? { attachments } : {}) }]);
      finish();
      router.push(`${back}?saved=${encodeURIComponent(entry.def.id)}`);
    } catch { setProblem(say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."])); setBusy(false); }
  }
  return <div className={`${today.page} ${styles.narrow}`}>
    <BackLink href={back}>{say(["Back to drills", "Bumalik sa mga drill"])}</BackLink>
    <div><h1>{say(["Record a drill", "Itala ang drill"])}</h1><p className={styles.lead}>{drillName(entry)}. {say(cadence[entry.def.cadence])}.</p></div>
    <form className={styles.form} onSubmit={save} noValidate>
      <section>
        <div className={styles.field}><label htmlFor="drill-when">{say(["When was it done?", "Kailan ito ginawa?"])}</label><input id="drill-when" type="datetime-local" value={when} onChange={(event) => { setWhen(event.target.value); setProblem(""); }} /></div>
        <div className={styles.field}><label htmlFor="drill-officer">{say(["Who led the drill?", "Sino ang namuno sa drill?"])}</label><input id="drill-officer" list="drill-people" autoComplete="off" maxLength={120} value={officer} onChange={(event) => { setOfficer(event.target.value); setProblem(""); }} /><datalist id="drill-people">{people.map((person) => <option key={person.id} value={person.name} />)}</datalist></div>
        {people.length > 0 ? <DrillAttendance {...{ crew: people, absent, say }} onChange={(value) => { setAbsent(value); setProblem(""); }} /> : <Amount id="drill-crew" label={say(["How many crew joined? (optional)", "Ilang tauhan ang sumali? (hindi kailangan)"])} value={crew} max={60} say={say} onChange={setCrew} />}
        <div className={styles.field}><label htmlFor="drill-minutes">{say(["How many minutes? (optional)", "Ilang minuto? (hindi kailangan)"])}</label><input id="drill-minutes" type="number" inputMode="numeric" min="1" max="480" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></div>
        <div className={styles.field}><label htmlFor="drill-remarks">{say(["What did you notice? (optional)", "Ano ang napansin mo? (hindi kailangan)"])}</label><textarea id="drill-remarks" rows={3} maxLength={2000} value={remarks} onChange={(event) => setRemarks(event.target.value)} /></div>
        <label className={`${styles.secondary} ${styles.upload}`}>{file ? say([`Added: ${file.name}`, `Naidagdag: ${file.name}`]) : say(["Add a photo or PDF (optional)", "Magdagdag ng larawan o PDF (hindi kailangan)"])}<input type="file" accept="image/*,application/pdf" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} /></label>
        {file && <button type="button" className={styles.link} onClick={() => setFile(null)}>{say(["Remove file", "Alisin ang file"])}</button>}
      </section>
      <Problem>{problem}</Problem>
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save drill", "I-save ang drill"])}</button>
    </form>
  </div>;
}
