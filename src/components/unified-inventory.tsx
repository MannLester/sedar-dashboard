"use client";
import { useEffect, useState } from 'react';
import { MaterialRequestInbox } from "./material-request-inbox";
import { InventoryStockCard, InventoryStockHistory } from "./inventory-stock-card";
import { ItemSuppliers, SupplierDirectory } from "./suppliers";
import { LocationCards } from "./location-cards";
import { useStock } from "./shared-inventory";
import type { StockOperation } from "@/lib/stock-operations";
import { loadRequisitions, type Requisition } from "@/app/requisition-actions";
import { materialRequestStatus } from "@/lib/material-request";
import { mayAccess, vesselPath } from "@/lib/permissions";
import { openRequestFor, requestItemsUrl, requestUrl } from "@/lib/linked-pages";
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Boxes, PackageCheck, AlertTriangle, MapPin } from 'lucide-react';
import { useAccess } from './access-provider';
import { inventoryCapabilities, type InventoryCapabilities } from '@/lib/inventory-access';
import { initialInventory, locations, stockItems, stockBalance, stockSpread, stockStatusLabel, minimumFor, reachedMinimum, stockLevels, allocatedItems } from '@/lib/inventory-review';
import { StatusBadge } from './status-badge';
import styles from './unified-inventory.module.css';
import list from './inventory-list.module.css';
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
  const shared = useStock();
  const ready = !!shared.data;
  const state = shared.data || initialInventory;
  const boatNumber = fixed ? Number(fixed.replace('Sedar ', '')) : 0;
  const seesRequests = !!fixed && mayAccess(access, vesselPath(access, boatNumber, 'requisitions'));
  const [requests, setRequests] = useState<Requisition[] | null>(null);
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
    // Returning from an item puts the list back the way it was left.
    const restoreList = () => {
      if (detail || requestsTab || params.get('boat')) return;
      try {
        const saved = JSON.parse(sessionStorage.getItem(listKey(fixed || 'all')) || 'null');
        if (!saved) return;
        sessionStorage.removeItem(listKey(fixed || 'all'));
        setQuery(saved.query); setCategory(saved.category); setStatus(saved.status); setView(saved.view);
        if (!fixed) setLocation(saved.location);
        setPagination(saved.pagination); setLocationPages(saved.locationPages);
      } catch { /* A list that cannot be restored simply opens unfiltered. */ }
    };
    queueMicrotask(restoreList);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restored once, when this screen opens
  }, []);
  useEffect(() => {
    if (!seesRequests) return;
    let active = true;
    loadRequisitions(boatNumber).then(rows => { if (active) setRequests(rows.filter(row => row.kind === 'SR' && row.status !== 'Draft')); }).catch(() => { if (active) setRequests(null); });
    return () => { active = false; };
  }, [seesRequests, boatNumber, detail]);
  async function save(operation: StockOperation) { await shared.run(operation); setNotice('Inventory updated.'); }
  const shoreEdit = capabilities.manage;
  const usageEdit = capabilities.use;
  const ownItems = fixed ? stockItems.filter(i => allocatedItems(state, fixed).includes(i.id)) : stockItems;
  const shownLocation = fixed || location;
  // The list always shows current stock; the month picker belongs to an item's stock card.
  const thisMonth = today().slice(0, 7);
  const balance = (id: string, loc = shownLocation) => stockBalance(state, id, loc);
  const hasStatus = (id: string, wanted: string) => stockLevels(state, id, shownLocation, thisMonth).some(level => level === wanted);
  const items = ownItems.filter(i => `${i.name} ${i.id}`.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || i.category === category) && (status === 'All stock' || hasStatus(i.id, status)));
  const pageKey = JSON.stringify([query,category,status,shownLocation]);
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
    try { sessionStorage.setItem(listKey(fixed || 'all'), JSON.stringify({ query, category, status, view, location, pagination, locationPages })); } catch { /* The item still opens. */ }
    const target = new URLSearchParams();
    if (locations.includes(loc)) target.set('location', loc);
    if (fixed) target.set('item', id);
    router.push(`${fixed ? pathname : `/inventory/items/${encodeURIComponent(id)}`}?${target}`);
  }
  const canRequest = seesRequests && capabilities.request;
  const lowOnboard = (id: string) => !!fixed && (hasStatus(id, 'Low stock') || hasStatus(id, 'Out of stock'));
  const onboard = item && fixed ? balance(item.id) : 0;
  const minimum = item && fixed ? minimumFor(state, item.id, fixed) : undefined;
  const asked = item && requests ? openRequestFor(requests, item) : undefined;
  const metrics = [
    { Icon: Boxes, title: 'Items', value: ownItems.length, active: view === 'items' && status === 'All stock', action: () => showItems() },
    { Icon: MapPin, title: fixed ? 'Onboard requests' : 'Stock locations', value: fixed ? (requests || []).filter(r => materialRequestStatus(r) !== 'Completed').length : locations.length, active: !fixed && view === 'locations', action: () => fixed ? document.getElementById('material-requests')?.scrollIntoView({ behavior: 'smooth' }) : showLocations() },
    { Icon: AlertTriangle, title: fixed ? 'Low-stock items' : 'Low-stock locations', value: fixed ? lowItems(fixed).length : lowLocations.length, active: fixed ? view === 'items' && status === 'Low stock' : view === 'low-locations', action: () => fixed ? showItems('Low stock') : showLocations(true) },
    { Icon: PackageCheck, title: 'Out of stock', value: ownItems.filter(i => hasStatus(i.id, 'Out of stock')).length, active: view === 'items' && status === 'Out of stock', action: () => { setView('items'); setStatus('Out of stock'); setQuery(''); setCategory('All categories'); } },
  ];
  return <section className={styles.page} aria-busy={!ready}>
    <div className={styles.heading}><div><p className={styles.eyebrow}>{fixed ? 'VESSEL OPERATIONS / ONBOARD SUPPLIES' : 'INVENTORY MANAGER / STOCK CONTROL'}</p><h1>{detail ? item?.name || 'Item unavailable' : fixed ? `${fixed} Onboard Inventory` : requestsTab ? 'Material Requests' : 'Inventory Management'}</h1><p>{fixed ? 'Supplies physically onboard this vessel.' : requestsTab ? 'Review and receive material requests from the tugboats.' : detail ? 'Supply room and onboard stock, clearly identified by location.' : 'Where every item is, and whether there is enough.'}</p></div>{!fixed && !detail && !requestsTab && access.developer && <div className={styles.actions}><Link href="/inventory?tab=suppliers">Suppliers</Link></div>}</div>
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!ready ? shared.failed || shared.none ? <div role="alert" className={styles.empty}><p>Inventory could not be loaded.</p><button type="button" onClick={() => void shared.retry()}>Try again</button></div> : <p role="status">Loading inventory…</p> : <>
    {shared.failed && <p role="alert" className={styles.notice}>Connection lost. These numbers may be out of date. Reconnecting…</p>}
    {detail && !item && <Link className={styles.backLink} href={fixed ? pathname.split("?")[0] + "?" : "/inventory"}>Back to inventory</Link>}
    {!detail && !requestsTab && <>
    <div className={styles.metrics}>{metrics.map(({Icon,title,value,active,action}) => <button type="button" key={title} aria-pressed={active} onClick={action}><Icon aria-hidden="true" /><span>{title}</span><strong>{value}</strong><small>{title === 'Stock locations' ? 'Browse locations' : title === 'Onboard requests' ? 'View requests' : 'View items'}</small></button>)}</div>
    <div className={`${styles.toolbar} ${list.toolbar}`}><input aria-label="Search inventory" placeholder="Search item or part number" value={query} onChange={e => setQuery(e.target.value)} />{!fixed && <select aria-label="Stock location" value={location} onChange={e => setLocation(e.target.value)}><option>All locations</option>{locations.map(l => <option key={l}>{l}</option>)}</select>}<select aria-label="Inventory category" value={category} onChange={e => setCategory(e.target.value)}><option>All categories</option>{[...new Set(stockItems.map(i => i.category))].map(c => <option key={c}>{c}</option>)}</select><select aria-label="Stock status" value={status} onChange={e => { setStatus(e.target.value); setView('items'); }}><option>All stock</option><option>Out of stock</option><option>Low stock</option><option>Enough</option><option value="Minimum not set">No minimum set</option></select></div>
    {view === 'items' ? <>
    {items.length ? <div className={list.wrap}><table className={list.table}><caption className="sr-only">Current stock</caption><thead><tr><th>Item</th>{shownLocation === 'All locations' ? <><th>Supply room</th><th>On tugboats</th><th>Total</th></> : <th>{fixed ? 'Onboard' : shownLocation}</th>}<th>Status</th>{canRequest && <th>Request</th>}<th><span className="sr-only">Actions</span></th></tr></thead><tbody>
      {pageItems.map(i => {
        const spread = stockSpread(state, i.id);
        const label = stockStatusLabel(state, i.id, shownLocation, thisMonth);
        const sent = canRequest && requests ? openRequestFor(requests, i) : undefined;
        return <tr key={i.id}>
          <td className={list.name}><strong>{i.name}</strong><small>{i.category}</small></td>
          {shownLocation === 'All locations' ? <>
            <td className={list.number} data-label="Supply room">{spread.supply.toLocaleString()}</td>
            <td className={list.number} data-label="On tugboats">{spread.boats.toLocaleString()}<small>{spread.carrying ? `on ${spread.carrying} ${spread.carrying === 1 ? 'boat' : 'boats'}` : 'none onboard'}</small></td>
            <td className={`${list.number} ${list.total}`} data-label="Total">{spread.total.toLocaleString()}<small>{i.unit}</small></td>
          </> : <td className={`${list.number} ${list.total}`} data-label={`${i.unit} ${fixed ? 'onboard' : `at ${shownLocation}`}`}>{balance(i.id).toLocaleString()}<small>{i.unit}</small></td>}
          <td className={list.status}><StatusBadge status={label.text} tone={label.alert ? 'critical' : undefined} /></td>
          {canRequest && <td className={list.request}>{sent ? <Link href={requestUrl(access, boatNumber, 'SR', sent.id)} aria-label={`${i.name} is already on request SR-${sent.id}`}>On request SR-{sent.id}</Link> : lowOnboard(i.id) ? <Link href={requestItemsUrl(access, boatNumber, [i.id])} data-primary aria-label={`Request ${i.name}`}>Request this item</Link> : null}</td>}
          <td className={list.action}><button type="button" aria-label={`View ${i.name}`} onClick={() => viewItem(i.id)}>View</button></td>
        </tr>;
      })}
    </tbody></table></div> : <p className={styles.empty}>No matching items. Try another filter.</p>}
    <nav className={styles.pagination} aria-label="Inventory pagination"><span role="status">Showing {items.length ? (currentPage - 1) * 10 + 1 : 0} to {Math.min(currentPage * 10,items.length)} of {items.length} items | Page {currentPage} of {pageCount}</span><div><button disabled={currentPage === 1} onClick={() => setPagination({ key: pageKey, page: currentPage - 1 })}>Prev</button>{Array.from({ length: pageCount }, (_,index) => index + 1).map(n => <button key={n} aria-label={`Page ${n}`} aria-current={n === currentPage ? 'page' : undefined} onClick={() => setPagination({key:pageKey,page:n})}>{n}</button>)}<button disabled={currentPage === pageCount} onClick={() => setPagination({key:pageKey,page:currentPage + 1})}>Next</button></div></nav>
    </> : <section aria-label={view === 'low-locations' ? 'Low-stock locations' : 'Stock locations'} className={styles.locationBrowser}>
      <div className={styles.locationBrowserHeading}><h2>{view === 'low-locations' ? 'Low-stock locations' : 'Stock locations'}</h2><span>Items kept at each location</span></div>
      {(view === 'low-locations' ? lowLocations : scopeLocations).filter(loc => shownLocation === 'All locations' || shownLocation === loc).map(loc => {
        const allocated = allocatedItems(state, loc);
        const available = (view === 'low-locations' ? lowItems(loc) : ownItems.filter(i => allocated.includes(i.id)));
        const matched = available.filter(i => `${i.name} ${i.id}`.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || i.category === category));
        const groupKey = view + pageKey;
        const groupPageCount = Math.max(1, Math.ceil(matched.length / 10));
        const groupPage = locationPages.key === groupKey ? Math.min(locationPages.pages[loc] || 1, groupPageCount) : 1;
        const changePage = (page: number) => setLocationPages(previous => ({ key: groupKey, pages: { ...(previous.key === groupKey ? previous.pages : {}), [loc]: page } }));
        return <details className={styles.locationGroup} key={`${view}:${loc}`}>
          <summary><span>{loc}</span><span className={styles.locationCount}>{matched.length !== available.length ? `${matched.length} of ` : ''}{available.length} {view === 'low-locations' ? 'low-stock ' : ''}{available.length === 1 ? 'item' : 'items'}</span></summary>
          {matched.length ? <div className={`${list.wrap} ${list.nested}`}><table className={list.table}><caption className="sr-only">Inventory at {loc}</caption><thead><tr><th>Item</th><th>In stock</th><th>Minimum</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{matched.slice((groupPage - 1) * 10, groupPage * 10).map(i => <tr key={i.id}><td className={list.name}><strong>{i.name}</strong><small>{i.category}</small></td><td className={`${list.number} ${list.total}`} data-label={`${i.unit} in stock`}>{balance(i.id, loc).toLocaleString()}<small>{i.unit}</small></td><td className={list.number} data-label="Minimum">{minimumFor(state, i.id, loc) ?? 'Not set'}</td><td className={list.action}><button type="button" aria-label={`View ${i.name} at ${loc}`} onClick={() => viewItem(i.id,loc)}>View</button></td></tr>)}</tbody></table></div> : <p className={styles.empty}>{available.length ? 'No matching items. Try another filter.' : 'No items kept at this location.'}</p>}
          {matched.length > 10 && <nav className={`${styles.pagination} ${styles.locationPagination}`} aria-label={`${loc} pagination`}><span>Showing {(groupPage - 1) * 10 + 1} to {Math.min(groupPage * 10,matched.length)} of {matched.length} items</span><div><button type="button" disabled={groupPage === 1} onClick={() => changePage(groupPage - 1)}>Prev</button><span>Page {groupPage} of {groupPageCount}</span><button type="button" disabled={groupPage === groupPageCount} onClick={() => changePage(groupPage + 1)}>Next</button></div></nav>}
        </details>;
      })}
      {view === 'low-locations' && !lowLocations.some(loc => shownLocation === 'All locations' || shownLocation === loc) && <p className={styles.empty}>No locations have reached their stock minimums.</p>}
    </section>}
    </>}
    {detail && !item && <p role="alert">This item is not available in your inventory.</p>}
    {item && <><section className={`${styles.card} ${styles.stockCard}`}><div className={styles.heading}><div><p className={styles.eyebrow}>ITEM STOCK CARD</p><h2>{item.name}</h2></div><div className={styles.actions}>{!fixed && ledgerLocation !== 'Supply room' && <button type="button" onClick={() => setLedgerLocation('Supply room')}>Show supply room card</button>}<input aria-label="Stock card month" type="month" value={month} onChange={e => setMonth(e.target.value)} /><button onClick={() => window.print()}>Print</button><Link href={fixed ? pathname : "/inventory"}>Back to list</Link></div></div>{canRequest && <div className={list.ask} data-low={lowOnboard(item.id) || undefined}><p><strong>{onboard > 0 ? `${onboard.toLocaleString()} ${item.unit} onboard.` : 'None left onboard.'}</strong> {minimum === undefined ? 'No minimum set.' : `Minimum is ${minimum.toLocaleString()}.`}{asked && <> Already requested in SR-{asked.id} ({materialRequestStatus(asked)}).</>}</p>{asked && <Link href={requestUrl(access, boatNumber, 'SR', asked.id)}>View request SR-{asked.id}</Link>}<Link href={requestItemsUrl(access, boatNumber, [item.id])} data-primary={!asked || undefined}>{asked ? 'Request more' : 'Request this item'}</Link></div>}<LocationCards state={state} item={item} locations={scopeLocations} canEdit={shoreEdit} onSave={save} onOpenCard={fixed ? undefined : setLedgerLocation} /><InventoryStockCard key={`${item.id}:${ledgerLocation}:${month}`} state={state} item={item} location={fixed || ledgerLocation} month={month} actor={access.email} manager={shoreEdit} canUse={usageEdit} onSave={save} /></section>{!fixed && <ItemSuppliers item={item} canEdit={shoreEdit} />}<InventoryStockHistory key={`${item.id}:${fixed || ledgerLocation}`} state={state} item={item} location={fixed || ledgerLocation} /></>}
    {requestsTab && <MaterialRequestInbox canReceive={shoreEdit} autoStock={shared.data ? shared.data.deliveriesMoveStock !== false : undefined} onAutoStock={(on) => shared.run({ type: "deliveries", on })} />}
    {!detail && seesRequests && <section id="material-requests" className={styles.card}><div className={styles.heading}><div><h2>Material requests</h2><p>What this boat has asked the office for.</p></div><div className={styles.actions}><Link href={`${vesselPath(access, boatNumber, 'requisitions')}?type=SR`}>View all requests</Link></div></div>
      {!requests?.length ? <p className={styles.empty}>{requests ? 'No material requests yet.' : 'Requests are not available right now.'}</p> : requests.slice(0, 5).map(r => <div className={styles.request} key={r.id}><div><strong><Link href={requestUrl(access, boatNumber, 'SR', r.id)}>{r.data.materialForm?.purpose || r.data.title}</Link></strong><small>SR-{r.id} · {r.data.items?.length || 0} {r.data.items?.length === 1 ? 'item' : 'items'} · {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' })}</small></div><StatusBadge status={materialRequestStatus(r)} /></div>)}
    </section>}
    </>}
  </section>;
}
