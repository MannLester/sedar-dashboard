"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createRequisition, loadRequisitions, type RequisitionData, type RequisitionItem, type RequisitionLine } from "@/app/requisition-actions";
import { loadFleet } from "@/app/fleet-actions";
import { useAccess } from "./access-provider";
import { mayEdit, vesselPath } from "@/lib/permissions";
import { useClearWhenLeft } from "./use-clear-when-left";
import { CaptainRepairForm, CaptainSupplyForm } from "./captain-request-forms";
import { MaterialRequisitionForm } from "./material-requisition-form";
import styles from "./new-requisition-screen.module.css";

type Kind = "SR" | "SJR";
type Scope = RequisitionLine & { title: string };
type RequestForm = {
  kind: Kind;
  title: string;
  officer: string;
  priority: string;
  requiredDate: string;
  port: string;
  pmsReference: string;
  justification: string;
  items: RequisitionItem[];
  scope: Scope[];
  files: File[];
};
const dateToday = () => new Date().toLocaleDateString("en-CA");
const blankItem = (): RequisitionItem => ({ sku: "", name: "", quantity: 1, unit: "pcs", category: "Lube Oil & Fluids", current: 0, minimum: 0 });
const blankScope = (): Scope => ({ title: "", description: "", system: "Main Engines", serviceType: "Overhaul", vendor: "", hours: 1 });
const systems = ["Main Engines", "Twin Z-Drive", "Towing Winch", "Hull & Rudder", "Safety & Fire"];
const catalog = [
  { name: "15W-40 Marine Lube Oil", sku: "LUBE-15W40", unit: "drums" },
  { name: "Z-Drive Hydraulic Filter", sku: "ZD-HF-001", unit: "pcs" },
  { name: "64mm Polypropylene Hawser", sku: "DECK-064", unit: "m" },
];
const num = (value: string | number) => parseFloat(String(value).replace(/,/g, "")) || 0;

