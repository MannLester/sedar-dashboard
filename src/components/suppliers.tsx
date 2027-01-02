"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Boxes, Layers, PackageX, Star, Truck } from "lucide-react";
import { stockItems, type StockItem } from "@/lib/inventory-review";
import {
  deliveryText, itemsForSupplier, lowestPrice, peso, suppliersForItem, type Supplier, type SupplierBook, type SupplierLink, type SupplierOperation,
} from "@/lib/suppliers";
import { InventoryModal as Modal } from "./inventory-modal";
import { useSuppliers } from "./shared-inventory";
import { mayEdit, mayView } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { StatusBadge } from "./status-badge";
import base from "./unified-inventory.module.css";
import styles from "./suppliers.module.css";

const supplierUrl = (id: string) => `/suppliers?supplier=${encodeURIComponent(id)}`;
const itemUrl = (id: string) => `/inventory/items/${encodeURIComponent(id)}`;
const categories = [...new Set(stockItems.map((item) => item.category))];
const message = (cause: unknown) => cause instanceof Error ? cause.message : "Unable to save. Please try again.";

/** Suppliers and their prices are two settings. */
function useSupplierAccess() {
  const access = useAccess();
  return { canEdit: mayEdit(access, "suppliers"), prices: mayView(access, "supplier-prices"), editPrices: mayEdit(access, "supplier-prices"), items: mayView(access, "inventory") };
}
function ItemLink({ item }: { item: StockItem }) {
  return useSupplierAccess().items ? <Link className={styles.link} href={itemUrl(item.id)}>{item.name}</Link> : <strong>{item.name}</strong>;
}
const noSuppliers: SupplierBook = { suppliers: [], links: [] };

function useSupplierBook() {
  const { data, failed, none, run, retry } = useSuppliers();
  const [notice, setNotice] = useState("");
  /** Throws the reason when the server did not accept the change, so forms can show it. */
  async function change(operation: SupplierOperation, done: string) { await run(operation); setNotice(done); }
  /** For one-tap actions that have no form to show an error in. */
  async function tryChange(operation: SupplierOperation, done: string) {
    try { await change(operation, done); return true; } catch (cause) { setNotice(message(cause)); return false; }
  }
  return { book: data || noSuppliers, ready: !!data, unavailable: !data && (failed || none), notice, change, tryChange, retry };
}

/** Runs a form's save once at a time and keeps the form open with the reason if it fails. */
function useSaving() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); } catch (cause) { setError(message(cause)); setBusy(false); }
  }
  return { busy, error, save };
}

function ConfirmModal({ title, text, action, onClose, onConfirm }: { title: string; text: string; action: string; onClose: () => void; onConfirm: () => void }) {
  return <Modal title={title} onClose={onClose}><p>{text}</p><div className={styles.footer}><button type="button" onClick={onClose}>Cancel</button><button type="button" className={styles.danger} onClick={onConfirm}>{action}</button></div></Modal>;
}

function SupplierForm({ supplier, onClose, onSave }: { supplier?: Supplier; onClose: () => void; onSave: (supplier: Supplier) => Promise<void> }) {
  const { busy, error, save } = useSaving();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) || "");
    void save(() => onSave({ ...supplier, id: supplier?.id || crypto.randomUUID(), name: text("name"), contact: text("contact"), phone: text("phone"), email: text("email"), address: text("address"), notes: text("notes") }));
  }
  return <Modal title={supplier ? "Edit supplier" : "Add supplier"} onClose={onClose}><form onSubmit={submit}>
    <label>Supplier name<input name="name" required maxLength={120} defaultValue={supplier?.name} /></label>
    <label>Contact person<input name="contact" maxLength={120} defaultValue={supplier?.contact} /></label>
    <div className={styles.pair}>
      <label>Phone<input name="phone" type="tel" maxLength={40} defaultValue={supplier?.phone} /></label>
      <label>Email<input name="email" type="email" maxLength={160} defaultValue={supplier?.email} /></label>
    </div>
    <label>Address<input name="address" maxLength={250} defaultValue={supplier?.address} /></label>
    <label>Notes<input name="notes" maxLength={250} placeholder="What they supply, payment terms…" defaultValue={supplier?.notes} /></label>
    {error && <p role="alert" className={base.error}>{error}</p>}
    <div className={styles.footer}><button type="button" onClick={onClose}>Cancel</button><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : supplier ? "Save changes" : "Save supplier"}</button></div>
  </form></Modal>;
}

