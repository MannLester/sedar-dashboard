"use client";
import { StatusBadge } from "./status-badge";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { advanceRequisition, createRequisition, loadRequisitions, saveReleaseDate, type Requisition, type RequisitionData, type RequisitionItem, type RequisitionLine } from "@/app/requisition-actions";
import { loadFleet } from "@/app/fleet-actions";
import { useAccess } from "./access-provider";
import { mayEdit, vesselPath } from "@/lib/permissions";
import { personName } from "@/lib/signing";
import { ShellIcon } from "./shell-icon";
import { materialRequestStatuses, onForm, repairStatuses, requestStatus, materialRequestStatus, matchesMaterialRequest } from "@/lib/material-request";
import { DeliveryStockNote } from "./delivery-stock-note";
import { DeliveryEvidence } from "./delivery-evidence";
import { MaterialRequestTimeline } from "./material-request-timeline";
import { JobRequisitionForm, JobRequisitionPaper } from "./job-requisition-form";
import { SentBackNotes, SignPanel } from "./sign-panel";
import { MaterialRequisitionForm } from "./material-requisition-form";
import styles from "./vessel-requisitions.module.css";

type Kind = "SJR" | "SR";
type PricedItem = RequisitionItem & { unitCost: number };
type PricedLine = RequisitionLine & { cost: number };
const categories = ["Lube Oil & Fluids", "Engine Spares", "Deck & Mooring Gear", "Safety & PPE"];
const systems = ["Main Engines", "Twin Z-Drive", "Towing Winch & Hydraulics", "Safety & Pumps", "Electrical", "Hull & Drydock"];
const currency = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
const today = () => new Date().toLocaleDateString("en-CA");
const blankItem = (): PricedItem => ({ sku: "", name: "", quantity: 1, unit: "pcs", unitCost: 0, current: 0, minimum: 0 });
const blankLine = (): PricedLine => ({ description: "", hours: 1, cost: 0 });
const number = (row: Requisition) => `${row.kind}-${new Date(row.created_at).getFullYear()}-${String(row.id).padStart(3, "0")}`;

