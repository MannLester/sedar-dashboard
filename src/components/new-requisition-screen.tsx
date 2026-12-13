"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createRequisition, loadRequisitions, type RequisitionData, type RequisitionItem, type RequisitionLine } from "@/app/requisition-actions";
import { loadFleet } from "@/app/fleet-actions";
import { useAccess } from "./access-provider";
import { mayEdit } from "@/lib/permissions";
import styles from "./new-requisition-screen.module.css";

type Kind = "SR" | "SJR";
type Scope = RequisitionLine & { title: string };
const currency = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
const dateToday = () => new Date().toLocaleDateString("en-CA");
const blankItem = (): RequisitionItem => ({ sku: "", name: "", quantity: 1, unit: "pcs", unitCost: 0, current: 0, minimum: 0 });
const blankScope = (): Scope => ({ title: "", description: "", system: "Main Engines", serviceType: "Overhaul", vendor: "", hours: 1, cost: 0 });
const systems = ["Main Engines", "Twin Z-Drive", "Towing Winch", "Hull & Rudder", "Safety & Fire"];
const catalog = [
  { name: "15W-40 Marine Lube Oil", sku: "LUBE-15W40", unit: "drums" },
  { name: "Z-Drive Hydraulic Filter", sku: "ZD-HF-001", unit: "pcs" },
  { name: "64mm Polypropylene Hawser", sku: "DECK-064", unit: "m" },
];
const cents = (value: number) => Math.round(value * 100);
const normalizeCost = (raw: string) => {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const [whole = "", ...fraction] = cleaned.split(".");
  const integer = whole.replace(/^0+(?=\d)/, "");
  return fraction.length ? `${integer || "0"}.${fraction.join("").slice(0, 2)}` : integer;
};

function CostInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  return <input
    type="text"
    inputMode="decimal"
    aria-label={label}
    value={editing ?? currency(value)}
    onFocus={() => setEditing(value === 0 ? "" : String(value))}
    onChange={(event) => {
      const next = normalizeCost(event.target.value);
      setEditing(next);
      onChange(next && next !== "." ? Number(next) : 0);
    }}
    onBlur={() => setEditing(null)}
    required
  />;
}