/** Price, delivery and preference for one supplier and one item. Without a link it first asks which supplier. */
function TermsForm({ item, link, book, onClose, onSave }: {
  item: StockItem; link?: SupplierLink; book: SupplierBook; onClose: () => void;
  onSave: (operation: SupplierOperation, name: string) => Promise<void>;
}) {
  const available = book.suppliers.filter((s) => !book.links.some((l) => l.itemId === item.id && l.supplierId === s.id)).sort((a, b) => a.name.localeCompare(b.name));
  const [choice, setChoice] = useState(link?.supplierId || (available.length ? "" : "new"));
  const { busy, error, save } = useSaving(), { canEdit, editPrices } = useSupplierAccess();
  const linked = book.suppliers.find((s) => s.id === link?.supplierId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const optional = (key: string) => { const value = String(data.get(key) || "").trim(); return value ? Number(value) : undefined; };
    const terms = { price: optional("price"), leadDays: optional("leadDays"), preferred: canEdit ? data.get("preferred") === "on" : !!link?.preferred };
    const newSupplier: Supplier | undefined = choice === "new" ? { id: crypto.randomUUID(), name: String(data.get("newName") || ""), contact: "", phone: String(data.get("newPhone") || ""), email: "", address: "", notes: "" } : undefined;
    void save(() => onSave({ type: "link", supplierId: newSupplier?.id || choice, itemId: item.id, terms, newSupplier },
      newSupplier?.name.trim() || book.suppliers.find((s) => s.id === choice)?.name || "Supplier"));
  }
  return <Modal title={link ? editPrices && canEdit ? "Edit price and delivery" : editPrices ? "Edit price" : "Edit delivery" : "Add supplier to item"} onClose={onClose}>
    <p><strong>{item.name}</strong>{linked && <> from {linked.name}</>}</p>
    <form onSubmit={submit}>
      {!link && <label>Supplier<select required value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="" disabled>Choose a supplier</option>
        {available.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        <option value="new">+ New supplier</option>
      </select></label>}
      {choice === "new" && <div className={styles.pair}>
        <label>New supplier name<input name="newName" required maxLength={120} /></label>
        <label>Phone (optional)<input name="newPhone" type="tel" maxLength={40} /></label>
      </div>}
      <div className={styles.pair}>
        {editPrices && <label>Price per {item.unit} (₱)<input name="price" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Optional" defaultValue={link?.price} /></label>}
        {canEdit && <label>Delivery time (days)<input name="leadDays" type="number" min="0" step="1" inputMode="numeric" placeholder="Optional" defaultValue={link?.leadDays} /></label>}
      </div>
      {canEdit && <label className={styles.check}><input name="preferred" type="checkbox" defaultChecked={link?.preferred} />Preferred supplier for this item</label>}
      {error && <p role="alert" className={base.error}>{error}</p>}
      <div className={styles.footer}><button type="button" onClick={onClose}>Cancel</button><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : link ? "Save changes" : "Add supplier"}</button></div>
    </form>
  </Modal>;
}

function ItemPicker({ supplier, linked, onClose, onSave }: { supplier: Supplier; linked: Set<string>; onClose: () => void; onSave: (ids: string[]) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const { busy, error, save } = useSaving();
  const shown = stockItems.filter((item) => !linked.has(item.id) && (!category || item.category === category) && `${item.name} ${item.id}`.toLowerCase().includes(query.trim().toLowerCase()));
  const allShown = shown.length > 0 && shown.every((item) => picked.includes(item.id));
  const toggleAll = () => setPicked(allShown ? picked.filter((id) => !shown.some((item) => item.id === id)) : [...new Set([...picked, ...shown.map((item) => item.id)])]);
  return <Modal title={`Add items from ${supplier.name}`} className={styles.picker} onClose={onClose}>
    <div className={styles.pickerFilters}>
      <input aria-label="Search items to add" placeholder="Search item or part number" value={query} onChange={(event) => setQuery(event.target.value)} />
      <select aria-label="Item category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
    </div>
    <div className={styles.pickerBar}><span role="status">{picked.length} selected</span><button type="button" disabled={!shown.length} onClick={toggleAll}>{allShown ? "Clear" : "Select"} all {shown.length} shown</button></div>
    <div className={styles.options}>
      {shown.map((item) => <label key={item.id} className={styles.option}><input type="checkbox" checked={picked.includes(item.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id))} /><span>{item.name}<small>{item.category}</small></span></label>)}
      {!shown.length && <p className={styles.empty}>No items left to add here. Try another search or category.</p>}
    </div>
    {error && <p role="alert" className={base.error}>{error}</p>}
    <div className={styles.footer}><button type="button" onClick={onClose}>Cancel</button><button type="button" className={styles.primary} disabled={!picked.length || busy} onClick={() => void save(() => onSave(picked))}>{busy ? "Saving…" : `Add ${picked.length || ""} ${picked.length === 1 ? "item" : "items"}`}</button></div>
  </Modal>;
}

function PriceCell({ link, lowest }: { link: SupplierLink; lowest?: number }) {
  return <td data-label="Price"><div>{link.price === undefined ? <span className={styles.muted}>Not set</span> : <span className={styles.nameRow}><strong>{peso(link.price)}</strong>{link.price === lowest && <StatusBadge status="Lowest price" />}</span>}{link.price !== undefined && <small>Updated {link.updatedAt}</small>}</div></td>;
}

function PreferredCell({ link, label, canEdit, onToggle }: { link: SupplierLink; label: string; canEdit: boolean; onToggle: () => void }) {
  return <td data-label="Preferred">{canEdit
    ? <button type="button" className={styles.star} aria-pressed={link.preferred} aria-label={`Preferred: ${label}`} onClick={onToggle}><Star aria-hidden="true" size={15} />{link.preferred ? "Preferred" : "Set preferred"}</button>
    : link.preferred ? <StatusBadge status="Preferred" /> : "-"}</td>;
}

/** "Suppliers" card on an item's page: everyone who sells it, side by side. */
export function ItemSuppliers({ item }: { item: StockItem }) {
  const { canEdit, prices, editPrices } = useSupplierAccess();
  const { book, ready, notice, change, tryChange } = useSupplierBook();
  const [form, setForm] = useState<SupplierLink | "add" | null>(null);
  const [removing, setRemoving] = useState<{ link: SupplierLink; supplier: Supplier } | null>(null);
  const rows = suppliersForItem(book, item.id);
  const lowest = lowestPrice(book, item.id);
  if (!ready) return null;
  return <section className={`${base.card} ${styles.root}`} aria-labelledby="item-suppliers">
    <div className={styles.sectionHead}><div><h2 id="item-suppliers">Suppliers</h2><p>{rows.length ? `${rows.length} ${rows.length === 1 ? "supplier sells" : "suppliers sell"} this item.` : "Keep track of who sells this item."}</p></div>{canEdit && rows.length > 0 && <button type="button" className={styles.primary} onClick={() => setForm("add")}>+ Add supplier</button>}</div>
    {notice && <p role="status" className={base.notice}>{notice}</p>}
    {rows.length ? <div className={styles.wrap}><table className={styles.table}><caption className="sr-only">Suppliers of {item.name}</caption><thead><tr><th>Supplier</th><th>Phone</th>{prices && <th>Price per {item.unit}</th>}<th>Delivery</th><th>Preferred</th>{(canEdit || editPrices) && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
      {rows.map(({ link, supplier }) => <tr key={supplier.id}>
        <td><span className={styles.nameRow}><Link className={styles.link} href={supplierUrl(supplier.id)}>{supplier.name}</Link></span></td>
        <td data-label="Phone">{supplier.phone ? <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`}>{supplier.phone}</a> : <span className={styles.muted}>Not set</span>}</td>
        {prices && <PriceCell link={link} lowest={lowest} />}
        <td data-label="Delivery">{deliveryText(link.leadDays)}</td>
        <PreferredCell link={link} label={supplier.name} canEdit={canEdit} onToggle={() => void tryChange({ type: "preferred", supplierId: supplier.id, itemId: item.id, preferred: !link.preferred }, link.preferred ? `${supplier.name} is no longer preferred.` : `${supplier.name} is now the preferred supplier.`)} />
        {(canEdit || editPrices) && <td><div className={styles.rowActions}><button type="button" aria-label={`Edit ${supplier.name}`} onClick={() => setForm(link)}>Edit</button>{canEdit && <button type="button" className={styles.danger} aria-label={`Remove ${supplier.name}`} onClick={() => setRemoving({ link, supplier })}>Remove</button>}</div></td>}
      </tr>)}
    </tbody></table></div> : <div className={styles.empty}><p>No supplier added yet.</p>{canEdit && <button type="button" className={styles.primary} onClick={() => setForm("add")}>+ Add supplier</button>}</div>}
    {form && <TermsForm item={item} link={form === "add" ? undefined : form} book={book} onClose={() => setForm(null)} onSave={async (operation, name) => { await change(operation, form === "add" ? `${name} added.` : `${name} updated.`); setForm(null); }} />}
    {removing && <ConfirmModal title="Remove supplier from item?" text={`${removing.supplier.name} will no longer be listed for ${item.name}. The supplier and the item both stay, and stock does not change.`} action="Remove" onClose={() => setRemoving(null)} onConfirm={() => { void tryChange({ type: "remove-link", supplierId: removing.supplier.id, itemId: item.id }, `${removing.supplier.name} removed from this item.`); setRemoving(null); }} />}
  </section>;
}

export function SupplierDirectory() {
  const { canEdit } = useSupplierAccess();
  const store = useSupplierBook();
  const id = useSearchParams().get("supplier");
  const supplier = store.book.suppliers.find((s) => s.id === id);
  return <section className={`${base.page} ${styles.root}`} aria-busy={!store.ready}>
    {store.unavailable ? <div role="alert" className={styles.empty}><p>Suppliers could not be loaded.</p><button type="button" onClick={() => void store.retry()}>Try again</button></div>
      : !store.ready ? <p role="status">Loading suppliers…</p>
      : id && !supplier ? <><Link className={styles.back} href="/suppliers">← All suppliers</Link><p role="alert">This supplier is no longer on the list.</p></>
      : supplier ? <SupplierDetail supplier={supplier} canEdit={canEdit} store={store} />
      : <SupplierList canEdit={canEdit} store={store} />}
  </section>;
}
type Store = ReturnType<typeof useSupplierBook>;

type View = "suppliers" | "linked" | "several" | "none";
function SupplierList({ canEdit, store }: { canEdit: boolean; store: Store }) {
  const { book, notice, change } = store, { prices: showPrices, items: seesItems } = useSupplierAccess();
  const router = useRouter();
  const [view, setView] = useState<View>("suppliers");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const counts = new Map(stockItems.map((item) => [item.id, suppliersForItem(book, item.id).length]));
  const inView = (item: StockItem, which: View) => { const n = counts.get(item.id) || 0; return which === "linked" ? n > 0 : which === "several" ? n > 1 : n === 0; };
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const suppliers = book.suppliers.map((supplier) => ({ supplier, items: itemsForSupplier(book, supplier.id).map((row) => row.item) }))
    .filter(({ supplier, items }) => (!category || items.some((item) => item.category === category)) && matches([supplier.name, supplier.contact, supplier.phone, supplier.email, ...items.map((item) => item.name)].join(" ")))
    .sort((a, b) => a.supplier.name.localeCompare(b.supplier.name));
  const items = stockItems.filter((item) => inView(item, view) && (!category || item.category === category) && matches(`${item.name} ${item.id}`));
  const total = (which: View) => stockItems.filter((item) => inView(item, which)).length;
  const cards: { view: View; Icon: typeof Truck; title: string; value: number; hint: string }[] = [
    { view: "suppliers", Icon: Truck, title: "Suppliers", value: book.suppliers.length, hint: "View suppliers" },
    { view: "linked", Icon: Boxes, title: "Items with a supplier", value: total("linked"), hint: "View items" },
    { view: "several", Icon: Layers, title: "Items with 2 or more", value: total("several"), hint: showPrices ? "Compare prices" : "View items" },
    { view: "none", Icon: PackageX, title: "Items without a supplier", value: total("none"), hint: "View items" },
  ];
  return <>
    <div className={base.heading}><div><p className={base.eyebrow}>INVENTORY / SUPPLIERS</p><h1>Suppliers</h1><p>Who to call and what they sell{showPrices && ", with prices side by side"}.</p></div>{canEdit && <button type="button" className={styles.primary} onClick={() => setAdding(true)}>+ Add supplier</button>}</div>
    {notice && <p role="status" className={base.notice}>{notice}</p>}
    <div className={base.metrics}>{cards.map((card) => <button type="button" key={card.view} aria-pressed={view === card.view} onClick={() => { setView(card.view); setQuery(""); setCategory(""); }}><card.Icon aria-hidden="true" /><span>{card.title}</span><strong>{card.value}</strong><small>{card.hint}</small></button>)}</div>
    <div className={base.toolbar}>
      <input aria-label={view === "suppliers" ? "Search suppliers" : "Search items"} placeholder={view === "suppliers" ? "Search supplier, contact or item" : "Search item or part number"} value={query} onChange={(event) => setQuery(event.target.value)} />
      <select aria-label="Supplier category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
    </div>
    {view === "suppliers" ? <>
      <p className={styles.count} role="status">{suppliers.length} of {book.suppliers.length} suppliers</p>
      {suppliers.length ? <div className={styles.wrap}><table className={styles.table}><caption className="sr-only">Supplier list</caption><thead><tr><th>Supplier</th><th>Contact person</th><th>Phone</th><th>Items</th><th>Supplies</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {suppliers.map(({ supplier, items: sold }) => <tr key={supplier.id}>
          <td><span className={styles.nameRow}><Link className={styles.link} href={supplierUrl(supplier.id)}>{supplier.name}</Link></span><small>{supplier.address}</small></td>
          <td data-label="Contact">{supplier.contact || <span className={styles.muted}>Not set</span>}</td>
          <td data-label="Phone">{supplier.phone ? <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`}>{supplier.phone}</a> : <span className={styles.muted}>Not set</span>}</td>
          <td data-label="Items"><strong>{sold.length}</strong></td>
          <td data-label="Supplies">{[...new Set(sold.map((item) => item.category))].join(", ") || <span className={styles.muted}>No items yet</span>}</td>
          <td><div className={styles.rowActions}><button type="button" aria-label={`View ${supplier.name}`} onClick={() => router.push(supplierUrl(supplier.id))}>View</button></div></td>
        </tr>)}
      </tbody></table></div> : <p className={styles.empty}>{book.suppliers.length ? "No matching suppliers. Try another search or category." : "No suppliers yet. Add the first one to get started."}</p>}
    </> : <>
      <p className={styles.count} role="status">{items.length} of {total(view)} items</p>
      {items.length ? <div className={styles.wrap}><table className={styles.table}><caption className="sr-only">{cards.find((card) => card.view === view)?.title}</caption><thead><tr><th>Item / variant</th><th>Suppliers</th><th>Preferred supplier</th>{showPrices && <th>Price range</th>}<th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {items.map((item) => {
          const rows = suppliersForItem(book, item.id);
          const preferred = rows.find((row) => row.link.preferred);
          const prices = rows.flatMap((row) => row.link.price === undefined ? [] : [row.link.price]);
          const low = Math.min(...prices), high = Math.max(...prices);
          return <tr key={item.id}>
            <td><ItemLink item={item} /><small>{item.category}</small></td>
            <td data-label="Suppliers"><strong>{rows.length}</strong></td>
            <td data-label="Preferred">{preferred?.supplier.name || <span className={styles.muted}>Not set</span>}</td>
            {showPrices && <td data-label="Price range">{!prices.length ? <span className={styles.muted}>Not set</span> : low === high ? peso(low) : `${peso(low)} to ${peso(high)}`}</td>}
            <td><div className={styles.rowActions}><button type="button" hidden={!seesItems} aria-label={`View ${item.name}`} onClick={() => router.push(itemUrl(item.id))}>{rows.length || !canEdit ? "View" : "Add supplier"}</button></div></td>
          </tr>;
        })}
      </tbody></table></div> : <p className={styles.empty}>{total(view) ? "No matching items. Try another search or category." : view === "none" ? "Every item has a supplier." : "No items here yet."}</p>}
    </>}
    {adding && <SupplierForm onClose={() => setAdding(false)} onSave={async (supplier) => { await change({ type: "supplier", supplier }, `${supplier.name.trim()} added.`); setAdding(false); router.push(supplierUrl(supplier.id)); }} />}
  </>;
}

