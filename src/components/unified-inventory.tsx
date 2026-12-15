"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Boxes, PackageCheck, AlertTriangle, MapPin } from 'lucide-react';
import { useAccess } from './access-provider';
import { inventoryCapabilities, type InventoryCapabilities } from '@/lib/inventory-access';
import { initialInventory, locations, stockItems, stockBalance, monthlyStock, allocatedItems, postMovement, type InventoryReview, type StockMovement } from '@/lib/inventory-review';
import styles from './unified-inventory.module.css';
const storageKey = 'sedar-inventory-review-v1';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
export function UnifiedInventory({ boat }: { boat?: number }) {
  const access = useAccess();
  const capabilities = inventoryCapabilities(access, boat);
  if (capabilities.kind === 'denied') return <section className={styles.page}><h1>Inventory access unavailable</h1><p>This workspace requires an Inventory Manager account profile.</p></section>;
  return capabilities.kind === 'boat' ? <BoatInventoryWorkspace capabilities={capabilities} /> : <InventoryManagerWorkspace capabilities={capabilities} />;
}
export function BoatInventoryWorkspace({ capabilities }: { capabilities: InventoryCapabilities }) {
  return <InventoryWorkspace key={capabilities.location} capabilities={capabilities} />;
}
export function InventoryManagerWorkspace({ capabilities }: { capabilities: InventoryCapabilities }) {
  return <InventoryWorkspace capabilities={capabilities} />;
}
function InventoryWorkspace({ capabilities }: { capabilities: InventoryCapabilities }) {
  const access = useAccess();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const detail = pathname.startsWith("/inventory/items/") || params.has("item");
  const fixed = capabilities.location;
  const [state, setState] = useState<InventoryReview>(initialInventory);
  const [ready, setReady] = useState(false);
  const [location, setLocation] = useState(fixed || (params.get('boat') && locations.includes('Sedar ' + params.get('boat')) ? 'Sedar ' + params.get('boat') : 'All locations'));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [status, setStatus] = useState('All stock');
  const [pagination, setPagination] = useState({ key: '', page: 1 });
  const selected = pathname.startsWith("/inventory/items/") ? decodeURIComponent(pathname.split("/")[3] || "") : params.get("item");
  const [ledgerLocation, setLedgerLocation] = useState(fixed || 'Supply room');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [dialog, setDialog] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const restore = () => { try { const raw = localStorage.getItem(storageKey); if (raw) { const parsed = JSON.parse(raw); if (!Array.isArray(parsed.movements) || !Array.isArray(parsed.requests)) throw Error(); setState(parsed); } } catch { setNotice('Saved inventory could not be read. Opening balances are shown.'); } setReady(true); };
    queueMicrotask(restore); window.addEventListener('storage', restore); return () => window.removeEventListener('storage', restore);
  }, []);
  useEffect(() => {
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    const controls = () => Array.from(panel?.querySelectorAll<HTMLElement>('button,input,select').values() || []).filter(el => !(el as HTMLInputElement).disabled);
    controls()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDialog('');
      const list = controls();
      if (event.key === 'Tab' && list.length) {
        if (event.shiftKey && document.activeElement === list[0]) { event.preventDefault(); list.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === list.at(-1)) { event.preventDefault(); list[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [dialog]);
  function save(next: InventoryReview) { try { localStorage.setItem(storageKey, JSON.stringify(next)); setState(next); setDialog(''); setError(''); setNotice('Inventory updated.'); } catch { setError('Unable to save in this browser. Your balances have not changed.'); } }
  const shoreEdit = capabilities.manage;
  const usageEdit = capabilities.use;
  const requestEdit = capabilities.request;
  const ownItems = fixed ? stockItems.filter(i => allocatedItems(state, fixed).includes(i.id)) : stockItems;
  const shownLocation = fixed || location;
  const balance = (id: string, loc = shownLocation) => monthlyStock(state, id, loc, month).balance;
  const recorded = (id: string) => state.movements.some(m => m.item === id && m.date.slice(0,7) <= month && (shownLocation === 'All locations' || m.from === shownLocation || m.to === shownLocation));
  const stockStatus = (id: string) => !recorded(id) ? 'Not recorded' : balance(id) === 0 ? 'Out of stock' : shownLocation === 'All locations' ? (locations.some(l => state.minimums?.[id + ':' + l] !== undefined && stockBalance(state,id,l) < state.minimums[id + ':' + l]) ? 'Low stock' : 'See location minimums') : state.minimums?.[id + ':' + shownLocation] === undefined ? 'Minimum not set' : balance(id) < state.minimums[id + ':' + shownLocation] ? 'Low stock' : 'Enough';
  const items = ownItems.filter(i => `${i.name} ${i.id}`.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || i.category === category) && (status === 'All stock' || stockStatus(i.id) === status));
  const pageKey = JSON.stringify([query,category,status,shownLocation,month]);
  const pageCount = Math.max(1, Math.ceil(items.length / 10));
  const currentPage = pagination.key === pageKey ? Math.min(pagination.page, pageCount) : 1;
  const pageItems = items.slice((currentPage - 1) * 10, currentPage * 10);
  const item = ownItems.find(i => i.id === selected);
  function open(action: string) { setError(''); setDialog(action); }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const id = String(form.get('item')); const qty = Number(form.get('quantity')); const loc = fixed || String(form.get('location'));
    try {
      if (dialog === 'Request supplies') {
        if (!requestEdit || !locations.includes(loc) || loc === 'Supply room' || !Number.isInteger(qty) || qty <= 0) throw Error('Choose a vessel and enter a positive whole quantity.');
        save({ ...state, requests: [...state.requests, { id: crypto.randomUUID(), item: id, location: loc, quantity: qty, status: 'Pending' }] }); return;
      }
      if (dialog !== 'Record usage' && !shoreEdit || dialog === 'Record usage' && !usageEdit) throw Error('You have read-only access.');
      const from = dialog === 'Transfer stock' ? String(form.get('from')) : dialog === 'Record usage' ? loc : undefined;
      const to = dialog === 'Transfer stock' ? String(form.get('to')) : dialog === 'Receive stock' ? loc : undefined;
      let movement: Omit<StockMovement, 'id'> = { item: id, quantity: qty, from, to, type: dialog === 'Transfer stock' ? 'Transfer' : dialog === 'Receive stock' ? 'Receive' : 'Usage', date: String(form.get('date')), actor: access.email, remarks: [form.get('department'), form.get('remarks')].filter(Boolean).join(' · '), reference: String(form.get('reference') || '') };
      if (dialog === 'Correct stock count') {
        if (!Number.isFinite(qty) || qty < 0 || !String(form.get('remarks')).trim()) throw Error('Enter a non-negative count and a reason.');
        const difference = qty - stockBalance(state, id, loc); if (!difference) throw Error('The counted quantity matches the current balance.');
        movement = { ...movement, type: 'Correction', quantity: Math.abs(difference), from: difference < 0 ? loc : undefined, to: difference > 0 ? loc : undefined };
      }
      save(postMovement(state, movement));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save.'); }
  }
  const requests = state.requests.filter(r => !fixed || r.location === fixed);
  return <section className={styles.page} aria-busy={!ready}>
    <div className={styles.heading}><div><p className={styles.eyebrow}>{fixed ? 'VESSEL OPERATIONS / ONBOARD SUPPLIES' : 'INVENTORY MANAGER / STOCK CONTROL'}</p><h1>{detail ? item?.name || 'Item unavailable' : fixed ? `${fixed} Onboard Inventory` : 'Inventory Management'}</h1><p>{fixed ? 'Supplies physically onboard this vessel.' : 'Supply room and onboard stock, clearly identified by location.'}</p></div><div className={styles.actions}>{shoreEdit && !fixed && <><button onClick={() => open('Correct stock count')}>Correct count</button><button onClick={() => open('Receive stock')}>Receive stock</button><button onClick={() => open('Transfer stock')}>Transfer stock</button></>}{usageEdit && <button onClick={() => open('Record usage')}>Record usage</button>}{requestEdit && <button onClick={() => open('Request supplies')}>Request supplies</button>}</div></div>
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!ready ? <p role="status">Loading inventory…</p> : <>
    {detail && <Link className={styles.backLink} href={fixed ? pathname.split("?")[0] + "?" : "/inventory"}>Back to inventory</Link>}
    {!detail && <>
    <div className={styles.metrics}>{[[Boxes, 'Item variants', ownItems.length], [MapPin, fixed ? 'Onboard requests' : 'Stock locations', fixed ? state.requests.filter(r => r.location === fixed && r.status !== 'Completed').length : locations.length], [AlertTriangle, fixed ? 'Low-stock items' : 'Low-stock locations', stockItems.reduce((n,i) => n + locations.filter(l => (!fixed || l === fixed) && state.minimums?.[i.id + ':' + l] !== undefined && stockBalance(state,i.id,l) < state.minimums[i.id + ':' + l]).length, 0)], [PackageCheck, 'Out of stock', ownItems.filter(i => stockStatus(i.id) === 'Out of stock').length]].map(([Icon, title, value]) => { const Symbol = Icon as typeof Boxes; return <div key={String(title)}><Symbol aria-hidden="true" /><span>{String(title)}</span><strong>{String(value)}</strong></div>; })}</div>
    <div className={styles.toolbar}><label><input aria-label="Inventory month" type="month" value={month} onChange={event => setMonth(event.target.value)} /></label><input aria-label="Search inventory" placeholder="Search item or part number" value={query} onChange={e => setQuery(e.target.value)} />{!fixed && <select aria-label="Stock location" value={location} onChange={e => setLocation(e.target.value)}><option>All locations</option>{locations.map(l => <option key={l}>{l}</option>)}</select>}<select aria-label="Inventory category" value={category} onChange={e => setCategory(e.target.value)}><option>All categories</option>{[...new Set(stockItems.map(i => i.category))].map(c => <option key={c}>{c}</option>)}</select><select aria-label="Stock status" value={status} onChange={e => setStatus(e.target.value)}><option>All stock</option><option>Out of stock</option><option>Low stock</option><option>Enough</option><option>Minimum not set</option><option>Not recorded</option></select></div>
    <div className={styles.tableWrap}><table><thead><tr><th>Item / variant</th><th>Location</th><th>IN</th><th>OUT</th><th>Balance</th><th>Unit</th><th>Latest date</th><th>Details</th><th>Remarks / reference</th><th>Actions</th></tr></thead><tbody>{pageItems.map(i => { const period = monthlyStock(state,i.id,shownLocation,month); return <tr key={i.id}><td><strong>{i.name}</strong><small>{i.category}</small></td><td>{shownLocation}</td><td>{recorded(i.id) ? period.incoming : "-"}</td><td>{recorded(i.id) ? period.outgoing : "-"}</td><td><b>{recorded(i.id) ? period.balance : "Not recorded"}</b></td><td>{i.unit}<small>{i.unitNeedsReview ? 'Confirm unit' : ''}</small></td><td>{period.last?.date || 'No movement'}</td><td>{period.last ? `${period.last.type}: ${period.last.from || 'External receipt'}${period.last.to ? ' to ' + period.last.to : ''}` : recorded(i.id) ? 'Opening stock only' : 'No balance recorded'}</td><td>{period.last?.remarks || 'No movement this month'}<small>{period.last?.reference}</small></td><td><button onClick={() => router.push(fixed ? `${pathname}?item=${encodeURIComponent(i.id)}` : `/inventory/items/${encodeURIComponent(i.id)}`)}>View</button></td></tr>; })}</tbody></table>{!items.length && <p className={styles.empty}>No matching allocated items. Try another filter or request supplies from the catalogue.</p>}</div>
    <nav className={styles.pagination} aria-label="Inventory pagination"><span role="status">Showing {items.length ? (currentPage - 1) * 10 + 1 : 0} to {Math.min(currentPage * 10,items.length)} of {items.length} items | Page {currentPage} of {pageCount}</span><div><button disabled={currentPage === 1} onClick={() => setPagination({ key: pageKey, page: currentPage - 1 })}>Prev</button>{Array.from({ length: pageCount }, (_,index) => index + 1).map(n => <button key={n} aria-label={`Page ${n}`} aria-current={n === currentPage ? 'page' : undefined} onClick={() => setPagination({key:pageKey,page:n})}>{n}</button>)}<button disabled={currentPage === pageCount} onClick={() => setPagination({key:pageKey,page:currentPage + 1})}>Next</button></div></nav>
    </>}
    {detail && !item && <p role="alert">This item is not available in your inventory.</p>}
    {item && <section className={`${styles.card} ${styles.stockCard}`}><div className={styles.heading}><div><p className={styles.eyebrow}>ITEM STOCK CARD</p><h2>{item.name}</h2></div><div className={styles.actions}>{!fixed && <select aria-label="Stock card location" value={ledgerLocation} onChange={event => setLedgerLocation(event.target.value)}>{locations.filter(l => !fixed || l === fixed).map(l => <option key={l}>{l}</option>)}</select>}<input aria-label="Stock card month" type="month" value={month} onChange={e => setMonth(e.target.value)} /><button onClick={() => window.print()}>Print</button><Link href={fixed ? pathname : "/inventory"}>Back to list</Link></div></div><div className={styles.locations}>{locations.filter(l => !fixed || l === fixed).map(l => <div key={l}><span>{l}</span><strong>{stockBalance(state, item.id, l)} {item.unit}</strong><small>Minimum: {state.minimums?.[item.id + ':' + l] ?? 'Not set'}</small>{shoreEdit && <input type="number" aria-label={`Minimum for ${l}`} min="0" step="any" defaultValue={state.minimums?.[item.id + ':' + l] ?? ''} onBlur={event => { const value = Number(event.target.value); if (event.target.value !== '' && Number.isFinite(value) && value >= 0) save({ ...state, minimums: { ...state.minimums, [item.id + ':' + l]: value } }); }} />}</div>)}</div>{locations.filter(l => l === ledgerLocation && (!fixed || l === fixed)).map(l => { let running = 0; const rows = state.movements.filter(m => m.item === item.id && (m.from === l || m.to === l)).sort((a,b) => a.date.localeCompare(b.date)); const opening = rows.filter(m => m.date.slice(0,7) < month).reduce((n,m) => n + (m.to === l ? m.quantity : -m.quantity), 0); return <div key={l} className={styles.tableWrap}><h3>{l} · Opening {opening} {item.unit}</h3><table><thead><tr>{['Date','Details','IN','OUT','Balance','Remarks / reference'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(m => { running += m.to === l ? m.quantity : -m.quantity; return m.date.slice(0,7) === month && <tr key={m.id}><td>{m.date}</td><td>{m.type} · {m.from && m.to ? `${m.from} → ${m.to}` : l}<small>{m.actor}</small></td><td>{m.to === l ? m.quantity : '—'}</td><td>{m.from === l ? m.quantity : '—'}</td><td>{running}</td><td>{m.remarks}<small>{m.reference}</small></td></tr>; })}</tbody></table><p>Closing balance: {rows.filter(m => m.date.slice(0,7) <= month).reduce((n,m) => n + (m.to === l ? m.quantity : -m.quantity), 0)} {item.unit}</p></div>; })}</section>}
    {!detail && <section className={styles.card}><h2>Material requests</h2><p>Requests change stock only when fulfilled.</p>{requests.length === 0 && <p className={styles.empty}>No material requests yet.</p>}{requests.map(r => <div className={styles.request} key={r.id}><div><strong>{stockItems.find(i => i.id === r.item)?.name}</strong><small>{r.location} · {r.quantity} requested · {r.status}</small></div>{shoreEdit && r.status !== 'Completed' && <div className={styles.actions}><button onClick={() => { try { if (r.status === 'Pending') save({ ...state, requests: state.requests.map(x => x.id === r.id ? { ...x, status: 'Approved' } : x) }); else { const next = postMovement(state, { item: r.item, type: 'Transfer', from: 'Supply room', to: r.location, quantity: r.quantity, date: today(), actor: access.email, remarks: 'Material request fulfilled', reference: r.id }); save({ ...next, requests: next.requests.map(x => x.id === r.id ? { ...x, status: 'Completed' } : x) }); } } catch(cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to fulfill request.'); } }}>{r.status === 'Pending' ? 'Approve' : 'Fulfill from supply room'}</button>{r.status === 'Approved' && <button onClick={() => { try { const next = postMovement(state, { item: r.item, type: 'Receive', to: r.location, quantity: r.quantity, date: today(), actor: access.email, remarks: 'Direct purchase received onboard', reference: r.id }); save({ ...next, requests: next.requests.map(x => x.id === r.id ? { ...x, status: 'Completed' } : x) }); } catch(cause) { setNotice(String(cause)); } }}>Receive direct purchase</button>}</div>}</div>)}</section>}
    </>}
    {dialog && <div className={styles.backdrop}><div className={styles.modal} role="dialog" aria-modal="true" aria-label={dialog}><h2>{dialog}</h2><form onSubmit={submit}><label>Item<select name="item" aria-label="Item" defaultValue={selected || undefined}>{(dialog === 'Request supplies' || !fixed ? stockItems : ownItems).map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select></label>{dialog === 'Transfer stock' ? <><label>From<select name="from" aria-label="From">{locations.map(l => <option key={l}>{l}</option>)}</select></label><label>To<select name="to" aria-label="To" defaultValue="Sedar 1">{locations.map(l => <option key={l}>{l}</option>)}</select></label></> : fixed ? <p>Location: {fixed}</p> : <label>Location<select name="location" aria-label="Location" defaultValue={fixed || (shownLocation === "All locations" ? "Supply room" : shownLocation)} disabled={!!fixed}>{locations.filter(l => dialog !== 'Request supplies' || l !== 'Supply room').map(l => <option key={l}>{l}</option>)}</select></label>}<label>{dialog === 'Correct stock count' ? 'Counted quantity' : 'Quantity'}<input name="quantity" type="number" min={dialog === 'Correct stock count' ? 0 : 0.001} step="any" required /></label>{dialog !== 'Request supplies' && <><label>Date<input name="date" type="date" required defaultValue={today()} max={today()} /></label><label>Department<select name="department"><option value="">Not specified</option><option>Deck</option><option>Engine</option><option>Office</option></select></label><label>PO / DR / reference<input name="reference" /></label><label>Remarks / reason<input name="remarks" required={dialog === 'Correct stock count'} /></label></>}<p>Recorded by {access.email}</p>{error && <p role="alert" className={styles.error}>{error}</p>}<div className={styles.actions}>{shoreEdit && dialog === 'Receive stock' && <button type="button" onClick={() => open('Correct stock count')}>Correct stock count</button>}<button type="button" onClick={() => setDialog('')}>Cancel</button><button type="submit">Save</button></div></form></div></div>}
  </section>;
}
