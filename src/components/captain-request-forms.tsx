"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createRequisition, loadRequisitions, resendMaterialRequest, type Requisition, type RequisitionData } from "@/app/requisition-actions";
import { shrinkPhoto } from "@/lib/attachments";
import { quantityProblem } from "@/lib/captain-requests";
import { stockItems } from "@/lib/inventory-review";
import { openRequestFor, remainingOnboard, requestUrl } from "@/lib/linked-pages";
import { signatureComplete, type RequestSignature } from "@/lib/material-request";
import { manilaDay } from "@/lib/mock";
import { mayEdit, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { Amount, BackLink, Choices, Problem, type Say } from "./captain-parts";
import { RequestSignaturePad } from "./material-requisition-form";
import { useStock } from "./shared-inventory";
import { useClearWhenLeft } from "./use-clear-when-left";
import { useWords } from "./use-language";
import today from "./captain-today.module.css";
import styles from "./captain-forms.module.css";

type Props = { boat: number; onSent: () => void };
const notSent = ["Not sent. Check the connection and try again.", "Hindi naipadala. Tingnan ang koneksyon at subukang muli."] as [string, string];
const viewOnly = ["This account can only look at requests.", "Pagtingin lang ang magagawa ng account na ito."] as [string, string];

/** Sends the request, then opens it so the captain sees that it went out. */
function useSend(boat: number, onSent: () => void) {
  const access = useAccess(), router = useRouter(), finish = useClearWhenLeft(onSent);
  return async (kind: "SR" | "SJR", data: RequisitionData) => {
    const rows = await createRequisition(boat, kind, data);
    const mine = Math.max(...rows.filter((row) => row.kind === kind && row.requested_by === access.email).map((row) => row.id));
    finish();
    router.push(Number.isFinite(mine) ? `${requestUrl(access, boat, kind, mine)}&sent=1` : vesselPath(access, boat, "requisitions"));
  };
}

type Line = { key: number; sku: string; name: string; unit: string; quantity: string; onboard: string; remarks: string };
let lineKey = 0;
const lineFor = (item: { id: string; name: string; unit: string }): Line => ({ key: ++lineKey, sku: item.id, name: item.name, unit: item.unit, quantity: "", onboard: "", remarks: "" });

/** The questions behind the official Requisition Form (SM-023). What is sent fills that form exactly. */
export function CaptainSupplyForm({ boat, prefill, onSent, revise }: Props & { prefill: string[]; revise?: { row: Requisition; onDone: (rows: Requisition[]) => void } }) {
  const access = useAccess(), send = useSend(boat, onSent);
  const say: Say = useWords();
  const { data: stock } = useStock();
  const old = revise?.row.data, oldDepartment = old?.materialForm?.department || "", known = ["Engine", "Deck"].includes(oldDepartment);
  const [lines, setLines] = useState<Line[]>(() => old ? (old.items || []).map((item) => ({ key: ++lineKey, sku: /^REQUEST-\d+$/.test(item.sku) ? "" : item.sku, name: item.name, unit: item.unit, quantity: String(item.quantity), onboard: String(item.current), remarks: item.remarks || "" })) : stockItems.filter((item) => prefill.includes(item.id)).slice(0, 30).map(lineFor));
  const [search, setSearch] = useState(""), [adding, setAdding] = useState(!lines.length);
  const [department, setDepartment] = useState(oldDepartment && !known ? "Other" : oldDepartment), [otherDepartment, setOtherDepartment] = useState(known ? "" : oldDepartment);
  const [addressedTo, setAddressedTo] = useState<string | undefined>(old?.materialForm?.addressedTo), [purpose, setPurpose] = useState<string | undefined>(old?.materialForm?.purpose);
  const [signature, setSignature] = useState<RequestSignature>([]);
  const [requests, setRequests] = useState<Requisition[]>([]);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  useEffect(() => {
    let active = true;
    loadRequisitions(boat).then((rows) => { if (active) setRequests(rows); }).catch(() => { /* Only used for suggestions. */ });
    return () => { active = false; };
  }, [boat]);
  const lastSentTo = requests.find((row) => row.data.materialForm?.addressedTo && row.requested_by === access.email)?.data.materialForm?.addressedTo || "";
  const sendTo = addressedTo ?? lastSentTo;
  const reason = purpose ?? (lines.length ? `Restock ${lines.map((line) => line.name).join(", ")}`.slice(0, 2000) : "");
  const onboard = (line: Line) => remainingOnboard(stock, line.sku, boat) || line.onboard;
  const listed = (line: Line) => remainingOnboard(stock, line.sku, boat) !== "";
  const change = (key: number, value: Partial<Line>) => { setProblem(""); setLines((all) => all.map((line) => line.key === key ? { ...line, ...value } : line)); };
  const add = (line: Line) => { setLines((all) => [...all, line]); setSearch(""); setAdding(false); setProblem(""); };
  const words = search.trim().toLowerCase();
  const results = words ? stockItems.filter((item) => !lines.some((line) => line.sku === item.id) && words.split(/\s+/).every((word) => `${item.name} ${item.category} ${item.id}`.toLowerCase().includes(word))).slice(0, 8) : [];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!lines.length) return setProblem(say(["First add what you need.", "Idagdag muna ang kailangan mo."]));
    for (const line of lines) {
      const wrong = quantityProblem(line.quantity, line.unit);
      if (wrong) return setProblem(`${line.name}: ${say(wrong)}`);
      if (onboard(line) === "" || !(Number(onboard(line)) >= 0)) return setProblem(`${line.name}: ${say(["Enter how many are left onboard. Use 0 if none.", "Ilagay kung ilan pa ang nasa bangka. 0 kung wala."])}`);
      if (!line.unit.trim()) return setProblem(`${line.name}: ${say(["Enter the unit, such as pcs or box.", "Ilagay ang unit, gaya ng pcs o box."])}`);
    }
    const group = department === "Other" ? otherDepartment.trim() : department;
    if (!group) return setProblem(say(["Choose who needs it.", "Piliin kung sino ang nangangailangan."]));
    if (!sendTo.trim()) return setProblem(say(["Write who the request is for.", "Isulat kung para kanino ang hiling."]));
    if (!reason.trim()) return setProblem(say(["Write what it is for.", "Isulat kung para saan."]));
    if (!signatureComplete(signature)) return setProblem(say(["Sign in the box first.", "Pumirma muna sa kahon."]));
    setBusy(true); setProblem("");
    const now = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Manila" }), date = now.slice(0, 10);
    try {
      const data: RequisitionData = {
        title: reason.trim().slice(0, 250), targetDate: date,
        materialForm: { requestDate: date, requestTime: now.slice(11, 16), department: group, addressedTo: sendTo.trim(), purpose: reason.trim(), requestedBy: access.email, signature },
        items: lines.map((line, index) => ({ sku: line.sku || `REQUEST-${index + 1}`, name: line.name, unit: line.unit.trim(), quantity: Number(line.quantity), current: Number(onboard(line)), minimum: 0, remarks: line.remarks.trim() })),
      };
      if (revise) revise.onDone(await resendMaterialRequest(boat, revise.row.id, data));
      else await send("SR", data);
    } catch { setProblem(say(notSent)); setBusy(false); }
  }
  return <div className={`${today.page} ${styles.narrow}`}>
    <BackLink href={revise ? requestUrl(access, boat, "SR", revise.row.id) : vesselPath(access, boat, "requisitions")}>{revise ? say(["Back to the request", "Bumalik sa hiling"]) : say(["Back to Requests", "Bumalik sa mga hiling"])}</BackLink>
    <h1>{revise ? say(["Fix this request", "Itama ang hiling na ito"]) : say(["Ask for supplies", "Humiling ng suplay"])}</h1>
    {revise?.row.data.returned && <div className={styles.issue}><strong>{say(["The office said:", "Sabi ng opisina:"])} {revise.row.data.returned.note}</strong></div>}
    {!mayEdit(access, "vessel-requisitions") ? <Problem>{say(viewOnly)}</Problem> : <form className={styles.form} onSubmit={submit} noValidate>
      <section>
        <h2>1. {say(["What do you need?", "Ano ang kailangan mo?"])}</h2>
        {lines.map((line) => { const sent = openRequestFor(requests.filter((row) => row.id !== revise?.row.id), { id: line.sku || "-", name: line.name, category: "", unit: line.unit }); return <div key={line.key} className={styles.item}>
          <h3>{line.name}</h3>
          {listed(line) && <p>{say([`${onboard(line)} ${line.unit} onboard now`, `${onboard(line)} ${line.unit} ang nasa bangka ngayon`])}</p>}
          {sent && <p data-warning>{say([`Already asked for in SR-${sent.id}.`, `Nahiling na sa SR-${sent.id}.`])}</p>}
          <Amount id={`need-${line.key}`} label={listed(line) ? say([`How many ${line.unit}?`, `Ilang ${line.unit}?`]) : say(["How many?", "Ilan?"])} value={line.quantity} say={say} onChange={(quantity) => change(line.key, { quantity })} />
          {!listed(line) && <><div className={styles.field}><label htmlFor={`unit-${line.key}`}>{say(["Unit, such as pcs, box or liters", "Unit, gaya ng pcs, box o litro"])}</label><input id={`unit-${line.key}`} maxLength={40} value={line.unit} onChange={(event) => change(line.key, { unit: event.target.value })} /></div>
            <Amount id={`left-${line.key}`} label={say(["How many are left onboard?", "Ilan pa ang nasa bangka?"])} value={line.onboard} say={say} onChange={(value) => change(line.key, { onboard: value || "0" })} /></>}
          <div className={styles.field}><label htmlFor={`note-${line.key}`}>{say(["Note (optional)", "Tala (hindi kailangan)"])}</label><input id={`note-${line.key}`} maxLength={1000} value={line.remarks} onChange={(event) => change(line.key, { remarks: event.target.value })} /></div>
          <button type="button" className={styles.link} onClick={() => { setLines((all) => all.filter((other) => other.key !== line.key)); if (lines.length === 1) setAdding(true); }}>{say(["Remove this item", "Alisin ang item na ito"])}</button>
        </div>; })}
        {adding ? <>
          <div className={styles.field}><label htmlFor="find-item">{say(["Type the item name or part number", "I-type ang pangalan o part number"])}</label><input id="find-item" type="search" autoComplete="off" maxLength={250} value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          {words && <ul className={styles.results}>{results.map((item) => { const left = remainingOnboard(stock, item.id, boat); return <li key={item.id}><button type="button" onClick={() => add(lineFor(item))}>{item.name}<small>{left && say([`${left} ${item.unit} onboard`, `${left} ${item.unit} sa bangka`])}</small></button></li>; })}
            <li><button type="button" onClick={() => add({ ...lineFor({ id: "", name: search.trim(), unit: "pcs" }) })}>{say([`Not in the list: ask for “${search.trim()}”`, `Wala sa listahan: humiling ng “${search.trim()}”`])}</button></li></ul>}
        </> : lines.length < 30 && <button type="button" className={styles.secondary} onClick={() => setAdding(true)}>+ {say(["Add another item", "Magdagdag ng iba pa"])}</button>}
      </section>
      <section>
        <h2>2. {say(["Who is it for?", "Para kanino ito?"])}</h2>
        <Choices label={say(["Who needs it?", "Sino ang nangangailangan?"])} value={department} onChange={(value) => { setDepartment(value); setProblem(""); }} options={[{ value: "Engine", label: say(["Engine", "Makina"]) }, { value: "Deck", label: "Deck" }, { value: "Other", label: say(["Other", "Iba pa"]) }]} />
        {department === "Other" && <div className={styles.field}><label htmlFor="department">{say(["Which department?", "Anong departamento?"])}</label><input id="department" maxLength={250} value={otherDepartment} onChange={(event) => setOtherDepartment(event.target.value)} /></div>}
        <div className={styles.field}><label htmlFor="send-to">{say(["Who should receive this request?", "Sino ang tatanggap ng hiling na ito?"])}</label><input id="send-to" maxLength={250} value={sendTo} onChange={(event) => setAddressedTo(event.target.value)} /></div>
        <div className={styles.field}><label htmlFor="purpose">{say(["What is it for?", "Para saan ito?"])}</label><textarea id="purpose" rows={2} maxLength={2000} value={reason} onChange={(event) => setPurpose(event.target.value)} /></div>
      </section>
      <section>
        <h2>3. {say(["Sign with your finger", "Pumirma gamit ang daliri"])}</h2>
        <div className={styles.signature}><RequestSignaturePad signature={signature} onChange={(value) => { setSignature(value); setProblem(""); }} disabled={busy} label="Requested by signature" />
          {signature.length > 0 && <button type="button" className={styles.link} onClick={() => setSignature([])}>{say(["Clear and sign again", "Burahin at pumirma muli"])}</button>}</div>
      </section>
      <Problem>{problem}</Problem>
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Sending…", "Ipinapadala…"]) : say(revise ? ["Send again", "Ipadala muli"] : ["Send to the office", "Ipadala sa opisina"])}</button>
    </form>}
  </div>;
}

