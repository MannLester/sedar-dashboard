"use client";
import { useEffect, useRef, useState } from 'react';
import { locations, stockHistory, describeStockEvent, movementAmounts, movementDetails, stockCardMovement, type InventoryReview, type StockItem, type StockRowSnapshot } from '@/lib/inventory-review';
import { applyStockOperation, type StockOperation } from '@/lib/stock-operations';
import styles from './unified-inventory.module.css';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const locationName = (value: string) => value;
const remarkOptions = ['On stock', 'Out of stock', 'For vessel use', 'For office use', 'Returned stock', 'Damaged stock', 'Other'];
export function InventoryStockCard({ state, item, location, month, actor, manager, canUse, onSave }: { state: InventoryReview; item: StockItem; location: string; month: string; actor: string; manager: boolean; canUse: boolean; onSave: (operation: StockOperation) => Promise<void> }) {
  const [entryDate, setEntryDate] = useState(today());
  const [details, setDetails] = useState(location);
  const [incoming, setIncoming] = useState('');
  const [outgoing, setOutgoing] = useState('');
  const [remarks, setRemarks] = useState('');
  const [customRemarks, setCustomRemarks] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [activeCell, setActiveCell] = useState<string | null>(null);
  const ledgerRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const rows = state.movements.filter(m => m.item === item.id && (m.from === location || m.to === location)).sort((a,b) => a.date.localeCompare(b.date));
  const delta = (m: typeof rows[number]) => { const amount = movementAmounts(m, location); return amount.incoming - amount.outgoing; };
  const opening = rows.filter(m => m.date.slice(0,7) < month).reduce((n,m) => n + delta(m),0);
  const monthRows = rows.filter(m => m.date.slice(0,7) === month);
  const current = rows.reduce((n,m) => n + delta(m),0);
  const preview = rows.filter(m => m.id !== editing && m.date <= entryDate).reduce((n,m) => n + delta(m),0) + Number(incoming || 0) - Number(outgoing || 0);
  const invalidPreview = !Number.isFinite(preview) || preview < 0;
  const defaultRemark = preview <= 0 ? 'Out of stock' : 'On stock';
  const editable = manager || canUse;
  const original = state.movements.find(row => row.id === editing);
  const closing = opening + monthRows.reduce((total, row) => total + delta(row), 0);
  function operation(correctionReason: string): StockOperation {
    if (!editable || editing && !manager) throw Error('You have read-only access.');
    if (entryDate.slice(0,7) !== month) throw Error('The entry date must be in the selected stock-card month.');
    const note = remarks === 'Other' ? customRemarks.trim() : remarks || defaultRemark;
    if (!note) throw Error('Enter remarks for Other.');
    const entry = { item: item.id, location, details, incoming: Number(incoming || 0), outgoing: Number(outgoing || 0), date: entryDate, remarks: note, reference: reference.trim() };
    const next: StockOperation = editing ? { type: 'edit', id: editing, version: original?.edits?.length || 0, reason: correctionReason, ...entry } : { type: 'entry', ...entry };
    // Catch mistakes before the confirmation. A boat only holds its own stock, so the server checks the rest.
    if (manager) applyStockOperation(state, next, actor, { kind: 'manager', manage: true, use: true, request: true });
    else stockCardMovement({ ...entry, actor }, false);
    return next;
  }
  // Only this item's rows matter here; other people may be recording other items.
  function itemRows() { return JSON.stringify(state.movements.filter(m => m.item === item.id)); }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    try { operation(editing ? 'Pending confirmation' : ''); setConfirmation(itemRows()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save entry.'); }
  }
  async function confirmSave() {
    if (busy) return;
    setBusy(true);
    try {
      if (confirmation !== itemRows()) throw Error('Stock changed while you were reviewing. Cancel and review the updated balances before saving.');
      if (editing && !reason.trim()) throw Error('Enter a reason for this change.');
      await onSave(operation(reason));
      setConfirmation(null); setIncoming(''); setOutgoing(''); setRemarks(''); setCustomRemarks(''); setReference(''); setEditing(null); setReason(''); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save entry.'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (confirmation === null) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button,input') || []);
    controls()[0]?.focus();
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmation(null);
      const nodes = controls();
      if (event.key === 'Tab' && nodes.length) {
        if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === nodes.at(-1)) { event.preventDefault(); nodes[0]?.focus(); }
      }
    };
    document.addEventListener('keydown',listener);
    return () => { document.removeEventListener('keydown',listener); previous?.focus(); };
  }, [confirmation]);
  useEffect(() => {
    if (editing && activeCell) ledgerRef.current?.querySelector<HTMLElement>(`[aria-label="Entry ${activeCell}"]`)?.focus();
  }, [editing, activeCell]);
  function startEdit(row: typeof rows[number], cell: string) {
    setActiveCell(cell);
    setEditing(row.id); setEntryDate(row.date); setDetails(movementDetails(row, location));
    const amount = movementAmounts(row, location);
    setIncoming(amount.incoming ? String(amount.incoming) : ''); setOutgoing(amount.outgoing ? String(amount.outgoing) : '');
    setRemarks(remarkOptions.includes(row.remarks) ? row.remarks : 'Other'); setCustomRemarks(row.remarks); setReference(row.reference); setReason(''); setError('');
  }
  function cell(field: string, control: React.ReactNode, value: React.ReactNode) {
    return !editing || activeCell === field ? control : <button type="button" className={styles.savedCell} aria-label={`Edit ${field}`} onClick={() => setActiveCell(field)}>{value || '-'}</button>;
  }
  const entryCells = <><td>{cell('date', <input aria-label="Entry date" type="date" required max={today()} value={entryDate} onChange={e => setEntryDate(e.target.value)} />, entryDate)}</td><td>{cell('details', <select aria-label="Entry details" value={details} onChange={e => setDetails(e.target.value)}>{(manager ? locations : [location]).map(l => <option key={l} value={l}>{locationName(l)}</option>)}</select>, locationName(details))}</td><td>{manager ? cell('IN', <input aria-label="Entry IN" type="number" min="0" step="any" value={incoming} onChange={e => setIncoming(e.target.value)} />, <b>{incoming || '-'}</b>) : '—'}</td><td>{cell('OUT', <input aria-label="Entry OUT" aria-invalid={invalidPreview} type="number" min="0" max={Math.max(0, preview + Number(outgoing || 0))} step="any" value={outgoing} onChange={e => setOutgoing(e.target.value)} />, <b>{outgoing || '-'}</b>)}</td><td><output aria-label="Calculated balance" aria-live="polite">{invalidPreview ? "Insufficient stock" : Number.isFinite(preview) ? preview : '—'}</output></td><td>{cell('remarks', <><select aria-label="Entry remarks" value={remarks || defaultRemark} onChange={e => setRemarks(e.target.value)}>{remarkOptions.map(r => <option key={r}>{r}</option>)}</select>{remarks === 'Other' && <input aria-label="Other remarks" required value={customRemarks} onChange={e => setCustomRemarks(e.target.value)} />}</>, remarks === 'Other' ? customRemarks : remarks || defaultRemark)}</td></>;
  return <div className={styles.ledger} ref={ledgerRef}>
    <div className={styles.ledgerTitle}><div><p>SEDAR TUG SERVICES CORP.</p><h3>Stock Card · {locationName(location)}</h3><small>{item.name} · {item.unit}</small></div><strong>{current} {item.unit}<small>Current balance</small></strong></div>
    <form onSubmit={submit} inert={confirmation !== null}>
      <div className={styles.tableWrap}><table className={styles.ledgerTable}><caption className="sr-only">Stock card for {item.name} at {locationName(location)}</caption><thead><tr>{['Date','Details','IN','OUT','Balance','Remarks'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
        <tr className={styles.carried}><td colSpan={4}>Balance brought forward</td><td>{opening}</td><td>Before {month}</td></tr>
        {monthRows.map((row, index) => {
          const balance = opening + monthRows.slice(0,index + 1).reduce((total,entry) => total + delta(entry),0);
          const counterpart = movementDetails(row, location);
          const amount = movementAmounts(row, location);
          const canChange = manager && row.type !== 'Opening' && row.type !== 'Correction' && !state.requests.some(r => r.id === row.reference);
          return <tr key={row.id} className={editing === row.id ? styles.entryRow : undefined}>
            {editing === row.id ? entryCells : <>
              <td>{canChange ? <button type="button" className={styles.savedCell} aria-label={`Saved date ${row.id}`} onClick={() => startEdit(row, 'date')}>{row.date}</button> : row.date}</td>
              <td>{canChange ? <button type="button" className={styles.savedCell} aria-label={`Saved details ${row.id}`} onClick={() => startEdit(row, 'details')}>{locationName(counterpart)}</button> : locationName(counterpart)}<small>{row.type}</small></td>
              <td>{canChange ? <button type="button" className={styles.savedCell} aria-label={`Saved IN ${row.id}`} onClick={() => startEdit(row, 'IN')}><b>{amount.incoming || '-'}</b></button> : row.type !== 'Opening' && amount.incoming ? <b>{amount.incoming}</b> : '-'}</td>
              <td>{canChange ? <button type="button" className={styles.savedCell} aria-label={`Saved OUT ${row.id}`} onClick={() => startEdit(row, 'OUT')}><b>{amount.outgoing || '-'}</b></button> : row.type !== 'Opening' && amount.outgoing ? <b>{amount.outgoing}</b> : '-'}</td>
              <td><b>{balance}</b></td>
              <td>{canChange ? <button type="button" className={styles.savedCell} aria-label={`Saved remarks ${row.id}`} onClick={() => startEdit(row, 'remarks')}>{row.remarks}</button> : row.remarks}<small>{row.reference}</small></td>
            </>}
          </tr>;
        })}
        {!monthRows.length && <tr><td colSpan={6}>No stock movements recorded for this month.</td></tr>}
        {editable && !editing && <tr className={styles.entryRow}>{entryCells}</tr>}
      </tbody><tfoot><tr><td colSpan={4}>Closing balance · {month}</td><td><strong>{closing}</strong></td><td>{item.unit}</td></tr></tfoot></table></div>
      {editable && <div className={styles.entryActions}><label>PO / DR / reference<input aria-label="Entry reference" value={reference} onChange={e => setReference(e.target.value)} /></label><span>Recorded by {actor}</span><div className={styles.entryButtons}>{editing && <button type="button" onClick={() => { setEditing(null); setIncoming(''); setOutgoing(''); setReason(''); setError(''); }}>Discard changes</button>}<button type="submit" disabled={invalidPreview}>Save entry</button></div></div>}
      {invalidPreview && <p role="alert" className={styles.error}>OUT exceeds the stock available on this date. Reduce the quantity or check the date.</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
    {confirmation !== null && <div className={styles.backdrop}><div className={styles.modal} ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="confirm-stock-entry"><h2 id="confirm-stock-entry">{editing ? 'Confirm changes' : 'Confirm stock entry'}</h2><p>{item.name} to {locationName(location)}</p>{original && <div className={styles.previousEntry}><strong>Previous entry</strong><p>{original.date} | {locationName(movementDetails(original, location))} | IN {movementAmounts(original, location).incoming} / OUT {movementAmounts(original, location).outgoing} {item.unit}</p><p>{original.remarks} {original.reference}</p></div>}<dl className={styles.confirmationSummary}><div><dt>Date</dt><dd>{entryDate}</dd></div><div><dt>Details</dt><dd>{locationName(details)}</dd></div><div><dt>IN / OUT</dt><dd>{incoming || '-'} / {outgoing || '-'} {item.unit}</dd></div><div><dt>Calculated balance</dt><dd>{preview} {item.unit}</dd></div><div><dt>Remarks</dt><dd>{remarks === 'Other' ? customRemarks : remarks || defaultRemark}</dd></div></dl>{editing && <label>Reason for change<input aria-label="Reason for change" value={reason} onChange={e => setReason(e.target.value)} required /></label>}<p>Saved under {actor}.</p>{error && <p role="alert" className={styles.error}>{error}</p>}<div className={styles.actions}><button type="button" onClick={() => { setConfirmation(null); setError(''); }}>Back to entry</button><button type="button" disabled={busy || !!editing && !reason.trim()} onClick={() => void confirmSave()}>{busy ? 'Saving…' : 'Confirm and save'}</button></div></div></div>}
  </div>;
}

export function InventoryStockHistory({ state, item, location }: { state: InventoryReview; item: StockItem; location: string }) {
  const [date, setDate] = useState('');
  const [user, setUser] = useState('');
  const history = stockHistory(state,item.id,location);
  const users = [...new Set(history.map(event => event.actor))].sort();
  const columns = [ ['date', 'Date'], ['details', 'Details'], ['incoming', 'IN'], ['outgoing', 'OUT'], ['balance', 'Balance'], ['remarks', 'Remarks'], ['reference', 'Reference'] ] as const;
  const filtered = history.filter(event => (!date || (event.at ? new Date(event.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : event.date) === date) && (!user || event.actor === user));
  return <details className={`${styles.card} ${styles.editHistory}`}>
    <summary><span>History log</span><span className={styles.historyCount}>{history.length} {history.length === 1 ? 'event' : 'events'}</span></summary>
    <div className={styles.historyFilters}><label>Activity date<input aria-label="History date" type="date" value={date} onChange={event => setDate(event.target.value)} /></label><label>Recorded by<select aria-label="History user" value={user} onChange={event => setUser(event.target.value)}><option value="">All users</option>{users.map(actor => <option key={actor} value={actor}>{actor}</option>)}</select></label>{date && <button type="button" onClick={() => setDate('')}>All dates</button>}{(date || user) && <button type="button" onClick={() => { setDate(''); setUser(''); }}>Clear filters</button>}</div>
    {(date || user) && <p role="status">Showing {filtered.length} of {history.length} events</p>}
    {!filtered.length && <p>{user ? 'No activity matches these filters.' : date ? 'No activity recorded on this date.' : 'No activity recorded yet.'}</p>}
    {filtered.map(event => {
      if (event.kind === 'minimum') {
        const text = describeStockEvent(event, location, item.unit);
        return <article key={event.id}><div className={styles.historyHeader}><div><strong>{text.title}: {text.detail}</strong><small>Changed by</small><strong>{event.actor}</strong></div><time dateTime={event.at}>{new Date(event.at!).toLocaleString('en-GB',{timeZone:'Asia/Manila'})}</time></div></article>;
      }
      const {before,after:saved,id} = event;
      const versions: [string, StockRowSnapshot][] = before ? [['Before',before],['After',saved]] : [['Added',saved]];
      return <article key={id}>
        <div className={styles.historyHeader}><div><strong>{event.type === 'Correction' ? 'Count corrected' : event.kind === 'added' ? 'Entry added' : 'Entry edited'}</strong><small>{event.kind === 'added' ? 'Recorded by' : 'Edited by'}</small><strong>{event.actor}</strong></div>{event.at ? <time dateTime={event.at}>{new Date(event.at).toLocaleString('en-GB',{timeZone:'Asia/Manila'})}</time> : <span className={styles.snapshotNote}>Entry date: {event.date} (time not recorded)</span>}</div>
        {event.kind === 'edited' && <div className={styles.historyReason}><strong>Reason for change</strong><p>{event.reason}</p></div>}
        <div className={styles.tableWrap}><table className={styles.historySnapshot}>
          <caption className="sr-only">{before ? 'Row snapshot before and after this edit' : 'Original row snapshot when added'}</caption>
          <thead><tr><th scope="col">Version</th>{columns.map(([key,label]) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
          <tbody>{versions.map(([label,snapshot]) => <tr key={label}><th scope="row">{label}</th>{columns.map(([key]) => <td key={key} className={before && before[key] !== saved[key] ? styles.snapshotChanged : undefined}>{key === 'details' ? locationName(snapshot.details) : snapshot[key] ?? '-'}{label === 'After' && before && before[key] !== saved[key] && <small className="sr-only">Changed</small>}</td>)}</tr>)}</tbody>
        </table></div>
        {(saved.balance === undefined || before && before.balance === undefined) && <p className={styles.snapshotNote}>Balance was not recorded for this older activity.</p>}
      </article>;
    })}
  </details>;
}