export function NewRequisitionScreen({ boat }: { boat: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const access = useAccess();
  const [kind, setKind] = useState<Kind>(params.get("type") === "SJR" ? "SJR" : "SR");
  const [nextId, setNextId] = useState<number | null>(null);
  const [stock, setStock] = useState<RequisitionItem[]>([]);
  const [workOrders, setWorkOrders] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<RequisitionItem[]>([blankItem()]);
  const [scope, setScope] = useState<Scope[]>([blankScope()]);
  const [priority, setPriority] = useState("Routine");
  const [officer, setOfficer] = useState("");
  const [requiredDate, setRequiredDate] = useState("");
  const [port, setPort] = useState("Batangas Port");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const canEdit = access.id !== "local-demo" && mayEdit(access, kind === "SR" ? "vessel-inventory" : "vessel-maintenance");
  useEffect(() => {
    let active = true;
    Promise.all([loadFleet(), loadRequisitions(boat)]).then(([fleet, requisitions]) => {
      if (!active) return;
      setNextId(Math.max(0, ...requisitions.map((row) => row.id)) + 1);
      setStock(fleet.filter((row) => row.data.boat === boat && row.data.section === "consumables" && row.data.quantity !== undefined)
        .map((row) => ({ stockRecordId: row.id, sku: row.id, name: row.data.name, current: row.data.quantity ?? 0, minimum: row.data.threshold ?? 0, quantity: Math.max(1, (row.data.threshold ?? 0) - (row.data.quantity ?? 0)), unit: row.data.detail || "pcs", unitCost: 0 })));
      setWorkOrders(fleet.filter((row) => row.data.boat === boat && row.data.section === "parts").map((row) => ({ id: row.id, name: row.data.name })));
    }).catch(() => { if (active) setError("Unable to load vessel records. Reload and try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [boat]);
  const itemTotal = items.reduce((sum, item) => sum + item.quantity * cents(item.unitCost), 0) / 100;
  const scopeTotal = scope.reduce((sum, line) => sum + cents(line.cost), 0) / 100;
  const updateItem = (index: number, change: Partial<RequisitionItem>) => setItems((old) => old.map((item, i) => i === index ? { ...item, ...change } : item));
  const updateScope = (index: number, change: Partial<Scope>) => setScope((old) => old.map((line, i) => i === index ? { ...line, ...change } : line));
  const save = async (draft: boolean) => {
    if (!canEdit || busy || loading || !formRef.current) return;
    if (!draft && !formRef.current.reportValidity()) return;
    const form = new FormData(formRef.current);
    const title = String(form.get("title") || "").trim();
    if (!title) { setError("Enter a requisition title before saving."); return; }
    if (!draft && (kind === "SR" ? items.some((item) => !item.name.trim() || !item.sku.trim() || !Number.isInteger(item.quantity) || item.quantity < 1) :
      scope.some((line) => !line.title.trim() || !line.vendor?.trim() || line.hours <= 0))) {
      setError("Complete every requested item or scope task before submitting."); return;
    }
    const data: RequisitionData = {
      title,
      requestingOfficer: String(form.get("officer") || "").trim(),
      priority,
      targetDate: String(form.get("required") || ""),
      deliveryPort: String(form.get("port") || "Batangas Port"),
      pmsReference: String(form.get("pms") || ""),
      justification: String(form.get("justification") || ""),
      ...(kind === "SR" ? { category: String(form.get("category") || "Engine Spares"), items } :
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
      router.push(`/boats/${boat}/requisitions?created=${draft ? "draft" : "submitted"}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save requisition.");
    } finally { setBusy(false); }
  };
  return <section className={styles.page} aria-label="New requisition request">
    <div className={styles.header}><p className={styles.eyebrow}>FLEET OPERATIONS · REQUISITION REQUEST</p><h1>New Requisition Request</h1><p>Create a materials request or contractor job for M/TUG Sedar {boat}.</p></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {!canEdit && <p className={styles.warning} role="status">This vessel is view-only. Edit permission is required to save requests.</p>}
    <form ref={formRef} onSubmit={(event) => { event.preventDefault(); void save(false); }} className={styles.layout}>
      <div className={styles.main}>
        <div className={styles.switcher} role="group" aria-label="Requisition type">
          <button type="button" aria-pressed={kind === "SR"} onClick={() => { setKind("SR"); setPriority("Routine"); }}>
            <span className={styles.typeMark} aria-hidden="true">SR</span>
            <strong>Ship Requisition (SR)</strong>
            <span>Materials, spares, lube oil & onboard consumables</span>
            <small>SR-{new Date().getFullYear()}-XXX</small>
          </button>
          <button type="button" aria-pressed={kind === "SJR"} onClick={() => { setKind("SJR"); setPriority("Routine"); }}>
            <span className={styles.typeMark} aria-hidden="true">SJR</span>
            <strong>Ship Job Requisition (SJR)</strong>
            <span>External repairs, servicing & technical work</span>
            <small>SJR-{new Date().getFullYear()}-XXX</small>
          </button>
        </div>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>01 · REQUEST DETAILS</p><h2>General & Operational Details</h2></div><div className={styles.badges}><span>Document No. <strong>{kind}-{new Date().getFullYear()}-{nextId === null ? "Pending" : String(nextId).padStart(3, "0")}*</strong></span><span>Vessel <strong>M/TUG Sedar {boat}</strong></span></div></div><p className={styles.hint}>*Preview number; the final document number is assigned when saved.</p><div className={styles.fields}><label className={styles.wide}>Requisition Title<input name="title" placeholder={kind === "SR" ? "e.g. Main engine lube oil replenishment" : "e.g. Port Z-Drive seal replacement"} required maxLength={250} /></label><label>Requesting Officer / Rank<input name="officer" placeholder="Chief Engineer" value={officer} onChange={(event) => setOfficer(event.target.value)} required /></label><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)} className={priority === "Urgent" ? styles.urgent : undefined}><option>Routine</option><option>Urgent</option><option>Drydock</option></select></label><label>Required By Date<input name="required" type="date" min={dateToday()} value={requiredDate} onChange={(event) => setRequiredDate(event.target.value)} required /></label><label>Port / Location<input name="port" value={port} onChange={(event) => setPort(event.target.value)} required /></label><label className={styles.wide}>Link to PMS Work Order / Defect (optional)<select name="pms"><option value="">No linked work order</option>{workOrders.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>{kind === "SR" && <label>Purchase Category<select name="category"><option>Lube Oil & Fluids</option><option>Engine Spares</option><option>Deck & Mooring Gear</option><option>Safety & PPE</option></select></label>}</div></section>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>02 · {kind === "SR" ? "MATERIALS & SPARES" : "CONTRACTOR SCOPE"}</p><h2>{kind === "SR" ? "Requested Items" : "Scope of Work"}</h2></div>{kind === "SR" && <button type="button" className={styles.secondary} onClick={() => { const low = stock.filter((item) => item.current < item.minimum); if (low.length) setItems(low.map((item) => ({ ...item, quantity: Math.max(1, item.minimum - item.current) }))); else setError("No low-stock inventory items are available to quick-fill."); }}>Quick-Fill Low Stock Items</button>}</div>{kind === "SR" ? <>
          <datalist id="requisition-catalog">{[...catalog, ...stock].map((item) => <option key={item.sku} value={item.name}>{item.sku}</option>)}</datalist>
          {items.map((item, index) => <div className={styles.item} key={index}><div className={styles.itemTitle}><strong>Item {index + 1}</strong><button type="button" className={styles.remove} disabled={items.length === 1} onClick={() => setItems(items.filter((_, i) => i !== index))}>Remove</button></div><div className={styles.itemFields}><label className={styles.itemName}>Item Name<input list="requisition-catalog" value={item.name} onChange={(event) => { const match = [...stock, ...catalog].find((entry) => entry.name === event.target.value); updateItem(index, match ? { ...match, unitCost: item.unitCost, quantity: item.quantity } : { name: event.target.value, stockRecordId: undefined }); }} required /></label><label>SKU<input value={item.sku} onChange={(event) => updateItem(index, { sku: event.target.value, stockRecordId: undefined })} required /></label><div className={styles.stock}>Current / Minimum <strong>{item.current.toLocaleString()} / {item.minimum.toLocaleString()}</strong>{item.current < item.minimum && <span>Low Stock</span>}</div><label>Requested Qty<input type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })} required /></label><label>Unit<select value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })}><option>pcs</option><option>drums</option><option>L</option><option>m</option></select></label><label>Est. Unit Cost (₱)<CostInput label={`Est. Unit Cost (₱) for item ${index + 1}`} value={item.unitCost} onChange={(unitCost) => updateItem(index, { unitCost })} /></label><div className={styles.subtotal}>Line Subtotal<strong>{currency(item.quantity * cents(item.unitCost) / 100)}</strong></div></div></div>)}
          <button type="button" className={styles.secondary} onClick={() => setItems([...items, blankItem()])}>+ Add Item Row</button>
        </> : <>{scope.map((line, index) => <div className={styles.item} key={index}><div className={styles.itemTitle}><strong>Work Task {index + 1}</strong><button type="button" className={styles.remove} disabled={scope.length === 1} onClick={() => setScope(scope.filter((_, i) => i !== index))}>Remove</button></div><div className={styles.fields}><label className={styles.wide}>Work Task Title<input value={line.title} onChange={(event) => updateScope(index, { title: event.target.value })} required /></label><label>Vessel System<select value={line.system} onChange={(event) => updateScope(index, { system: event.target.value })}>{systems.map((value) => <option key={value}>{value}</option>)}</select></label><label>Service Category<select value={line.serviceType} onChange={(event) => updateScope(index, { serviceType: event.target.value })}><option>Overhaul</option><option>Welding/Fabrication</option><option>Calibration</option><option>Drydocking</option></select></label><label>Suggested Vendor / Contractor<input value={line.vendor} onChange={(event) => updateScope(index, { vendor: event.target.value })} required /></label><label>Est. Duration / Hours<input type="number" min=".5" step=".5" value={line.hours} onChange={(event) => updateScope(index, { hours: Number(event.target.value) })} required /></label><label>Est. Cost (₱)<CostInput label={`Est. Cost (₱) for task ${index + 1}`} value={line.cost} onChange={(cost) => updateScope(index, { cost })} /></label><label className={styles.wide}>Work Description<textarea value={line.description} onChange={(event) => updateScope(index, { description: event.target.value })} rows={2} /></label></div></div>)}<button type="button" className={styles.secondary} onClick={() => setScope([...scope, blankScope()])}>+ Add Scope Item</button></>}</section>
        <section className={styles.card}><div className={styles.cardHead}><div><p className={styles.eyebrow}>03 · SUPPORTING CONTEXT</p><h2>Technical Justification & Supporting Files</h2></div></div><label>Operational Justification / Defect Notes<textarea name="justification" placeholder="Describe the operational need or defect…" rows={5} required={kind === "SJR"} /></label><label className={styles.dropzone}>Upload inspection photos or quotes <span>PNG, JPG, WEBP or PDF · up to 5 MB each · max 5 files</span><input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { const incoming = Array.from(event.target.files ?? []); if ([...files, ...incoming].length > 5 || incoming.some((file) => file.size > 5000000)) setError("Choose up to five files, each no larger than 5 MB."); else { setFiles([...files, ...incoming]); setError(""); } event.target.value = ""; }} /></label><div className={styles.chips}>{files.map((file, index) => <span key={`${file.name}-${index}`}>{file.name} <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}>×</button></span>)}</div></section>
      </div>
      <aside className={styles.summary}>
        <div className={styles.summaryTop}>
          <p>ESTIMATED TOTAL</p>
          <strong>{currency(kind === "SR" ? itemTotal : scopeTotal)}</strong>
          <div><span>{kind === "SR" ? items.length : scope.length} {kind === "SR" ? "items" : "tasks"}</span><span className={priority === "Urgent" ? styles.priorityUrgent : styles.priority}>{priority}</span></div>
        </div>
        <div className={styles.summaryBody}>
          <div className={styles.preview}>
            <p className={styles.eyebrow}>LIVE REQUISITION PREVIEW</p>
            <dl>
              <div><dt>Document</dt><dd>{kind === "SR" ? "Ship Requisition" : "Ship Job Requisition"} · {kind}-{new Date().getFullYear()}-{nextId === null ? "Pending" : String(nextId).padStart(3, "0")}*</dd></div>
              <div><dt>Vessel</dt><dd>M/TUG Sedar {boat}</dd></div>
              <div><dt>Requesting Officer</dt><dd>{officer.trim() || "Not entered"}</dd></div>
              <div><dt>Required By</dt><dd>{requiredDate || "Not selected"}</dd></div>
              <div><dt>Port / Location</dt><dd>{port.trim() || "Not entered"}</dd></div>
            </dl>
            <h3>{kind === "SR" ? "Line Items" : "Scope Summary"}</h3>
            <ul className={styles.previewLines}>
              {kind === "SR" ? items.map((item, index) => <li key={index}><span><strong>{item.name || `Item ${index + 1}`}</strong><small>{item.quantity.toLocaleString()} {item.unit}</small></span><b>{currency(item.quantity * cents(item.unitCost) / 100)}</b></li>)
                : scope.map((line, index) => <li key={index}><span><strong>{line.title || `Work Task ${index + 1}`}</strong><small>{line.hours.toLocaleString()} hrs</small></span><b>{currency(line.cost)}</b></li>)}
            </ul>
          </div>
          <div className={styles.routing}><p className={styles.eyebrow}>APPROVAL ROUTING</p><ol><li>Vessel Chief Engineer</li><li>Technical Superintendent</li><li>Fleet Purchasing</li></ol></div>
          <div className={styles.summaryActions}><button type="submit" className={styles.primary} disabled={!canEdit || busy || loading}>{busy ? "Saving…" : "Submit Requisition →"}</button><button type="button" className={styles.secondary} disabled={!canEdit || busy || loading} onClick={() => void save(true)}>Save as Draft</button><Link href={`/boats/${boat}/requisitions`}>Cancel</Link></div>
        </div>
      </aside>
    </form>
  </section>;
}