const systems: { value: string; label: [string, string] }[] = [
  { value: "Main Engines", label: ["Engine", "Makina"] }, { value: "Twin Z-Drive", label: ["Z-Drive", "Z-Drive"] }, { value: "Towing Winch", label: ["Towing winch", "Towing winch"] },
  { value: "Hull & Rudder", label: ["Hull or rudder", "Katawan o timon"] }, { value: "Safety & Fire", label: ["Safety or fire", "Kaligtasan o sunog"] }, { value: "Other", label: ["Other", "Iba pa"] },
];
export function CaptainRepairForm({ boat, onSent }: Props) {
  const send = useSend(boat, onSent), access = useAccess();
  const say: Say = useWords();
  const [system, setSystem] = useState(""), [title, setTitle] = useState(""), [details, setDetails] = useState("");
  const [priority, setPriority] = useState(""), [day, setDay] = useState(""), [name, setName] = useState(""), [vendor, setVendor] = useState("");
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const addPhotos = async (files: FileList | null) => {
    setProblem("");
    try {
      const added = await Promise.all(Array.from(files || []).slice(0, 5 - photos.length).map(async (file) => { const photo = await shrinkPhoto(file); return { file: photo, url: URL.createObjectURL(photo) }; }));
      setPhotos((all) => [...all, ...added].slice(0, 5));
    } catch { setProblem(say(["This photo cannot be used. Take a new one or choose another.", "Hindi magamit ang larawang ito. Kumuha ng bago o pumili ng iba."])); }
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!system) return setProblem(say(["Choose which part of the boat.", "Piliin kung aling bahagi ng bangka."]));
    if (!title.trim()) return setProblem(say(["Write what needs repair.", "Isulat kung ano ang kailangang kumpunihin."]));
    if (!details.trim()) return setProblem(say(["Describe what is wrong.", "Ilarawan kung ano ang sira."]));
    if (!priority) return setProblem(say(["Choose how urgent it is.", "Piliin kung gaano kaapurahan."]));
    if (!day || day < manilaDay()) return setProblem(say(["Choose a date from today onward.", "Pumili ng petsa mula ngayon."]));
    if (!name.trim()) return setProblem(say(["Write your name or position.", "Isulat ang pangalan o posisyon mo."]));
    setBusy(true); setProblem("");
    try {
      const attachments: { id: string; name: string }[] = [];
      for (const { file } of photos) {
        const upload = new FormData();
        upload.set("boat", String(boat)); upload.set("kind", "SJR"); upload.set("file", file);
        const response = await fetch("/api/requisition-files", { method: "POST", body: upload });
        if (!response.ok) throw new Error("Photo not saved");
        attachments.push(await response.json());
      }
      // The office picks the contractor, the kind of service and the hours, so none of them is guessed here.
      await send("SJR", { title: title.trim(), requestingOfficer: name.trim(), priority, targetDate: day, justification: details.trim(), system, serviceType: "For office to decide", vendor: vendor.trim() || "For office to decide",
        scope: [{ description: title.trim(), hours: 0, system }], attachments });
    } catch { setProblem(say(notSent)); setBusy(false); }
  }
  return <div className={`${today.page} ${styles.narrow}`}>
    <BackLink href={vesselPath(access, boat, "requisitions")}>{say(["Back to Requests", "Bumalik sa mga hiling"])}</BackLink>
    <h1>{say(["Ask for a repair", "Humiling ng pagkumpuni"])}</h1>
    {!mayEdit(access, "vessel-requisitions") ? <Problem>{say(viewOnly)}</Problem> : <form className={styles.form} onSubmit={submit} noValidate>
      <section>
        <h2>1. {say(["What is broken?", "Ano ang sira?"])}</h2>
        <Choices label={say(["Which part of the boat?", "Aling bahagi ng bangka?"])} value={system} onChange={(value) => { setSystem(value); setProblem(""); }} options={systems.map((option) => ({ value: option.value, label: say(option.label) }))} />
        <div className={styles.field}><label htmlFor="repair">{say(["What needs repair?", "Ano ang kailangang kumpunihin?"])}</label><input id="repair" maxLength={250} value={title} onChange={(event) => setTitle(event.target.value)} /></div>
        <div className={styles.field}><label htmlFor="wrong">{say(["What is wrong with it?", "Ano ang problema nito?"])}</label><textarea id="wrong" rows={4} maxLength={2000} value={details} onChange={(event) => setDetails(event.target.value)} /></div>
        {photos.length > 0 && <ul className={styles.photos}>{photos.map((photo, index) => <li key={photo.url}><Image unoptimized src={photo.url} width={130} height={100} alt={say([`Photo ${index + 1}`, `Larawan ${index + 1}`])} /><button type="button" onClick={() => setPhotos((all) => all.filter((other) => other !== photo))}>{say(["Remove", "Alisin"])}</button></li>)}</ul>}
        {photos.length < 5 && <label className={`${styles.secondary} ${styles.upload}`}>{say(["Add photos (optional)", "Magdagdag ng larawan (hindi kailangan)"])}<input type="file" accept="image/*" multiple onChange={(event) => { void addPhotos(event.target.files).finally(() => { event.target.value = ""; }); }} /></label>}
      </section>
      <section>
        <h2>2. {say(["When is it needed?", "Kailan ito kailangan?"])}</h2>
        <Choices label={say(["How urgent is it?", "Gaano ito kaapurahan?"])} value={priority} onChange={(value) => { setPriority(value); setProblem(""); }} options={[{ value: "Urgent", label: say(["Urgent", "Apurahan"]) }, { value: "Routine", label: say(["It can wait", "Puwedeng maghintay"]) }, { value: "Drydock", label: say(["Next drydock", "Sa susunod na drydock"]) }]} />
        <div className={styles.field}><label htmlFor="needed">{say(["Needed by", "Kailangan sa"])}</label><input id="needed" type="date" min={manilaDay()} value={day} onChange={(event) => setDay(event.target.value)} /></div>
      </section>
      <section>
        <h2>3. {say(["Who is asking?", "Sino ang humihiling?"])}</h2>
        <div className={styles.field}><label htmlFor="asker">{say(["Your name or position", "Pangalan o posisyon mo"])}</label><input id="asker" maxLength={250} value={name} onChange={(event) => setName(event.target.value)} /></div>
        <div className={styles.field}><label htmlFor="vendor">{say(["Contractor you suggest (optional)", "Mungkahing contractor (hindi kailangan)"])}</label><input id="vendor" maxLength={250} value={vendor} onChange={(event) => setVendor(event.target.value)} /></div>
      </section>
      <Problem>{problem}</Problem>
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Sending…", "Ipinapadala…"]) : say(["Send to the office", "Ipadala sa opisina"])}</button>
    </form>}
  </div>;
}
