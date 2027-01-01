"use client";
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createRequisition, resendMaterialRequest, type Requisition, type RequisitionData } from '@/app/requisition-actions';
import { minimumFor, stockItems } from '@/lib/inventory-review';
import { remainingOnboard } from '@/lib/linked-pages';
import { useStock } from './shared-inventory';
import { useClearWhenLeft } from './use-clear-when-left';
import { officeSignatures, signatureComplete, type RequestSignature } from '@/lib/material-request';
import { useAccess } from './access-provider';
import { mayEdit, vesselPath } from '@/lib/permissions';
import styles from './material-requisition-form.module.css';
const localNow = () => new Date().toLocaleString('sv-SE', {timeZone:'Asia/Manila'});
/** `rob` stays undefined until someone types it, so it follows the onboard inventory. */
type Row = { name: string; sku: string; unit: string; quantity: string; rob?: string; remarks: string };
const blank = (): Row => ({name:'',sku:'',unit:'pcs',quantity:'',remarks:''});
export function MaterialRequisitionForm({ boat, saved: original, revise, prefill = [], onSent }: { boat: number; saved?: RequisitionData; revise?: { id: number; onDone: (rows: Requisition[]) => void; onCancel: () => void }; prefill?: string[]; onSent?: () => void }) {
  // While a request is being corrected, its old signatures no longer count and are not shown.
  const saved = revise ? undefined : original;
  const finish = useClearWhenLeft(onSent);
  const asked = stockItems.filter(item=>prefill.includes(item.id)).slice(0,30);
  const access = useAccess(); const router = useRouter(); const form = original?.materialForm;
  const [date,setDate] = useState(saved && form?.requestDate || localNow().slice(0,10));
  const [time,setTime] = useState(saved && form?.requestTime || localNow().slice(11,16));
  const [department,setDepartment] = useState(form?.department || '');
  const [addressedTo,setAddressedTo] = useState(form?.addressedTo || '');
  const [purpose,setPurpose] = useState(form?.purpose || (asked.length ? `Restock ${asked.map(item=>item.name).join(', ')}`.slice(0,2000) : ''));
  const [rows,setRows] = useState<Row[]>(original?.items?.map(i=>({name:i.name,sku:i.sku,unit:i.unit,quantity:String(i.quantity),rob:String(i.current),remarks:i.remarks || ''})) || (asked.length ? asked.map(item=>({...blank(),name:item.name,sku:item.id,unit:item.unit})) : [blank()]));
  const { data: stock } = useStock(!saved);
  const onboard = (row: Row) => row.rob ?? remainingOnboard(stock,row.sku,boat);
  const [signature,setSignature] = useState<RequestSignature>(saved ? form?.signature || [] : []);
  const [busy,setBusy] = useState(false); const [error,setError] = useState('');
  const readOnly = !!saved || !mayEdit(access,'vessel-requisitions') || access.id === 'local-demo';
  const update = (index:number, change:Partial<Row>) => setRows(old=>old.map((row,i)=>i===index?{...row,...change}:row));
  async function submit(event:React.FormEvent) {
    event.preventDefault(); if(readOnly || busy || !signatureComplete(signature)) return;
    setBusy(true);setError('');
    try { const data: RequisitionData = { title:purpose.slice(0,250), targetDate:date, materialForm:{requestDate:date,requestTime:time,department,addressedTo,purpose,requestedBy:access.email,signature}, items:rows.map((row,i)=>({sku:row.sku || `REQUEST-${i+1}`,name:row.name,unit:row.unit,quantity:Number(row.quantity),current:Number(onboard(row)),minimum:0,remarks:row.remarks})) }; if(revise){revise.onDone(await resendMaterialRequest(boat,revise.id,data));return;} await createRequisition(boat,'SR',data); finish(); router.push(vesselPath(access,boat,'requisitions')+'?created=submitted&type=SR'); }
    catch(cause){setError(cause instanceof Error?cause.message:'Unable to submit request.');setBusy(false);}
  }
  return <section className={styles.page} aria-label="Material requisition form">
    {!saved && !revise && <><p className={styles.eyebrow}>VESSEL OPERATIONS / MATERIAL REQUEST</p><h1>Requisition Form</h1>{asked.length>0 && <p className={styles.prefilled} role="status"><strong>{asked.length===1?asked[0].name:`${asked.length} items`}</strong> {asked.length===1?'is':'are'} already on the form. Enter how many you need, fill in the blanks, then sign at the bottom.</p>}</>}
    <form onSubmit={submit}>
      <div className={styles.paper}>
        <div className={styles.formHeader}><strong>SMS-C</strong><div><strong>SEDAR TUG SERVICES CORP.</strong><p>Batangas, Philippines</p><b>SAFETY MANAGEMENT SYSTEM PART C<br/>CHECKLIST &amp; FORMS</b></div><div>Rev. No: 3 - 06/26<br/>Eff. Date: June 11, 2026<br/>Form No: SM-023</div></div>
        <h2>REQUISITION FORM</h2>
        <fieldset disabled={readOnly || busy} className={styles.fields}>
          <div className={styles.topRow}><label>Name / Ship Name<input value={`M/TUG Sedar ${boat}`} readOnly /></label><label>Date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Time<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label></div>
          <label>Requesting Department<input required value={department} onChange={e=>setDepartment(e.target.value)}/></label>
          <label>Request Address To<input required value={addressedTo} onChange={e=>setAddressedTo(e.target.value)}/></label>
          <label>Purpose<textarea required maxLength={2000} value={purpose} onChange={e=>setPurpose(e.target.value)}/></label>
          <datalist id="material-catalogue">{stockItems.map(i=><option key={i.id} value={i.name}>{i.id}</option>)}</datalist>
          <div className={styles.tableWrap}><table><thead><tr><th>No.</th><th>Details of Request</th><th>QTY.</th><th>Unit</th><th>ROB <small>(remaining on board)</small></th><th>Remarks</th>{!readOnly && <th>Actions</th>}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}><td>{i+1}</td><td><input aria-label={`Item ${i+1}`} list="material-catalogue" required value={row.name} onChange={e=>{const match=stockItems.find(item=>item.name===e.target.value);update(i,{name:e.target.value,sku:match?.id || '',...(match?{unit:match.unit}:{}),...(match || row.sku?{rob:undefined}:{})});}}/></td><td><input aria-label={`Quantity ${i+1}`} type="number" required min="0.001" step="any" value={row.quantity} onChange={e=>update(i,{quantity:e.target.value})}/></td><td><input aria-label={`Unit ${i+1}`} required value={row.unit} onChange={e=>update(i,{unit:e.target.value})}/></td><td><input aria-label={`ROB ${i+1}`} type="number" required min="0" step="any" value={onboard(row)} onChange={e=>update(i,{rob:e.target.value})}/>{!saved && row.sku && row.rob===undefined && stock && <small className={styles.fromStock}>From Inventory{minimumFor(stock,row.sku,`Sedar ${boat}`)!==undefined && ` · minimum ${minimumFor(stock,row.sku,`Sedar ${boat}`)}`}</small>}</td><td><input aria-label={`Remarks ${i+1}`} maxLength={1000} value={row.remarks} onChange={e=>update(i,{remarks:e.target.value})}/></td>{!readOnly && <td><button type="button" disabled={rows.length===1} onClick={()=>setRows(rows.filter((_,n)=>n!==i))}>Remove</button></td>}</tr>)}</tbody></table></div>
          {!readOnly && <button type="button" disabled={rows.length>=30} onClick={()=>setRows([...rows,blank()])}>+ Add item</button>}
        </fieldset>
        <div className={styles.signatures}>
          <div><strong>Requested by</strong><p>{form?.requestedBy || access.email}</p><RequestSignaturePad signature={signature} onChange={setSignature} disabled={readOnly || busy} label="Requested by signature" />{!readOnly && <><small>Draw your signature above to enable submission.</small><button type="button" disabled={busy} onClick={()=>setSignature([])}>Clear signature</button></>}<p>Date: {date}</p></div>
          {officeSignatures.map(({key,label})=>{const signed=saved?.[key];return <div key={label}><strong>{label}</strong>{signed ? <><p>{signed.name || signed.actor}{signed.role && <small> {signed.role}</small>}</p><RequestSignaturePad signature={signed.signature} disabled label={`${label} signature`}/><p>Date: {new Date(signed.at).toLocaleString('en-GB',{timeZone:'Asia/Manila'})}</p></> : <><div className={styles.signatureBlank}/><small>Signature over printed name</small><p>Date:</p></>}</div>;})}
        </div>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {!saved && <div className={styles.actions}>{revise?<button type="button" disabled={busy} onClick={revise.onCancel}>Cancel</button>:<Link href={vesselPath(access,boat,'requisitions')}>Cancel</Link>}{!readOnly && signatureComplete(signature) && <button type="submit" disabled={busy}>{busy?'Submitting...':revise?'Send again':'Submit requisition'}</button>}</div>}
    </form>
  </section>;
}

