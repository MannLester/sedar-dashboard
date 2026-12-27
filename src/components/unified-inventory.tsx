"use client";
import { useEffect, useState } from 'react';
import { MaterialRequestInbox } from "./material-request-inbox";
import { InventoryStockCard, InventoryStockHistory } from "./inventory-stock-card";
import { ItemSuppliers, SupplierDirectory } from "./suppliers";
import { LocationCards } from "./location-cards";
import { inventoryChanged, inventoryStorageKey } from "@/lib/inventory-alerts";
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Boxes, PackageCheck, AlertTriangle, MapPin } from 'lucide-react';
import { useAccess } from './access-provider';
import { inventoryCapabilities, type InventoryCapabilities } from '@/lib/inventory-access';
import { initialInventory, locations, stockItems, monthlyStock, minimumFor, reachedMinimum, flaggedLocations, stockLevels, allocatedItems, postMovement, type InventoryReview } from '@/lib/inventory-review';
import styles from './unified-inventory.module.css';
const storageKey = inventoryStorageKey;
const listKey = (scope: string) => `sedar-inventory-list:${scope}`;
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
  const params = useSearchParams();
  const pathname = usePathname();
  if (pathname === '/inventory' && params.get('tab') === 'suppliers') return <SupplierDirectory key={params.get('supplier') || 'all'} canEdit={capabilities.manage} />;
  return <InventoryWorkspace capabilities={capabilities} />;
}
function InventoryWorkspace({ capabilities }: { capabilities: InventoryCapabilities }) {
  const access = useAccess();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const detail = pathname.startsWith("/inventory/items/") || params.has("item");
  const fixed = capabilities.location;
  const requestsTab = !fixed && !detail && params.get('tab') === 'requests';
  const [state, setState] = useState<InventoryReview>(initialInventory);
  const [ready, setReady] = useState(false);
  const [location, setLocation] = useState(fixed || (params.get('boat') && locations.includes('Sedar ' + params.get('boat')) ? 'Sedar ' + params.get('boat') : 'All locations'));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [status, setStatus] = useState('All stock');
  const [view, setView] = useState<'items' | 'locations' | 'low-locations'>('items');
  const [locationPages, setLocationPages] = useState<{ key: string; pages: Record<string, number> }>({ key: '', pages: {} });
  const [pagination, setPagination] = useState({ key: '', page: 1 });
  const selected = pathname.startsWith("/inventory/items/") ? decodeURIComponent(pathname.split("/")[3] || "") : params.get("item");
  const [ledgerLocation, setLedgerLocation] = useState(fixed || (locations.includes(params.get('location') || '') ? params.get('location')! : 'Supply room'));
  const [month, setMonth] = useState(/^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('month') || '') ? params.get('month')! : today().slice(0, 7));
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const restore = () => { try { const raw = localStorage.getItem(storageKey); if (raw) { const parsed = JSON.parse(raw); if (!Array.isArray(parsed.movements) || !Array.isArray(parsed.requests)) throw Error(); setState(parsed); } } catch { setNotice('Saved inventory could not be read. Opening balances are shown.'); } setReady(true); };
    // Returning from an item puts the list back the way it was left.
    const restoreList = () => {
      if (detail || requestsTab || params.get('boat')) return;
      try {
        const saved = JSON.parse(sessionStorage.getItem(listKey(fixed || 'all')) || 'null');
        if (!saved) return;
        sessionStorage.removeItem(listKey(fixed || 'all'));
        setQuery(saved.query); setCategory(saved.category); setStatus(saved.status); setView(saved.view); setMonth(saved.month);
        if (!fixed) setLocation(saved.location);
        setPagination(saved.pagination); setLocationPages(saved.locationPages);
      } catch { /* A list that cannot be restored simply opens unfiltered. */ }
    };
    queueMicrotask(() => { restoreList(); restore(); }); window.addEventListener('storage', restore); return () => window.removeEventListener('storage', restore);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restored once, when this screen opens
  }, []);
  function save(next: InventoryReview) { try { const stored = localStorage.getItem(storageKey); if (stored && JSON.stringify(JSON.parse(stored)) !== JSON.stringify(state)) { setState(JSON.parse(stored)); setNotice('Stock changed in another tab. Review the latest values before saving again.'); return false; } localStorage.setItem(storageKey, JSON.stringify(next)); setState(next); inventoryChanged(); setNotice('Inventory updated.'); return true; } catch { setNotice('Unable to save in this browser. Your balances have not changed.'); return false; } }
  const shoreEdit = capabilities.manage;
  const usageEdit = capabilities.use;
  const ownItems = fixed ? stockItems.filter(i => allocatedItems(state, fixed).includes(i.id)) : stockItems;
  const shownLocation = fixed || location;
  const balance = (id: string, loc = shownLocation) => monthlyStock(state, id, loc, month).balance;
  const recorded = (id: string) => state.movements.some(m => m.item === id && m.date.slice(0,7) <= month && (shownLocation === 'All locations' || m.from === shownLocation || m.to === shownLocation));
  const hasStatus = (id: string, wanted: string) => stockLevels(state, id, shownLocation, month).some(level => level === wanted);
  const flagged = (id: string) => flaggedLocations(state, id, month).filter(f => status === 'Low stock' || status === 'Out of stock' && f.balance <= 0);
  const items = ownItems.filter(i => `${i.name} ${i.id}`.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || i.category === category) && (status === 'All stock' || hasStatus(i.id, status)));
  const pageKey = JSON.stringify([query,category,status,shownLocation,month]);
  const pageCount = Math.max(1, Math.ceil(items.length / 10));
  const currentPage = pagination.key === pageKey ? Math.min(pagination.page, pageCount) : 1;
  const pageItems = items.slice((currentPage - 1) * 10, currentPage * 10);
  const item = ownItems.find(i => i.id === selected);
  const scopeLocations = fixed ? [fixed] : locations;
  const lowItems = (loc: string) => ownItems.filter(i => reachedMinimum(balance(i.id, loc), minimumFor(state, i.id, loc)));
  const lowLocations = scopeLocations.filter(loc => lowItems(loc).length > 0);
  function showItems(nextStatus = 'All stock') {
    setView('items'); setStatus(nextStatus); setQuery(''); setCategory('All categories'); setLocation(fixed || 'All locations');
  }
  function showLocations(low = false) {
    setView(low ? 'low-locations' : 'locations'); setStatus('All stock'); setQuery(''); setCategory('All categories'); setLocation(fixed || 'All locations');
  }
  function viewItem(id: string, loc = shownLocation) {
    try { sessionStorage.setItem(listKey(fixed || 'all'), JSON.stringify({ query, category, status, view, month, location, pagination, locationPages })); } catch { /* The item still opens. */ }
    const target = new URLSearchParams({ month });
    if (locations.includes(loc)) target.set('location', loc);
    if (fixed) target.set('item', id);
    router.push(`${fixed ? pathname : `/inventory/items/${encodeURIComponent(id)}`}?${target}`);
  }
  const metrics = [
    { Icon: Boxes, title: 'Item variants', value: ownItems.length, active: view === 'items' && status === 'All stock', action: () => showItems() },
    { Icon: MapPin, title: fixed ? 'Onboard requests' : 'Stock locations', value: fixed ? state.requests.filter(r => r.location === fixed && r.status !== 'Completed').length : locations.length, active: !fixed && view === 'locations', action: () => fixed ? document.getElementById('material-requests')?.scrollIntoView({ behavior: 'smooth' }) : showLocations() },
    { Icon: AlertTriangle, title: fixed ? 'Low-stock items' : 'Low-stock locations', value: fixed ? lowItems(fixed).length : lowLocations.length, active: fixed ? view === 'items' && status === 'Low stock' : view === 'low-locations', action: () => fixed ? showItems('Low stock') : showLocations(true) },
    { Icon: PackageCheck, title: 'Out of stock', value: ownItems.filter(i => hasStatus(i.id, 'Out of stock')).length, active: view === 'items' && status === 'Out of stock', action: () => { setView('items'); setStatus('Out of stock'); setQuery(''); setCategory('All categories'); } },
  ];
  const requests = state.requests.filter(r => !fixed || r.location === fixed);
  return <section className={styles.page} aria-busy={!ready}>
    <div className={styles.heading}><div><p className={styles.eyebrow}>{fixed ? 'VESSEL OPERATIONS / ONBOARD SUPPLIES' : 'INVENTORY MANAGER / STOCK CONTROL'}</p><h1>{detail ? item?.name || 'Item unavailable' : fixed ? `${fixed} Onboard Inventory` : requestsTab ? 'Material Requests' : 'Inventory Management'}</h1><p>{fixed ? 'Supplies physically onboard this vessel.' : requestsTab ? 'Review and receive material requests from the tugboats.' : 'Supply room and onboard stock, clearly identified by location.'}</p></div>{!fixed && !detail && !requestsTab && access.developer && <div className={styles.actions}><Link href="/inventory?tab=suppliers">Suppliers</Link></div>}</div>
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!ready ? <p role="status">Loading inventory…</p> : <>
    {detail && !item && <Link className={styles.backLink} href={fixed ? pathname.split("?")[0] + "?" : "/inventory"}>Back to inventory</Link>}
    {!detail && !requestsTab && <>
    <div className={styles.metrics}>{metrics.map(({Icon,title,value,active,action}) => <button type="button" key={title} aria-pressed={active} onClick={action}><Icon aria-hidden="true" /><span>{title}</span><strong>{value}</strong><small>{title === 'Stock locations' ? 'Browse locations' : title === 'Onboard requests' ? 'View requests' : 'View items'}</small></button>)}</div>
    <div className={styles.toolbar}><label><input aria-label="Inventory month" type="month" value={month} onChange={event => setMonth(event.target.value)} /></label><input aria-label="Search inventory" placeholder="Search item or part number" value={query} onChange={e => setQuery(e.target.value)} />{!fixed && <select aria-label="Stock location" value={location} onChange={e => setLocation(e.target.value)}><option>All locations</option>{locations.map(l => <option key={l}>{l}</option>)}</select>}<select aria-label="Inventory category" value={category} onChange={e => setCategory(e.target.value)}><option>All categories</option>{[...new Set(stockItems.map(i => i.category))].map(c => <option key={c}>{c}</option>)}</select><select aria-label="Stock status" value={status} onChange={e => { setStatus(e.target.value); setView('items'); }}><option>All stock</option><option>Out of stock</option><option>Low stock</option><option>Enough</option><option>Minimum not set</option><option>Not recorded</option></select></div>
    {view === 'items' ? <>
    <div className={styles.tableWrap}><table><thead><tr><th>Item / variant</th><th>Location</th><th>IN</th><th>OUT</th><th>Balance</th><th>Unit</th><th>Latest date</th><th>Details</th><th>Remarks / reference</th><th>Actions</th></tr></thead><tbody>{pageItems.map(i => { const period = monthlyStock(state,i.id,shownLocation,month); return <tr key={i.id}><td><strong>{i.name}</strong><small>{i.category}</small></td><td>{shownLocation}{shownLocation === 'All locations' && flagged(i.id).length > 0 && <small>{flagged(i.id).map(f => `${f.location}: ${f.balance}`).join(', ')}</small>}</td><td>{recorded(i.id) ? period.incoming : "-"}</td><td>{recorded(i.id) ? period.outgoing : "-"}</td><td><b>{recorded(i.id) ? period.balance : "Not recorded"}</b></td><td>{i.unit}<small>{i.unitNeedsReview ? 'Confirm unit' : ''}</small></td><td>{period.last?.date || 'No movement'}</td><td>{period.last ? period.last.card ? `${period.last.type}: ${period.last.card.location} / ${period.last.card.details}` : `${period.last.type}: ${period.last.from || 'External receipt'}${period.last.to ? ' to ' + period.last.to : ''}` : recorded(i.id) ? 'Opening stock only' : 'No balance recorded'}</td><td>{period.last?.remarks || 'No movement this month'}<small>{period.last?.reference}</small></td><td><button onClick={() => viewItem(i.id)}>View</button></td></tr>; })}</tbody></table>{!items.length && <p className={styles.empty}>No matching items. Try another filter.</p>}</div>
    <nav className={styles.pagination} aria-label="Inventory pagination"><span role="status">Showing {items.length ? (currentPage - 1) * 10 + 1 : 0} to {Math.min(currentPage * 10,items.length)} of {items.length} items | Page {currentPage} of {pageCount}</span><div><button disabled={currentPage === 1} onClick={() => setPagination({ key: pageKey, page: currentPage - 1 })}>Prev</button>{Array.from({ length: pageCount }, (_,index) => index + 1).map(n => <button key={n} aria-label={`Page ${n}`} aria-current={n === currentPage ? 'page' : undefined} onClick={() => setPagination({key:pageKey,page:n})}>{n}</button>)}<button disabled={currentPage === pageCount} onClick={() => setPagination({key:pageKey,page:currentPage + 1})}>Next</button></div></nav>
    </> : <section aria-label={view === 'low-locations' ? 'Low-stock locations' : 'Stock locations'} className={styles.locationBrowser}>
      <div className={styles.locationBrowserHeading}><h2>{view === 'low-locations' ? 'Low-stock locations' : 'Stock locations'}</h2><span>Item counts show allocated variants</span></div>
      {(view === 'low-locations' ? lowLocations : scopeLocations).filter(loc => shownLocation === 'All locations' || shownLocation === loc).map(loc => {
        const allocated = allocatedItems(state, loc);
        const available = (view === 'low-locations' ? lowItems(loc) : ownItems.filter(i => allocated.includes(i.id)));
        const matched = available.filter(i => `${i.name} ${i.id}`.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || i.category === category));
        const groupKey = view + pageKey;
        const groupPageCount = Math.max(1, Math.ceil(matched.length / 10));
        const groupPage = locationPages.key === groupKey ? Math.min(locationPages.pages[loc] || 1, groupPageCount) : 1;
        const changePage = (page: number) => setLocationPages(previous => ({ key: groupKey, pages: { ...(previous.key === groupKey ? previous.pages : {}), [loc]: page } }));
        return <details className={styles.locationGroup} key={`${view}:${loc}`}>
          <summary><span>{loc}</span><span className={styles.locationCount}>{matched.length !== available.length ? `${matched.length} of ` : ''}{available.length} {view === 'low-locations' ? 'low-stock ' : ''}item {available.length === 1 ? 'variant' : 'variants'}</span></summary>
          <div className={styles.tableWrap}><table><caption className="sr-only">Inventory at {loc}</caption><thead><tr><th>Item / variant</th><th>Balance</th><th>Unit</th><th>Minimum</th><th>Actions</th></tr></thead><tbody>{matched.slice((groupPage - 1) * 10, groupPage * 10).map(i => <tr key={i.id}><td><strong>{i.name}</strong><small>{i.category}</small></td><td><b>{balance(i.id,loc)}</b></td><td>{i.unit}</td><td>{state.minimums?.[i.id + ':' + loc] ?? 'Not set'}</td><td><button type="button" aria-label={`View ${i.name} at ${loc}`} onClick={() => viewItem(i.id,loc)}>View</button></td></tr>)}</tbody></table>{!matched.length && <p className={styles.empty}>{available.length ? 'No matching items. Try another filter.' : 'No items allocated to this location.'}</p>}</div>
          {matched.length > 10 && <nav className={`${styles.pagination} ${styles.locationPagination}`} aria-label={`${loc} pagination`}><span>Showing {(groupPage - 1) * 10 + 1} to {Math.min(groupPage * 10,matched.length)} of {matched.length} items</span><div><button type="button" disabled={groupPage === 1} onClick={() => changePage(groupPage - 1)}>Prev</button><span>Page {groupPage} of {groupPageCount}</span><button type="button" disabled={groupPage === groupPageCount} onClick={() => changePage(groupPage + 1)}>Next</button></div></nav>}
        </details>;
      })}
      {view === 'low-locations' && !lowLocations.some(loc => shownLocation === 'All locations' || shownLocation === loc) && <p className={styles.empty}>No locations have reached their stock minimums.</p>}
    </section>}
    </>}
    {detail && !item && <p role="alert">This item is not available in your inventory.</p>}
    {item && <><section className={`${styles.card} ${styles.stockCard}`}><div className={styles.heading}><div><p className={styles.eyebrow}>ITEM STOCK CARD</p><h2>{item.name}</h2></div><div className={styles.actions}>{!fixed && ledgerLocation !== 'Supply room' && <button type="button" onClick={() => setLedgerLocation('Supply room')}>Show supply room card</button>}<input aria-label="Stock card month" type="month" value={month} onChange={e => setMonth(e.target.value)} /><button onClick={() => window.print()}>Print</button><Link href={fixed ? pathname : "/inventory"}>Back to list</Link></div></div><LocationCards state={state} item={item} locations={scopeLocations} actor={access.email} canEdit={shoreEdit} onSave={save} onOpenCard={fixed ? undefined : setLedgerLocation} /><InventoryStockCard key={`${item.id}:${ledgerLocation}:${month}`} state={state} item={item} location={fixed || ledgerLocation} month={month} actor={access.email} manager={shoreEdit} canUse={usageEdit} onSave={save} /></section>{!fixed && <ItemSuppliers item={item} canEdit={shoreEdit} />}<InventoryStockHistory key={`${item.id}:${fixed || ledgerLocation}`} state={state} item={item} location={fixed || ledgerLocation} /></>}
    {requestsTab && <MaterialRequestInbox canReceive={shoreEdit} />}
    {!detail && fixed && <section id="material-requests" className={styles.card}><h2>Material requests</h2><p>Requests change stock only when fulfilled.</p>{requests.length === 0 && <p className={styles.empty}>No material requests yet.</p>}{requests.map(r => <div className={styles.request} key={r.id}><div><strong>{stockItems.find(i => i.id === r.item)?.name}</strong><small>{r.location} · {r.quantity} requested · {r.status}</small></div>{shoreEdit && r.status !== 'Completed' && <div className={styles.actions}><button onClick={() => { try { if (r.status === 'Pending') save({ ...state, requests: state.requests.map(x => x.id === r.id ? { ...x, status: 'Approved' } : x) }); else { const next = postMovement(state, { item: r.item, type: 'Transfer', from: 'Supply room', to: r.location, quantity: r.quantity, date: today(), actor: access.email, remarks: 'Material request fulfilled', reference: r.id }); save({ ...next, requests: next.requests.map(x => x.id === r.id ? { ...x, status: 'Completed' } : x) }); } } catch(cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to fulfill request.'); } }}>{r.status === 'Pending' ? 'Approve' : 'Fulfill from supply room'}</button>{r.status === 'Approved' && <button onClick={() => { try { const next = postMovement(state, { item: r.item, type: 'Receive', to: r.location, quantity: r.quantity, date: today(), actor: access.email, remarks: 'Direct purchase received onboard', reference: r.id }); save({ ...next, requests: next.requests.map(x => x.id === r.id ? { ...x, status: 'Completed' } : x) }); } catch(cause) { setNotice(String(cause)); } }}>Receive direct purchase</button>}</div>}</div>)}</section>}
    </>}
  </section>;
}
