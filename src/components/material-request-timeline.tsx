import { StatusBadge } from "./status-badge";
import type { Requisition } from '@/app/requisition-actions';
import { requestStatus, signaturesFor } from '@/lib/material-request';
import { turnNames } from '@/lib/signing';
import styles from './unified-inventory.module.css';
export function MaterialRequestTimeline({row}:{row:Requisition}) {
  const entries=[{label:'Submitted',actor:row.requested_by,at:row.created_at},...signaturesFor(row).map(step=>({label:step.label,actor:[row.data[step.key]?.name||row.data[step.key]?.actor,row.data[step.key]?.role].filter(Boolean).join(', '),waiting:row.turn?.key===step.key?`Waiting for ${turnNames(row.turn)}`:undefined,at:row.data[step.key]?.at})),{label:row.kind==='SJR'?'Completed - repair finished':'Completed - items arrived onboard',actor:row.completed_by,at:row.completed_at}];
  return <section className={styles.requestTimeline}><StatusBadge status={requestStatus(row)}>{requestStatus(row)}</StatusBadge><h3>Request progress</h3><ol>{entries.map(entry=><li key={entry.label}><strong>{entry.label}</strong>{entry.at?<p>{entry.actor}<br/><time dateTime={entry.at}>{new Date(entry.at).toLocaleString('en-GB',{timeZone:'Asia/Manila'})}</time></p>:<p>{('waiting' in entry&&entry.waiting)||'Pending'}</p>}</li>)}</ol></section>;
}