export function RequestSignaturePad({ signature, onChange, disabled = false, label }: { signature: RequestSignature; onChange?: React.Dispatch<React.SetStateAction<RequestSignature>>; disabled?: boolean; label: string }) {
  const drawing = useRef(false);
  const point = (event: React.PointerEvent<SVGSVGElement>) => { const rect=event.currentTarget.getBoundingClientRect(); return [Math.max(0,Math.min(400,(event.clientX-rect.left)*400/rect.width)),Math.max(0,Math.min(140,(event.clientY-rect.top)*140/rect.height))]; };
  return <svg viewBox="0 0 400 140" role="img" aria-label={label} className={styles.signature} onPointerDown={e=>{if(disabled || !onChange)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drawing.current=true;const p=point(e);onChange(old=>[...old,[p]]);}} onPointerMove={e=>{if(!drawing.current || disabled || !onChange)return;const p=point(e);onChange(old=>old.map((stroke,i)=>i===old.length-1?[...stroke,p]:stroke));}} onPointerUp={()=>{drawing.current=false;}} onPointerCancel={()=>{drawing.current=false;}}>{signature.map((stroke,i)=><polyline key={i} points={stroke.map(p=>p.join(',')).join(' ')} fill="none" stroke="#0e233a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>)}</svg>;
}