function SupplierDetail({ supplier, canEdit, store }: { supplier: Supplier; canEdit: boolean; store: Store }) {
  const { book, notice, change, tryChange } = store, { prices, editPrices } = useSupplierAccess();
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "items" | "delete" | null>(null);
  const [editing, setEditing] = useState<{ link: SupplierLink; item: StockItem } | null>(null);
  const [removing, setRemoving] = useState<{ link: SupplierLink; item: StockItem } | null>(null);
  const [query, setQuery] = useState("");
  const all = itemsForSupplier(book, supplier.id);
  const rows = all.filter(({ item }) => `${item.name} ${item.id} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  const facts: [string, ReactNode][] = [
    ["Contact person", supplier.contact],
    ["Phone", supplier.phone && <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`}>{supplier.phone}</a>],
    ["Email", supplier.email && <a href={`mailto:${supplier.email}`}>{supplier.email}</a>],
    ["Address", supplier.address], ["Notes", supplier.notes],
  ];
  return <>
    <Link className={styles.back} href="/suppliers">← All suppliers</Link>
    <div className={base.heading}><div><p className={base.eyebrow}>INVENTORY / SUPPLIER</p><h1 className={styles.nameRow}>{supplier.name}</h1><p>{all.length} {all.length === 1 ? "item" : "items"} from this supplier</p></div>{canEdit && <div className={styles.rowActions}><button type="button" className={styles.danger} onClick={() => setDialog("delete")}>Delete</button><button type="button" onClick={() => setDialog("edit")}>Edit details</button></div>}</div>
    {notice && <p role="status" className={base.notice}>{notice}</p>}
    <section className={base.card} aria-label="Contact details"><dl className={styles.facts}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || <span className={styles.muted}>Not set</span>}</dd></div>)}</dl></section>
    <section className={base.card} aria-labelledby="supplier-items">
      <div className={styles.sectionHead}><div><h2 id="supplier-items">Items they sell</h2><p>{prices ? "Prices and delivery times are" : "Delivery times are"} for this supplier only.</p></div>{canEdit && all.length > 0 && <button type="button" className={styles.primary} onClick={() => setDialog("items")}>+ Add items</button>}</div>
      {all.length > 5 && <div className={styles.pickerFilters} style={{ marginBottom: 14 }}><input aria-label="Search this supplier's items" placeholder="Search item, part number or category" value={query} onChange={(event) => setQuery(event.target.value)} /></div>}
      {rows.length ? <div className={styles.wrap}><table className={styles.table}><caption className="sr-only">Items from {supplier.name}</caption><thead><tr><th>Item / variant</th>{prices && <th>Price</th>}<th>Delivery</th><th>Preferred</th>{(canEdit || editPrices) && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
        {rows.map(({ link, item }) => <tr key={item.id}>
          <td><ItemLink item={item} /><small>{item.category} · per {item.unit}</small></td>
          {prices && <PriceCell link={link} lowest={lowestPrice(book, item.id)} />}
          <td data-label="Delivery">{deliveryText(link.leadDays)}</td>
          <PreferredCell link={link} label={item.name} canEdit={canEdit} onToggle={() => void tryChange({ type: "preferred", supplierId: supplier.id, itemId: item.id, preferred: !link.preferred }, link.preferred ? `No longer preferred for ${item.name}.` : `Now preferred for ${item.name}.`)} />
          {(canEdit || editPrices) && <td><div className={styles.rowActions}><button type="button" aria-label={`Edit ${item.name}`} onClick={() => setEditing({ link, item })}>Edit</button>{canEdit && <button type="button" className={styles.danger} aria-label={`Remove ${item.name}`} onClick={() => setRemoving({ link, item })}>Remove</button>}</div></td>}
        </tr>)}
      </tbody></table></div> : <div className={styles.empty}><p>{all.length ? "No matching items. Try another search." : "No items linked yet."}</p>{canEdit && !all.length && <button type="button" className={styles.primary} onClick={() => setDialog("items")}>+ Add items</button>}</div>}
    </section>
    {dialog === "edit" && <SupplierForm supplier={supplier} onClose={() => setDialog(null)} onSave={async (next) => { await change({ type: "supplier", supplier: next }, "Supplier details updated."); setDialog(null); }} />}
    {dialog === "items" && <ItemPicker supplier={supplier} linked={new Set(all.map(({ item }) => item.id))} onClose={() => setDialog(null)} onSave={async (ids) => { await change({ type: "items", supplierId: supplier.id, itemIds: ids }, `${ids.length} ${ids.length === 1 ? "item" : "items"} added. Use Edit to set prices.`); setDialog(null); }} />}
    {dialog === "delete" && <ConfirmModal title="Delete this supplier?" text={`${supplier.name} and its prices for ${all.length} ${all.length === 1 ? "item" : "items"} will be deleted. The items and their stock stay.`} action="Delete supplier" onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); void tryChange({ type: "remove-supplier", supplierId: supplier.id }, `${supplier.name} deleted.`).then((done) => { if (done) router.push("/suppliers"); }); }} />}
    {editing && <TermsForm item={editing.item} link={editing.link} book={book} onClose={() => setEditing(null)} onSave={async (operation) => { await change(operation, `${editing.item.name} updated.`); setEditing(null); }} />}
    {removing && <ConfirmModal title="Remove item from supplier?" text={`${removing.item.name} will no longer be listed under ${supplier.name}. The item and its stock stay.`} action="Remove" onClose={() => setRemoving(null)} onConfirm={() => { void tryChange({ type: "remove-link", supplierId: supplier.id, itemId: removing.item.id }, `${removing.item.name} removed from this supplier.`); setRemoving(null); }} />}
  </>;
}