export function VesselRequisitions({ boat }: { boat: number }) {
  const params = useSearchParams();
  const created = params.get("created");
  const wanted = Number(params.get("request"));
  const access = useAccess();
  const [kind, setKind] = useState<Kind>(params.get("type") === "SR" ? "SR" : "SJR");
  const [rows, setRows] = useState<Requisition[]>([]);
  const [stock, setStock] = useState<PricedItem[]>([]);
  const [pms, setPms] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Requisition | null>(null);
  const [fixing, setFixing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [items, setItems] = useState<PricedItem[]>([blankItem()]);
  const [scope, setScope] = useState<PricedLine[]>([blankLine()]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const canEdit = (type: Kind) => access.id !== "local-demo" && mayEdit(access, access.assignedVessel ? "vessel-requisitions" : type === "SJR" ? "vessel-maintenance" : "vessel-inventory");
  useEffect(() => {
    let active = true;
    Promise.all([loadRequisitions(boat), loadFleet()]).then(([requisitions, fleet]) => {
      if (!active) return;
      setRows(requisitions);
      // A link from another page can open one request straight away.
      const linked = wanted ? requisitions.find((row) => row.id === wanted) : undefined;
      if (linked) { setKind(linked.kind); setSelected(linked); }
      setStock(fleet.filter((row) => row.data.boat === boat && row.data.section === "consumables" && row.data.quantity !== undefined)
        .map((row) => ({ stockRecordId: row.id, sku: row.id, name: row.data.name, current: row.data.quantity ?? 0, minimum: row.data.threshold ?? 0, quantity: Math.max(1, (row.data.threshold ?? 0) - (row.data.quantity ?? 0)), unit: row.data.detail || "pcs", unitCost: 0 })));
      setPms(fleet.filter((row) => row.data.boat === boat && row.data.section === "parts").map((row) => ({ id: row.id, name: row.data.name })));
    }).catch(() => { if (active) setError("Unable to load requisitions. Reload to try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [boat, wanted]);
  const [from,setFrom] = useState(''); const [to,setTo] = useState('');
  useEffect(()=>{
    let active=true;
    const refresh=()=>{if(document.visibilityState !== 'visible')return;loadRequisitions(boat).then(fresh=>{if(active){setRows(fresh);setSelected(previous=>previous?fresh.find(row=>row.id===previous.id)||previous:null);}}).catch(()=>{if(active)setError('Unable to refresh requests. Reload to retry.');});};
    const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[boat,kind]);
  const current = rows.filter((row) => row.kind === kind);
  const visible = current.filter((row) => kind === "SR" ? matchesMaterialRequest(row,{query:search,status:filter,from,to}) : (filter === "All" || (filter === "Pending Approval" ? row.status === filter : requestStatus(row) === filter)) &&
    `${number(row)} ${row.data.title} ${row.data.category ?? row.data.system}`.toLowerCase().includes(search.toLowerCase()));
  const summaryFilters = kind === 'SR' ? ['All','Submitted','Approved','Completed'] : ['All','Pending Approval','Approved','Completed'];
  const selectSummary = (index:number) => {setFilter(summaryFilters[index]);setSearch('');setFrom('');setTo('');};
  const total = (data: RequisitionData, type: Kind) => type === "SJR"
    ? (data.scope ?? []).reduce((sum, line) => sum + (line.cost ?? 0), 0)
    : (data.items ?? []).reduce((sum, item) => sum + item.quantity * (item.unitCost ?? 0), 0);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit(kind) || busy) return;
    const form = new FormData(event.currentTarget);
    const data: RequisitionData = {
      title: String(form.get("title") ?? "").trim(),
      targetDate: String(form.get("date") ?? ""),
      ...(kind === "SJR" ? {
        system: String(form.get("system")), serviceType: String(form.get("serviceType")),
        priority: String(form.get("priority")), vendor: String(form.get("vendor")),
        justification: String(form.get("justification")), pmsReference: String(form.get("pmsReference")),
        scope,
      } : {
        category: String(form.get("category")), priority: String(form.get("priority")),
        deliveryPort: String(form.get("port")), items,
      }),
    };
    setBusy(true); setError("");
    try { setRows(await createRequisition(boat, kind, data)); setCreating(false); setNotice(`${kind} submitted for approval.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to submit requisition."); }
    finally { setBusy(false); }
  };
  const advance = async (row: Requisition) => {
    setBusy(true); setError(""); setNotice("");
    const next = row.status === "Draft" ? "Pending Approval" : row.status === "Pending Approval" ? "Approved" : "Completed";
    try {
      const fresh = await advanceRequisition(boat, row.id, next);
      setRows(fresh);
      setSelected(fresh.find((item) => item.id === row.id) ?? null);
      setNotice(next === "Completed" && row.kind === "SR" ? "Received onboard — inventory quantities have been updated." : `Requisition ${next.toLowerCase()}.`);
      if (next === "Completed" && row.kind === "SR") {
        try {
          const fleet = await loadFleet();
          setStock(fleet.filter((item) => item.data.boat === boat && item.data.section === "consumables" && item.data.quantity !== undefined)
            .map((item) => ({ stockRecordId: item.id, sku: item.id, name: item.data.name, current: item.data.quantity ?? 0, minimum: item.data.threshold ?? 0, quantity: Math.max(1, (item.data.threshold ?? 0) - (item.data.quantity ?? 0)), unit: item.data.detail || "pcs", unitCost: 0 })));
        } catch { setNotice("Received onboard and inventory updated. Reload to refresh stock suggestions."); }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update requisition."); }
    finally { setBusy(false); }
  };
  const updateItem = (index: number, change: Partial<PricedItem>) => setItems((previous) => previous.map((item, i) => i === index ? { ...item, ...change } : item));
  const updateLine = (index: number, change: Partial<PricedLine>) => setScope((previous) => previous.map((line, i) => i === index ? { ...line, ...change } : line));
  if (params.has("form") && selected?.data.jobForm) return <section className={styles.module} aria-label="Ship Job Requisition Form"><div className={`${styles.modalActions} ${styles.noPrint}`}><Link className={styles.secondary} href={`${vesselPath(access, boat, "requisitions")}?type=SJR&request=${selected.id}`}>Back to the request</Link><button type="button" className={styles.primary} onClick={() => window.print()}>Print</button></div><JobRequisitionPaper row={selected} /></section>;
  return <section className={styles.module} aria-label="Vessel requisitions">
    <div className={styles.heading}><div><p className={styles.eyebrow}>FLEET OPERATIONS · VESSEL REQUISITIONS</p><h2>{access.assignedVessel ? "Requests" : "Requisitions"}</h2><p>Contractor jobs and materials for M/TUG Sedar {boat}</p></div></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {(notice || created) && <p className={styles.notice} role="status">{notice || (created === "draft" ? "Requisition saved as draft." : "Requisition submitted for approval.")}</p>}
    {loading && <p role="status">Loading requisitions…</p>}
    <div className={styles.segment} role="group" aria-label="Requisition type"><button aria-pressed={kind === "SJR"} onClick={() => { setKind("SJR"); setFilter("All"); setSearch(""); }}>Ship Job Requisitions (SJR)</button><button aria-pressed={kind === "SR"} onClick={() => { setKind("SR"); setFilter("All"); setSearch(""); }}>Ship Requisitions (SR)</button></div>
    <div className={styles.kpis}>{(kind === 'SR' ? [["Total Requests",current.length,"fleet","lead"],["Submitted",current.filter(r=>materialRequestStatus(r)==='Submitted').length,"attention","warning"],["Approved",current.filter(r=>materialRequestStatus(r)==='Approved').length,"activity","active"],["Completed",current.filter(r=>materialRequestStatus(r)==='Completed').length,"check","clear"]] : [["Total Requisitions", current.length, "fleet", "lead"], ["Pending Approval", current.filter((row) => row.status === "Pending Approval").length, "attention", "warning"], ["Approved / In Progress", current.filter((row) => row.status === "Approved").length, "activity", "active"], ["Completed / Received", current.filter((row) => row.status === "Completed").length, "check", "clear"]]).map(([label, value, icon], index) => <button type="button" className={styles.kpi} aria-pressed={filter === summaryFilters[index]} key={label} onClick={() => selectSummary(index)}><span>{label}</span><strong>{value}</strong><ShellIcon name={String(icon)} /></button>)}</div>
    <div className={styles.toolbar}><label><span className="sr-only">Search requisitions</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={kind === "SR" ? "Search request, item or purpose..." : `Search ${kind} number or title...`} /></label><label><span className="sr-only">Filter requisition status</span><select value={filter} onChange={(event) => setFilter(event.target.value)}>{(kind === "SR" ? ["All", ...materialRequestStatuses] : ["All", "Pending Approval", ...repairStatuses]).map((value) => <option key={value}>{value}</option>)}</select></label>{canEdit(kind) ? <Link className={styles.primary} href={`${vesselPath(access, boat, "requisitions")}/new?type=${kind}`}>+ New {kind === "SJR" ? "Job" : "Material"} Requisition</Link> : <button type="button" className={styles.primary} disabled title={access.id === "local-demo" ? "The local demo is read-only" : `${access.assignedVessel ? "Requisitions" : kind === "SJR" ? "Maintenance" : "Inventory"} edit permission required`}>+ New {kind === "SJR" ? "Job" : "Material"} Requisition</button>}</div>
    {kind === 'SR' && <div className={styles.toolbar}><label>Submitted from<input aria-label="Vessel requests submitted from" type="date" max={to||undefined} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Submitted to<input aria-label="Vessel requests submitted to" type="date" min={from||undefined} value={to} onChange={e=>setTo(e.target.value)}/></label><button type="button" className={styles.secondary} onClick={()=>{setSearch('');setFilter('All');setFrom('');setTo('');}}>Clear filters</button><span role="status">Showing {visible.length} of {current.length} requests</span></div>}
    {!canEdit(kind) && <p className={styles.help}>{access.id === "local-demo" ? "Local demo is read-only. Connect the fleet database and sign in to submit requisitions." : `View-only: ${access.assignedVessel ? "Requisitions" : kind === "SJR" ? "Maintenance" : "Inventory"} → Allow Edits is required to create ${kind}s.`}</p>}
    <div className={styles.tableWrap}><table><thead><tr><th>{kind} Number</th><th>{kind === "SJR" ? "Job Title & System" : "Requisition Summary & Category"}</th><th>{kind === "SJR" ? "Done By" : "Items Count"}</th><th>Requested By</th><th>{kind === "SJR" ? "Target Date" : "Request Date"}</th><th>Pricing</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td><strong>{number(row)}</strong></td><td><strong>{row.data.title}</strong><small>{row.data.system ?? row.data.category}</small></td><td>{kind === "SJR" ? row.data.jobPlan?.doneBy || row.data.vendor || "Not chosen yet" : row.data.items?.length}</td><td>{row.data.jobForm?.requesterName || row.requested_by}</td><td>{row.data.materialForm?.requestDate || row.data.targetDate}</td><td>{row.kind === "SJR"
      ? row.data.scope?.every((line) => line.cost !== undefined) ? currency(total(row.data, row.kind)) : "Priced by Purchasing"
      : row.data.items?.every((item) => item.unitCost !== undefined) ? currency(total(row.data, row.kind)) : "Priced by Purchasing"}</td><td><StatusBadge status={requestStatus(row)}>{requestStatus(row)}</StatusBadge></td><td><button className={styles.secondary} onClick={() => { setSelected(row); setFixing(false); }}>View Details →</button></td></tr>)}</tbody></table>{!visible.length && <p className={styles.empty}>{loading ? "Loading…" : "No requisitions match this view. Create one to begin."}</p>}</div>
    {creating && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCreating(false); }}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="new-requisition-title"><div className={styles.modalHeading}><div><p className={styles.eyebrow}>{kind === "SJR" ? "CONTRACTOR SERVICES" : "MATERIALS & SPARES"}</p><h2 id="new-requisition-title">New {kind === "SJR" ? "Job" : "Material"} Requisition</h2></div><button className={styles.secondary} disabled={busy} onClick={() => setCreating(false)} aria-label="Close">×</button></div>{error && <p role="alert" className={styles.error}>{error}</p>}<form onSubmit={submit}><div className={styles.fields}><label>{kind === "SJR" ? "Job Title" : "Requisition Title"}<input name="title" required maxLength={250} /></label><label>{kind === "SJR" ? "Target Completion Date" : "Required Date"}<input name="date" type="date" min={today()} required /></label>{kind === "SJR" ? <><label>Target Vessel System<select name="system">{systems.map((value) => <option key={value}>{value}</option>)}</select></label><label>Service Type<select name="serviceType">{["External Repair", "Drydock Service", "Calibration", "Technical Inspection"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Priority<select name="priority">{["Routine", "Urgent", "Drydock"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Suggested Contractor / Vendor<input name="vendor" required /></label><label>PMS Defect / Work Order Reference<select name="pmsReference"><option value="">No linked work order</option>{pms.map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}</select></label></> : <><label>Category<select name="category">{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label>Urgency<select name="priority"><option>Routine</option><option>Urgent</option></select></label><label>Delivery Port<input name="port" defaultValue="Batangas Port" required /></label></>}</div>{kind === "SJR" ? <><h3>Scope of Work</h3>{scope.map((line, i) => <div className={styles.line} key={i}><input aria-label={`Work description ${i + 1}`} placeholder="Work description" value={line.description} required onChange={(event) => updateLine(i, { description: event.target.value })} /><input aria-label={`Estimated hours ${i + 1}`} type="number" min="0" step=".5" value={line.hours} onChange={(event) => updateLine(i, { hours: Number(event.target.value) })} /><input aria-label={`Estimated cost ${i + 1}`} type="number" min="0" step=".01" value={line.cost} onChange={(event) => updateLine(i, { cost: Number(event.target.value) })} /><button type="button" className={styles.secondary} aria-label={`Remove line ${i + 1}`} disabled={scope.length === 1} onClick={() => setScope(scope.filter((_, n) => n !== i))}>×</button></div>)}<button type="button" className={styles.secondary} onClick={() => setScope([...scope, blankLine()])}>+ Add Scope Line</button><label>Justification / Defect Reference<textarea name="justification" rows={3} required /></label><p className={styles.total}>Estimated Cost: {currency(scope.reduce((sum, line) => sum + line.cost, 0))}</p></> : <><div className={styles.builderHeading}><h3>Requested Items</h3><button type="button" className={styles.secondary} onClick={() => setItems(stock.filter((item) => item.current < item.minimum).map((item) => ({ ...item, quantity: Math.max(1, item.minimum - item.current) })))}>Quick-Fill Low Stock Items</button></div>{items.map((item, i) => <div className={styles.itemLine} key={i}><label>SKU<input aria-label={`SKU ${i + 1}`} value={item.sku} required onChange={(event) => { const found = stock.find((entry) => entry.sku === event.target.value); updateItem(i, found ? { ...found, unitCost: item.unitCost } : { sku: event.target.value, stockRecordId: undefined }); }} /></label><label>Item Name<input value={item.name} required onChange={(event) => updateItem(i, { name: event.target.value })} /></label><label>Onboard / Min<span>{item.current} / {item.minimum}</span></label><label>Qty<input type="number" min="1" value={item.quantity} onChange={(event) => updateItem(i, { quantity: Number(event.target.value) })} /></label><label>Unit<input value={item.unit} onChange={(event) => updateItem(i, { unit: event.target.value })} /></label><label>Unit Cost<input type="number" min="0" step=".01" value={item.unitCost} onChange={(event) => updateItem(i, { unitCost: Number(event.target.value) })} /></label><button type="button" className={styles.secondary} aria-label={`Remove item ${i + 1}`} disabled={items.length === 1} onClick={() => setItems(items.filter((_, n) => n !== i))}>×</button></div>)}<button type="button" className={styles.secondary} onClick={() => setItems([...items, blankItem()])}>+ Add Item</button><p className={styles.total}>Estimated Total: {currency(items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0))}</p></>}<div className={styles.modalActions}><button type="button" className={styles.secondary} disabled={busy} onClick={() => setCreating(false)}>Cancel</button><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Submitting…" : "Submit for Approval"}</button></div></form></div></div>}
    {selected && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelected(null); }}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="requisition-detail-title">
        <div className={styles.modalHeading}><div><p className={styles.eyebrow}>{number(selected)}</p><h2 id="requisition-detail-title">{selected.data.title}</h2></div><button className={styles.secondary} disabled={busy} onClick={() => setSelected(null)} aria-label="Close">×</button></div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {selected.data.materialForm && <MaterialRequestTimeline row={selected}/>}
        {selected.data.materialForm && <><DeliveryEvidence row={selected}/><DeliveryStockNote row={selected}/></>}
        {selected.data.materialForm && <SentBackNotes row={selected}/>}
        {selected.data.materialForm && selected.data.returned && !fixing && selected.requested_by === access.email && canEdit("SR") && <button type="button" className={styles.primary} onClick={() => setFixing(true)}>Correct and send again</button>}
        {selected.data.materialForm && <MaterialRequisitionForm key={`${selected.id}-${fixing}-${selected.data.round || 0}`} boat={boat} saved={selected.data} revise={fixing ? { id: selected.id, onCancel: () => setFixing(false), onDone: (fresh) => { setRows(fresh); setSelected(fresh.find((row) => row.id === selected.id) || null); setFixing(false); setNotice("The corrected request was sent. All signatures start over."); } } : undefined} />}
        {selected.data.jobForm && <RepairRequest key={`${selected.id}-${selected.data.round || 0}`} {...{ row: selected, boat, fixing, setFixing, canEdit: canEdit("SJR") }} onRows={(fresh, message) => { setRows(fresh); setSelected(fresh.find((row) => row.id === selected.id) || null); if (message) { setNotice(message); setFixing(false); } }} />}
        {!onForm(selected) && <StatusBadge status={selected.kind === "SR" ? materialRequestStatus(selected) : selected.status} />}
        {!onForm(selected) && <><dl className={styles.facts}>
          <div><dt>Requested By</dt><dd>{selected.requested_by}</dd></div>
          <div><dt>Target Date</dt><dd>{selected.data.targetDate}</dd></div>
          <div><dt>{selected.kind === "SJR" ? "System / Vendor" : "Category / Port"}</dt><dd>{selected.kind === "SJR" ? `${selected.data.system} · ${selected.data.vendor}` : `${selected.data.category} · ${selected.data.deliveryPort}`}</dd></div>
          <div><dt>Estimated Total</dt><dd>{selected.kind === "SJR"
            ? selected.data.scope?.every((line) => line.cost !== undefined) ? currency(total(selected.data, selected.kind)) : "Priced by Purchasing"
            : selected.data.items?.every((item) => item.unitCost !== undefined) ? currency(total(selected.data, selected.kind)) : "Priced by Purchasing"}</dd></div>
        </dl>
        <h3>{selected.kind === "SJR" ? "Scope of Work" : "Requested Items"}</h3>
        <ul className={styles.detailLines}>{selected.kind === "SJR"
          ? selected.data.scope?.map((line, i) => <li key={i}>{line.description} {line.hours > 0 && `· ${line.hours} hrs`} {line.cost !== undefined && <strong>{currency(line.cost)}</strong>}</li>)
          : selected.data.items?.map((item, i) => <li key={i}>{item.name} · {item.sku} · {item.quantity} {item.unit} {item.unitCost !== undefined && <strong>{currency(item.quantity * item.unitCost)}</strong>}</li>)}</ul>
        {selected.data.justification && <p className={styles.help}>Justification: {selected.data.justification} {selected.data.pmsReference && `· PMS: ${selected.data.pmsReference}`}</p>}
        </>}
        {!onForm(selected) && <><h3>Approval Timeline</h3>
        <ol className={styles.timeline}><li>Submitted · {new Date(selected.created_at).toLocaleString()} · {selected.requested_by}</li><li>Superintendent / Purchasing Review · {selected.approved_at ? `${new Date(selected.approved_at).toLocaleString()} · ${selected.approved_by}` : "Pending"}</li><li>Approved · {selected.approved_at ? "Complete" : "Pending"}</li><li>{selected.kind === "SJR" ? "Completed" : "Received onboard"} · {selected.completed_at ? `${new Date(selected.completed_at).toLocaleString()} · ${selected.completed_by}` : "Pending"}</li></ol>
        </>}
        {!onForm(selected) && selected.status !== "Completed" && <div className={styles.modalActions}><button className={styles.primary} disabled={!canEdit(selected.kind) || busy} onClick={() => void advance(selected)}>{busy ? "Saving…" : selected.status === "Pending Approval" ? "Approve Requisition" : selected.kind === "SJR" ? "Mark Work Completed" : "Confirm Received Onboard"}</button></div>}
      </div>
    </div>}
  </section>;
}

/** One repair on form SM-024 as the office sees it: where it stands, the form itself, and the signature that comes next. */
function RepairRequest({ row, boat, canEdit, fixing, setFixing, onRows }: { row: Requisition; boat: number; canEdit: boolean; fixing: boolean; setFixing: (on: boolean) => void; onRows: (rows: Requisition[], message?: string) => void }) {
  const access = useAccess(), [date, setDate] = useState(row.data.jobPlan?.releaseDate || ""), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [asking, setAsking] = useState(false);
  const run = async (action: () => Promise<Requisition[]>, message: string) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { onRows(await action(), message); } catch { setProblem("Not saved. Check the connection and try again."); } finally { setBusy(false); }
  };
  const me = row.turn?.people.find((person) => person.email === access.email), approved = row.status === "Approved" && canEdit;
  if (fixing) return <JobRequisitionForm boat={boat} revise={{ row, onCancel: () => setFixing(false), onDone: (fresh) => onRows(fresh, "The corrected request was sent. All signatures start over.") }} />;
  return <>
    <MaterialRequestTimeline row={row} /><SentBackNotes row={row} />
    {row.data.returned && row.requested_by === access.email && canEdit && <button type="button" className={styles.primary} onClick={() => setFixing(true)}>Correct and send again</button>}
    <dl className={styles.facts}><div><dt>Part of the boat</dt><dd>{row.data.system}</dd></div><div><dt>How urgent</dt><dd>{row.data.priority === "Routine" ? "It can wait" : row.data.priority === "Drydock" ? "Next drydock" : row.data.priority}</dd></div><div><dt>Needed by</dt><dd>{row.data.targetDate}</dd></div><div><dt>Done by</dt><dd>{row.data.jobPlan?.doneBy || row.data.jobForm?.suggested || "Not chosen yet"}</dd></div></dl>
    <JobRequisitionPaper row={row} />
    <div className={styles.modalActions}><Link className={styles.secondary} href={`${vesselPath(access, boat, "requisitions")}?type=SJR&request=${row.id}&form=1`}>Print this form</Link></div>
    {row.turn?.mine && <SignPanel key={row.turn.key} row={row} name={me ? personName(me) : access.email} onDone={(message) => { void loadRequisitions(boat).then((fresh) => onRows(fresh, message)).catch(() => setProblem("Saved, but the list could not be refreshed. Reload the page.")); }} />}
    {approved && <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); void run(() => saveReleaseDate(boat, row.id, date), "Tentative release date saved."); }}><label>Tentative date of release<input type="date" value={date} disabled={busy} onChange={(event) => setDate(event.target.value)} /></label><div className={styles.modalActions}><button type="submit" className={styles.secondary} disabled={busy || date === (row.data.jobPlan?.releaseDate || "")}>Save date</button></div></form>}
    {problem && <p role="alert" className={styles.error}>{problem}</p>}
    {approved && <div className={styles.modalActions}>{asking ? <><span>Is the repair finished? This cannot be undone.</span><button type="button" className={styles.secondary} disabled={busy} onClick={() => setAsking(false)}>Not yet</button><button type="button" className={styles.primary} disabled={busy} onClick={() => void run(() => advanceRequisition(boat, row.id, "Completed"), "Repair finished.")}>{busy ? "Saving…" : "Yes, it is finished"}</button></> : <button type="button" className={styles.primary} onClick={() => setAsking(true)}>Mark Work Completed</button>}</div>}
  </>;
}
