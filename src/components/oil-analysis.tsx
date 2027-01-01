"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSigner } from "@/app/pin-actions";
import { attachmentUrl, saveAttachment, shrinkPhoto } from "@/lib/attachments";
import { boats, boatStatus } from "@/lib/boats";
import { engineName, recordReason, type Words } from "@/lib/captain-today";
import { manilaDay, status, type OilTest, type RecordItem } from "@/lib/mock";
import { currentOil, defaultOilMonths, monthsAfter, oilAlerts, oilEngine, oilEngines, oilHistory, oilRemarks, type OilRecord } from "@/lib/oil-analysis";
import { mayAccess, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { BackLink, Choices, Problem, reveal, type Say } from "./captain-parts";
import { FoldList } from "./fold-list";
import { ShellIcon } from "./shell-icon";
import { useClearWhenLeft } from "./use-clear-when-left";
import { useWords } from "./use-language";
import { canEditMaintenance } from "./vessel-pms-console";
import today from "./captain-today.module.css";
import styles from "./captain-forms.module.css";
import table from "./oil-analysis.module.css";

const longDate = (say: Say, day?: string) => day ? new Date(`${day}T12:00:00`).toLocaleDateString(say(["en-GB", "fil-PH"]), { day: "numeric", month: "long", year: "numeric" }) : "";
export const oilWords = (engine: string): Words => engine === "ALL" ? ["Main engine oil", "Langis ng makina"] : [`${engineName(engine)[0]} oil`, `Langis: ${engineName(engine)[1]}`];
const results: Record<OilTest["result"], Words> = { waiting: ["Waiting for the laboratory", "Hinihintay ang laboratoryo"], ok: ["Within limits", "Pasok sa limitasyon"], action: ["Needs action", "May kailangang gawin"] };
type Props = { boat: number; records: RecordItem[]; onPersist: (rows: RecordItem[]) => Promise<void> };

/** Lube oil analysis for one boat: what is due now, a form for a new sample or its result, and every earlier test. */
export function OilAnalysis({ boat, records, onPersist }: Props) {
  const access = useAccess(), editable = canEditMaintenance(access), say: Say = useWords();
  const params = useSearchParams(), base = vesselPath(access, boat, "parts"), home = `${base}/oil`;
  const [sent, setSent] = useState(0);
  const onSent = useCallback(() => setSent((count) => count + 1), []);
  const history = oilHistory(records, boat), current = currentOil(records, boat), alerts = oilAlerts(records.filter((record) => record.boat === boat));
  const edit = params.get("test"), chosen = history.find((record) => record.id === edit);
  if (editable && (edit === "new" || chosen)) return <OilForm key={`${edit}:${sent}`} {...{ boat, onPersist, onSent, say }} back={home} old={chosen} last={history[0]} />;
  const saved = history.find((record) => record.id === params.get("saved")), dry = boatStatus(boat) === "In dry dock";
  const older = history.filter((record) => !current.includes(record));
  const line = (record: OilRecord) => [record.oil.reference, `${say(["Taken", "Kinuha"])} ${longDate(say, record.oil.taken)}`, record.oil.resultDate && `${say(["Result", "Resulta"])} ${longDate(say, record.oil.resultDate)}`].filter(Boolean).join(" · ");
  const files = (record: OilRecord) => record.attachments?.map((id) => <a key={id} className={styles.link} href={attachmentUrl(id)} target="_blank" rel="noreferrer">{say(["Open the laboratory report", "Buksan ang ulat ng laboratoryo"])}</a>);
  return <div className={today.page}>
    <BackLink href={base}>{say(["Back to Maintenance", "Bumalik sa Pagpapanatili"])}</BackLink>
    <div><h1>{say(["Oil analysis", "Pagsusuri ng langis"])}</h1><p className={styles.lead}>M/TUG Sedar {boat}</p></div>
    {saved && <p role="status" ref={reveal} className={styles.saved}>{say(["Saved", "Na-save na"])}<small>{say([`The next sample is due on ${longDate(say, saved.oil.nextDue)}.`, `Ang susunod na sample ay sa ${longDate(say, saved.oil.nextDue)}.`])}</small></p>}
    {dry && <p className={styles.lead}>{say(["This boat is in dry dock, so samples are not counted as late.", "Nasa dry dock ang bangka, kaya hindi itinuturing na huli ang mga sample."])}</p>}
    {current.length ? <section className={today.tasks} data-fine><h2>{say(["Latest tests", "Mga pinakabagong pagsusuri"])}</h2><ul>{current.map((record) => {
      const alert = alerts.find((item) => item.id.endsWith(`:${record.oil.engine}`) && status(item) !== "green"), waiting = record.oil.result === "waiting";
      return <li key={record.id} data-state={alert ? status(alert) : undefined}><ShellIcon name="maintenance" /><div><strong>{say(oilWords(record.oil.engine))}{record.sample && ` (${say(["sample", "halimbawa"])})`}</strong>
        <span>{say(results[record.oil.result])}{alert && !alert.issues && `. ${say(recordReason(alert))}`}</span><em className={styles.sub}>{line(record)}</em>{record.detail && <em className={styles.sub}>{record.detail}</em>}<em className={styles.sub}>{say(["Next sample", "Susunod na sample"])}: {longDate(say, record.oil.nextDue)}</em>{files(record)}</div>
        {editable && <Link href={`${home}?test=${encodeURIComponent(record.id)}`} aria-label={`${say(waiting ? ["Add the result", "Ilagay ang resulta"] : ["Edit", "Baguhin"])}: ${say(oilWords(record.oil.engine))}`}>{say(waiting ? ["Add the result", "Ilagay ang resulta"] : ["Edit", "Baguhin"])}</Link>}</li>;
    })}</ul></section> : <p className={styles.lead}>{say(["No oil sample recorded yet.", "Wala pang naitalang sample ng langis."])}</p>}
    {editable && <Link className={`${styles.primary} ${table.narrow}`} href={`${home}?test=new`}>{say(["Record an oil sample", "Itala ang sample ng langis"])}</Link>}
    {older.length > 0 && <FoldList title={say([`Earlier tests (${older.length})`, `Mga naunang pagsusuri (${older.length})`])} fold>{older.map((record) => <li key={record.id}><ShellIcon name="maintenance" /><div><strong>{say(oilWords(record.oil.engine))}</strong><span>{say(results[record.oil.result])}</span><em className={styles.sub}>{line(record)}</em>{files(record)}</div></li>)}</FoldList>}
    {!access.assignedVessel && mayAccess(access, "/maintenance/oil") && <Link className={`${styles.secondary} ${table.narrow}`} href="/maintenance/oil">See all boats in one table</Link>}
  </div>;
}

function OilForm({ boat, old, last, back, say, onPersist, onSent }: Omit<Props, "records"> & { old?: OilRecord; last?: OilRecord; back: string; say: Say; onSent: () => void }) {
  const router = useRouter(), finish = useClearWhenLeft(onSent);
  const [value, setValue] = useState({ engine: old?.oil.engine || last?.oil.engine || "ALL", taken: old?.oil.taken || manilaDay(), reference: old?.oil.reference || "", result: (old?.oil.result || "waiting") as OilTest["result"], resultDate: old?.oil.resultDate || "", remarks: old?.detail || "", months: String(old?.oil.months || last?.oil.months || defaultOilMonths), by: old?.oil.by || "" });
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const set = (change: Partial<typeof value>) => { setValue((all) => ({ ...all, ...change })); setProblem(""); };
  const months = Number(value.months), done = value.result !== "waiting";
  const pick = async (chosen?: File) => {
    if (!chosen) return;
    setProblem("");
    try { const ready = chosen.type === "application/pdf" ? chosen : await shrinkPhoto(chosen); if (ready.size > 3_000_000) throw new Error("Too large"); setFile(ready); }
    catch { setProblem(say(["This file cannot be used. Take a photo, or choose a PDF smaller than 3 MB.", "Hindi magamit ang file na ito. Kumuha ng larawan, o pumili ng PDF na mas maliit sa 3 MB."])); }
  };
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!value.taken || value.taken > manilaDay()) return setProblem(say(["Enter the day the sample was taken. It cannot be later than today.", "Ilagay ang araw na kinuha ang sample. Hindi puwedeng mas huli sa ngayon."]));
    if (done && (!value.resultDate || value.resultDate < value.taken || value.resultDate > manilaDay())) return setProblem(say(["Enter the date on the result. It must be after the sample was taken.", "Ilagay ang petsa ng resulta. Dapat ay pagkatapos kunin ang sample."]));
    if (value.result === "action" && !value.remarks.trim()) return setProblem(say(["Write what needs to be done.", "Isulat kung ano ang kailangang gawin."]));
    if (!Number.isInteger(months) || months < 1 || months > 24) return setProblem(say(["Enter how many months until the next sample, from 1 to 24.", "Ilagay kung ilang buwan bago ang susunod na sample, 1 hanggang 24."]));
    setBusy(true); setProblem("");
    try {
      const attachments = [...(old?.attachments || []), ...(file ? [await saveAttachment(file, boat, "oil")] : [])], id = old?.id || crypto.randomUUID();
      await onPersist([{ ...old, id, boat, section: "oil", name: "Lube oil analysis", detail: value.remarks.trim() || (value.result === "ok" ? oilRemarks : ""), history: old?.history || [], attachments,
        oil: { engine: value.engine, reference: value.reference.trim() || undefined, taken: value.taken, resultDate: done ? value.resultDate : undefined, result: value.result, months, nextDue: monthsAfter(value.taken, months), by: value.by.trim() } }]);
      finish(); router.push(`${back}?saved=${encodeURIComponent(id)}`);
    } catch { setProblem(say(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."])); setBusy(false); }
  }
  return <div className={`${today.page} ${styles.narrow}`}>
    <BackLink href={back}>{say(["Back to oil analysis", "Bumalik sa pagsusuri ng langis"])}</BackLink>
    <div><h1>{old ? say(["Oil test", "Pagsusuri ng langis"]) : say(["Record an oil sample", "Itala ang sample ng langis"])}</h1><p className={styles.lead}>M/TUG Sedar {boat}</p></div>
    <form className={styles.form} onSubmit={save} noValidate>
      <section>
        <h2>1. {say(["The sample", "Ang sample"])}</h2>
        <Choices label={say(["Where is the oil from?", "Saan galing ang langis?"])} value={value.engine} onChange={(engine) => set({ engine })} options={oilEngines.map(({ id }) => ({ value: id, label: id === "ALL" ? say(["Whole boat", "Buong bangka"]) : say(engineName(id)) }))} />
        <div className={styles.field}><label htmlFor="oil-taken">{say(["Date taken", "Petsa ng pagkuha"])}</label><input id="oil-taken" type="date" max={manilaDay()} value={value.taken} onChange={(event) => set({ taken: event.target.value })} /></div>
        <div className={styles.field}><label htmlFor="oil-reference">{say(["Laboratory reference number (optional)", "Reference number ng laboratoryo (hindi kailangan)"])}</label><input id="oil-reference" maxLength={60} placeholder="CAC-130-26" value={value.reference} onChange={(event) => set({ reference: event.target.value })} /></div>
      </section>
      <section>
        <h2>2. {say(["The result", "Ang resulta"])}</h2>
        <Choices label={say(["What did the laboratory say?", "Ano ang sabi ng laboratoryo?"])} value={value.result} onChange={(result) => set({ result: result as OilTest["result"] })} options={[{ value: "waiting", label: say(["No result yet", "Wala pang resulta"]) }, { value: "ok", label: say(results.ok) }, { value: "action", label: say(results.action) }]} />
        {done && <div className={styles.field}><label htmlFor="oil-result">{say(["Date of result", "Petsa ng resulta"])}</label><input id="oil-result" type="date" min={value.taken} max={manilaDay()} value={value.resultDate} onChange={(event) => set({ resultDate: event.target.value })} /></div>}
        <div className={styles.field}><label htmlFor="oil-remarks">{say(value.result === "action" ? ["What needs to be done?", "Ano ang kailangang gawin?"] : ["Remarks (optional)", "Tala (hindi kailangan)"])}</label><textarea id="oil-remarks" rows={2} maxLength={1000} placeholder={value.result === "ok" ? oilRemarks : ""} value={value.remarks} onChange={(event) => set({ remarks: event.target.value })} /></div>
        <label className={`${styles.secondary} ${styles.upload}`}>{file ? say([`Added: ${file.name}`, `Naidagdag: ${file.name}`]) : say(["Add the laboratory report (optional)", "Idagdag ang ulat ng laboratoryo (hindi kailangan)"])}<input type="file" accept="image/*,application/pdf" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} /></label>
      </section>
      <section>
        <h2>3. {say(["The next sample", "Ang susunod na sample"])}</h2>
        <div className={styles.field}><label htmlFor="oil-months">{say(["Test again after how many months?", "Ilang buwan bago suriin muli?"])}</label><input id="oil-months" type="number" inputMode="numeric" min={1} max={24} value={value.months} onChange={(event) => set({ months: event.target.value })} />
          {value.taken && months >= 1 && months <= 24 && Number.isInteger(months) && <small>{say([`Due on ${longDate(say, monthsAfter(value.taken, months))}`, `Gagawin sa ${longDate(say, monthsAfter(value.taken, months))}`])}</small>}</div>
      </section>
      <Problem>{problem}</Problem>
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save", "I-save"])}</button>
    </form>
  </div>;
}

/** Every boat's latest test in one table, laid out like SEDAR's own sheet and ready to print. */
export function FleetOilTable({ records }: { records: RecordItem[] }) {
  const access = useAccess(), [name, setName] = useState(""), [position, setPosition] = useState("");
  useEffect(() => { let active = true; loadSigner().then((signer) => { if (active) setName((old) => old || signer.name); }).catch(() => { /* It can be typed. */ }); return () => { active = false; }; }, []);
  const date = (day?: string) => day ? new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";
  const rows = boats.flatMap((boat): { boat: number; record?: OilRecord }[] => { const tests = currentOil(records, boat); return tests.length ? tests.map((record) => ({ boat, record })) : [{ boat }]; });
  return <section className={table.page}>
    <div className={table.tools}><Link href="/maintenance">← Back to Maintenance</Link><button type="button" onClick={() => window.print()}>Print</button></div>
    <div className={table.sheet}><div className={table.head}><strong>SEDAR TUG SERVICES CORP.</strong><span>Rizal Ave. Ext., Sta. Clara, Batangas City</span></div>
      <h1>Lube Oil Analysis</h1>
      <div className={table.scroll}><table><thead><tr><th>Vessel name</th><th>Reference number</th><th>Date taken</th><th>Date of result</th><th>Next sample</th><th>Remarks</th></tr></thead><tbody>{rows.map(({ boat, record }) => {
        const dry = boatStatus(boat) === "In dry dock", late = record && !dry && record.oil.nextDue < manilaDay();
        return <tr key={`${boat}-${record?.id || "none"}`}><th scope="row"><Link href={`${vesselPath(access, boat, "parts")}/oil`}>Sedar {boat}</Link>{record && record.oil.engine !== "ALL" && <small>{oilEngine(record.oil.engine).short}</small>}</th><td>{record?.oil.reference}</td><td>{date(record?.oil.taken)}</td><td>{record?.oil.result === "waiting" ? "Waiting" : date(record?.oil.resultDate)}</td><td data-late={late || undefined}>{date(record?.oil.nextDue)}{late && <small>Late</small>}</td>
          <td data-late={record?.oil.result === "action" || undefined}>{[dry && "In dry dock", record ? record.detail || (record.oil.result === "waiting" ? "Waiting for the laboratory" : "") : !dry && "Not recorded yet", record?.sample && "(sample data)"].filter(Boolean).map((text) => String(text).replace(/\.$/, "")).join(". ")}</td></tr>;
      })}</tbody></table></div>
      <div className={table.signed}><span>Prepared by:</span><label><span className="sr-only">Prepared by, name</span><input value={name} placeholder="Name" maxLength={120} onChange={(event) => setName(event.target.value)} /></label><label><span className="sr-only">Position</span><input value={position} placeholder="Position" maxLength={120} onChange={(event) => setPosition(event.target.value)} /></label></div>
    </div>
  </section>;
}