export function NewRequisitionScreen({ boat }: { boat: number }) {
  const params = useSearchParams();
  // Next.js keeps a page it left in memory. A request that was sent must not come back filled in and signed.
  const [sent, setSent] = useState(0);
  const onSent = useCallback(() => setSent((count) => count + 1), []);
  const key = `${params}:${sent}`;
  const access = useAccess();
  if (access.assignedVessel) return params.get('type') === 'SJR' ? <CaptainRepairForm key={key} boat={boat} onSent={onSent} /> : <CaptainSupplyForm key={key} boat={boat} onSent={onSent} prefill={params.getAll('item')} />;
  return params.get('type') === 'SJR' ? <JobRequisitionScreen key={key} boat={boat} onSent={onSent} /> : <MaterialRequisitionForm key={key} onSent={onSent} boat={boat} prefill={params.getAll('item')} />;
}
function JobRequisitionScreen({ boat, onSent }: { boat: number; onSent: () => void }) {
  const finish = useClearWhenLeft(onSent);
  const router = useRouter();
  const params = useSearchParams();
  const access = useAccess();
  const [form, setForm] = useState<RequestForm>(() => ({
    kind: params.get("type") === "SJR" ? "SJR" : "SR",
    title: "", officer: "", priority: "Routine", requiredDate: "",
    port: "Batangas Port", pmsReference: "",
    justification: "", items: [blankItem()], scope: [blankScope()], files: [],
  }));
  const [nextId, setNextId] = useState<number | null>(null);
  const [stock, setStock] = useState<RequisitionItem[]>([]);
  const [workOrders, setWorkOrders] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const { kind, title, officer, priority, requiredDate, port, pmsReference, justification, items, scope, files } = form;
  const canEdit = access.id !== "local-demo" && mayEdit(access, access.assignedVessel ? "vessel-requisitions" : kind === "SR" ? "vessel-inventory" : "vessel-maintenance");
  useEffect(() => {
    let active = true;
    Promise.all([loadFleet(), loadRequisitions(boat)]).then(([fleet, requisitions]) => {
      if (!active) return;
      setNextId(Math.max(0, ...requisitions.map((row) => row.id)) + 1);
      setStock(fleet.filter((row) => row.data.boat === boat && row.data.section === "consumables" && row.data.quantity !== undefined)
        .map((row) => ({ stockRecordId: row.id, sku: row.id, name: row.data.name, current: row.data.quantity ?? 0, minimum: row.data.threshold ?? 0, quantity: Math.max(1, (row.data.threshold ?? 0) - (row.data.quantity ?? 0)), unit: row.data.detail || "pcs" })));
      setWorkOrders(fleet.filter((row) => row.data.boat === boat && row.data.section === "parts").map((row) => ({ id: row.id, name: row.data.name })));
    }).catch(() => { if (active) setError("Unable to load vessel records. Reload and try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [boat]);
  const update = <K extends keyof RequestForm>(key: K, value: RequestForm[K]) => setForm((old) => ({ ...old, [key]: value }));
  const updateItem = (index: number, change: Partial<RequisitionItem>) => setForm((old) => ({ ...old, items: old.items.map((item, i) => i === index ? { ...item, ...change } : item) }));
  const updateScope = (index: number, change: Partial<Scope>) => setForm((old) => ({ ...old, scope: old.scope.map((line, i) => i === index ? { ...line, ...change } : line) }));
  const save = async (draft: boolean) => {
    if (!canEdit || busy || loading || !formRef.current) return;
    if (!draft && !formRef.current.reportValidity()) return;
    if (!title) { setError("Enter a requisition title before saving."); return; }
    if (!draft && (kind === "SR" ? items.some((item) => !item.name.trim() || !item.sku.trim() || !Number.isInteger(item.quantity) || item.quantity < 1) :
      scope.some((line) => !line.title.trim() || !line.vendor?.trim() || line.hours <= 0))) {
      setError("Complete every requested item or scope task before submitting."); return;
    }
    const data: RequisitionData = {
      title: title.trim(),
      requestingOfficer: officer.trim(),
      priority,
      targetDate: requiredDate,
      deliveryPort: port,
      pmsReference,
      justification,
      ...(kind === "SR" ? { category: items[0]?.category || "Engine Spares", items } :
        { system: scope[0]?.system || "Main Engines", serviceType: scope[0]?.serviceType || "Overhaul",
          vendor: scope[0]?.vendor || "", scope: scope.map((line) => ({ ...line, description: line.title + (line.description ? ` · ${line.description}` : "") })) }),
    };
    setBusy(true); setError("");
    try {
      const attachments: { id: string; name: string }[] = [];
      for (const file of files) {
        const upload = new FormData();
        upload.set("boat", String(boat)); upload.set("kind", kind); upload.set("file", file);
        const response = await fetch("/api/requisition-files", { method: "POST", body: upload });
        if (!response.ok) throw new Error(await response.text());
        attachments.push(await response.json());
      }
      await createRequisition(boat, kind, { ...data, attachments }, draft);
      finish();
      router.push(`${vesselPath(access, boat, "requisitions")}?created=${draft ? "draft" : "submitted"}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save requisition.");
      setBusy(false);
    }
  };
  return <section className={styles.page} aria-label="New requisition request">
    <div className={styles.header}><p className={styles.eyebrow}>FLEET OPERATIONS · REQUISITION REQUEST</p><h1>New Requisition Request</h1><p>Create a materials request or contractor job for M/TUG Sedar {boat}.</p></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {!canEdit && <p className={styles.warning} role="status">This vessel is view-only. Edit permission is required to save requests.</p>}
    <form ref={formRef} onSubmit={(event) => { event.preventDefault(); void save(false); }} className={styles.layout}>
      <div className={styles.main}>
        <div className={styles.switcher} role="group" aria-label="Requisition type">
          <button type="button" aria-pressed={kind === "SR"} onClick={() => router.push(`${vesselPath(access, boat, "requisitions")}/new?type=SR`)}>
            <span className={styles.typeMark} aria-hidden="true">SR</span>
            <strong>Ship Requisition (SR)</strong>
            <span>Materials, spares, lube oil & onboard consumables</span>
            <small>SR-{new Date().getFullYear()}-XXX</small>
          </button>
          <button type="button" aria-pressed={kind === "SJR"} onClick={() => setForm((old) => ({ ...old, kind: "SJR" }))}>
            <span className={styles.typeMark} aria-hidden="true">SJR</span>
            <strong>Ship Job Requisition (SJR)</strong>
            <span>External repairs, servicing & technical work</span>
            <small>SJR-{new Date().getFullYear()}-XXX</small>
          </button>
        </div>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>01 · REQUEST DETAILS</p><h2>General & Operational Details</h2></div><div className={styles.badges}><span>Document No. <strong>{kind}-{new Date().getFullYear()}-{nextId === null ? "Pending" : String(nextId).padStart(3, "0")}*</strong></span><span>Vessel <strong>M/TUG Sedar {boat}</strong></span></div></div><p className={styles.hint}>*Preview number; the final document number is assigned when saved.</p><div className={styles.fields}><label className={styles.wide}>Requisition Title<input name="title" value={title} onChange={(event) => update("title", event.target.value)} placeholder={kind === "SR" ? "e.g. Main engine lube oil replenishment" : "e.g. Port Z-Drive seal replacement"} required maxLength={250} /></label><label>Requesting Officer / Rank<input name="officer" placeholder="Chief Engineer" value={officer} onChange={(event) => update("officer", event.target.value)} required /></label><label>Priority<select value={priority} onChange={(event) => update("priority", event.target.value)} className={priority === "Urgent" ? styles.urgent : undefined}><option>Routine</option><option>Urgent</option><option>Drydock</option></select></label><label>Required By Date<input name="required" type="date" min={dateToday()} value={requiredDate} onChange={(event) => update("requiredDate", event.target.value)} required /></label><label>Port / Location<input name="port" value={port} onChange={(event) => update("port", event.target.value)} required /></label><label className={styles.wide}>Link to PMS Work Order / Defect (optional)<select name="pms" value={pmsReference} onChange={(event) => update("pmsReference", event.target.value)}><option value="">No linked work order</option>{workOrders.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label></div></section>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>02 · {kind === "SR" ? "MATERIALS & SPARES" : "CONTRACTOR SCOPE"}</p><h2>{kind === "SR" ? "Requested Items" : "Scope of Work"}</h2></div>{kind === "SR" && <button type="button" className={styles.secondary} onClick={() => { const low = stock.filter((item) => item.current < item.minimum); if (low.length) update("items", low.map((item) => ({ ...item, quantity: Math.max(1, item.minimum - item.current) }))); else setError("No low-stock inventory items are available to quick-fill."); }}>Quick-Fill Low Stock Items</button>}</div>{kind === "SR" ? <>
          <datalist id="requisition-catalog">{[...catalog, ...stock].map((item) => <option key={item.sku} value={item.name}>{item.sku}</option>)}</datalist>
          {items.map((item, index) => <div className={styles.item} key={index}>
            <div className={styles.itemTitle}><strong>Item {index + 1}</strong><button type="button" className={styles.remove} disabled={items.length === 1} onClick={() => update("items", items.filter((_, i) => i !== index))}>Remove</button></div>
            <div className={styles.itemFields}>
              <label className={styles.itemName}>Item Name<input list="requisition-catalog" value={item.name} onChange={(event) => {
                const match = [...stock, ...catalog].find((entry) => entry.name === event.target.value);
                updateItem(index, match ? { ...match, quantity: item.quantity, unitCost: undefined } : { name: event.target.value, stockRecordId: undefined });
              }} required /></label>
              <label>SKU<input value={item.sku} onChange={(event) => updateItem(index, { sku: event.target.value, stockRecordId: undefined })} required /></label>
              <label>Category<select value={item.category || "Lube Oil & Fluids"} onChange={(event) => updateItem(index, { category: event.target.value })}><option>Lube Oil & Fluids</option><option>Engine Spares</option><option>Deck & Mooring Gear</option><option>Safety & PPE</option></select></label>
              <div className={styles.stock}>Current Stock / Min Level<strong>{item.current.toLocaleString()} / {item.minimum.toLocaleString()}</strong>{item.current < item.minimum && <span>Low Stock</span>}</div>
              <label>Requested Qty<input type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: num(event.target.value) })} required /></label>
              <label>Unit<select value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })}><option>pcs</option><option>drums</option><option>L</option><option>m</option></select></label>
            </div>
          </div>)}
          <button type="button" className={styles.secondary} onClick={() => update("items", [...items, blankItem()])}>+ Add Item Row</button>
        </> : <>{scope.map((line, index) => <div className={styles.item} key={index}>
          <div className={styles.itemTitle}><strong>Work Task {index + 1}</strong><button type="button" className={styles.remove} disabled={scope.length === 1} onClick={() => update("scope", scope.filter((_, i) => i !== index))}>Remove</button></div>
          <div className={styles.fields}>
            <label className={styles.wide}>Work Task Title<input value={line.title} onChange={(event) => updateScope(index, { title: event.target.value })} required /></label>
            <label>Vessel System<select value={line.system} onChange={(event) => updateScope(index, { system: event.target.value })}>{systems.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>Service Category<select value={line.serviceType} onChange={(event) => updateScope(index, { serviceType: event.target.value })}><option>Overhaul</option><option>Welding/Fabrication</option><option>Calibration</option><option>Drydocking</option></select></label>
            <label>Suggested Vendor / Contractor<input value={line.vendor} onChange={(event) => updateScope(index, { vendor: event.target.value })} required /></label>
            <label>Est. Duration / Hours<input type="number" min=".5" step=".5" value={line.hours} onChange={(event) => updateScope(index, { hours: num(event.target.value) })} required /></label>
            <label className={styles.wide}>Work Description<textarea value={line.description} onChange={(event) => updateScope(index, { description: event.target.value })} rows={2} /></label>
          </div>
        </div>)}<button type="button" className={styles.secondary} onClick={() => update("scope", [...scope, blankScope()])}>+ Add Scope Item</button></>}</section>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>03 · SUPPORTING CONTEXT</p><h2>Technical Justification & Supporting Files</h2></div></div><label>Operational Justification / Defect Notes<textarea name="justification" value={justification} onChange={(event) => update("justification", event.target.value)} placeholder="Describe the operational need or defect…" rows={5} required={kind === "SJR"} /></label><label className={styles.dropzone}>Upload inspection photos or quotes <span>PNG, JPG, WEBP or PDF · up to 5 MB each · max 5 files</span><input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { const incoming = Array.from(event.target.files ?? []); if ([...files, ...incoming].length > 5 || incoming.some((file) => file.size > 5000000)) setError("Choose up to five files, each no larger than 5 MB."); else { update("files", [...files, ...incoming]); setError(""); } event.target.value = ""; }} /></label><div className={styles.chips}>{files.map((file, index) => <span key={`${file.name}-${index}`}>{file.name} <button type="button" aria-label={`Remove ${file.name}`} onClick={() => update("files", files.filter((_, i) => i !== index))}>×</button></span>)}</div></section>
      </div>
      <aside className={styles.summary}>
        <div className={styles.summaryTop}>
          <p>{kind === "SR" ? "LINE ITEMS" : "SCOPE COUNT"}</p>
          <strong>{kind === "SR" ? items.length : scope.length} {kind === "SR" ? (items.length === 1 ? "item" : "items") : (scope.length === 1 ? "task" : "tasks")}</strong>
          <div><span className={styles.pricingNote}>Cost: Priced by Purchasing / Quotation</span><span className={priority === "Urgent" ? styles.priorityUrgent : styles.priority}>{priority}</span></div>
        </div>
        <div className={styles.summaryBody}>
          <div className={styles.preview}>
            <p className={styles.eyebrow}>LIVE REQUISITION RECEIPT</p>
            <div className={styles.receiptHead}><span className={styles.receiptBadge}>{kind === "SR" ? "SR · MATERIAL" : "SJR · SHIP JOB"}</span><strong>{kind}-{new Date().getFullYear()}-{nextId === null ? "Pending" : String(nextId).padStart(3, "0")}*</strong></div>
            <dl>
              <div><dt>Vessel</dt><dd>M/TUG Sedar {boat}</dd></div>
              <div><dt>Title</dt><dd>{title.trim() || "Untitled requisition"}</dd></div>
              <div><dt>Requester</dt><dd>{officer.trim() || "Not entered"}</dd></div>
              <div><dt>Required Date</dt><dd>{requiredDate || "Not selected"}</dd></div>
              <div><dt>Port / Location</dt><dd>{port.trim() || "Not entered"}</dd></div>
              {pmsReference && <div><dt>Linked PMS</dt><dd>{workOrders.find((row) => row.id === pmsReference)?.name || pmsReference}</dd></div>}
            </dl>
            <h3>{kind === "SR" ? "Line Items" : "Scope Summary"}</h3>
            <ul className={styles.previewLines}>
              {kind === "SR" ? items.map((item, index) => <li key={index}><span><strong>{item.name.trim() || `Untitled Item #${index + 1}`}</strong><small>{num(item.quantity).toLocaleString()} {item.unit} · Stock {item.current.toLocaleString()} / Min {item.minimum.toLocaleString()}</small></span></li>)
                : scope.map((line, index) => <li key={index}><span><strong>{line.title.trim() || `Untitled Task #${index + 1}`}</strong><small>{num(line.hours).toLocaleString()} hrs · {line.system}</small></span></li>)}
            </ul>
            <div className={styles.receiptRemarks}><strong>Technical Justification / Remarks</strong><p>{justification.trim() || "No remarks entered yet."}</p></div>
          </div>
          <div className={styles.routing}><p className={styles.eyebrow}>APPROVAL ROUTING</p><ol><li>Vessel Chief Engineer</li><li>Technical Superintendent</li><li>Fleet Purchasing</li></ol></div>
          <div className={styles.summaryActions}><button type="submit" className={styles.primary} disabled={!canEdit || busy || loading}>{busy ? "Saving…" : "Submit Requisition →"}</button><button type="button" className={styles.secondary} disabled={!canEdit || busy || loading} onClick={() => void save(true)}>Save as Draft</button><Link href={vesselPath(access, boat, "requisitions")}>Cancel</Link></div>
        </div>
      </aside>
    </form>
  </section>;
}
