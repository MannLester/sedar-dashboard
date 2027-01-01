import { StatusBadge } from "./status-badge";
import type { Requisition } from '@/app/requisition-actions';
import { materialRequestStatus, officeSignatures } from '@/lib/material-request';
import styles from './unified-inventory.module.css';
export function MaterialRequestTimeline({row}:{row:Requisition}) {
  const entries=[{label:'Submitted',actor:row.requested_by,at:row.created_at},...officeSignatures.map(step=>({label:step.label,actor:row.data[step.key]?.name||row.data[step.key]?.actor,at:row.data[step.key]?.at})),{label:'Completed - items arrived onboard',actor:row.completed_by,at:row.completed_at}];
  return <section className={styles.requestTimeline}><StatusBadge status={materialRequestStatus(row)}>{materialRequestStatus(row)}</StatusBadge><h3>Request progress</h3><ol>{entries.map(entry=><li key={entry.label}><strong>{entry.label}</strong>{entry.at?<p>{entry.actor}<br/><time dateTime={entry.at}>{new Date(entry.at).toLocaleString('en-GB',{timeZone:'Asia/Manila'})}</time></p>:<p>Pending</p>}</li>)}</ol></section>;
}
