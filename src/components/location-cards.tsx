"use client";
import { useState, type FormEvent } from "react";
import { describeStockEvent, minimumFor, reachedMinimum, stockBalance, stockHistory, type InventoryReview, type StockItem } from "@/lib/inventory-review";
import type { StockOperation } from "@/lib/stock-operations";
import { InventoryModal } from "./inventory-modal";
import base from "./unified-inventory.module.css";
import styles from "./location-cards.module.css";

const reasons = ["Physical count", "Damaged", "Lost or missing", "Found", "Wrong entry", "Other"];
type Props = { state: InventoryReview; item: StockItem; canEdit: boolean; onSave: (operation: StockOperation) => Promise<void>; onOpenCard?: (location: string) => void };

/** One card per location: how many are there, red once stock reaches its minimum. */
export function LocationCards({ locations, ...props }: Props & { locations: string[] }) {
  const { state, item, canEdit } = props;
  const [open, setOpen] = useState<string | null>(null);
  return <div className={styles.section}>
    <div className={`${styles.grid} ${locations.length === 1 ? styles.only : ""}`} role="group" aria-label="Stock by location">
      {locations.map((location) => {
        const balance = stockBalance(state, item.id, location);
        const low = reachedMinimum(balance, minimumFor(state, item.id, location));
        return <button type="button" key={location} className={`${styles.card} ${low ? styles.low : ""}`} aria-label={`${location}: ${balance} ${item.unit}${low ? ", minimum reached" : ""}`} onClick={() => setOpen(location)}><strong>{balance.toLocaleString()}</strong><span>{location}</span></button>;
      })}
    </div>
    <p className={styles.hint}>{canEdit ? "Click a card to update its count or minimum." : "Click a card to see its history."} Red means stock has reached its minimum.</p>
    {open && <LocationModal {...props} location={open} onClose={() => setOpen(null)} />}
  </div>;
}

function LocationModal({ state, item, location, canEdit, onSave, onOpenCard, onClose }: Props & { location: string; onClose: () => void }) {
  const balance = stockBalance(state, item.id, location);
  const minimum = minimumFor(state, item.id, location);
  const [count, setCount] = useState(String(balance));
  const [limit, setLimit] = useState(minimum === undefined ? "" : String(minimum));
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  // The balance this form was filled in against. The server refuses the save if stock moved since.
  const [seen, setSeen] = useState(balance);
  const countChanged = count.trim() !== "" && Number(count) !== seen;
  const history = stockHistory(state, item.id, location);
  const edit = (set: (value: string) => void) => (event: { target: { value: string } }) => { set(event.target.value); setSaved(false); setError(""); };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setSaved(false); setError("");
    try {
      if (!count.trim()) throw Error("Enter the actual count.");
      const actual = Number(count);
      await onSave({ type: "location", item: item.id, location, seen, count: actual, minimum: limit.trim() ? Number(limit) : undefined, reason: reason === "Other" ? other : reason });
      setSeen(actual);
      setReason(""); setOther(""); setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save. Please try again."); }
    finally { setBusy(false); }
  }
  return <InventoryModal title={`${location} · ${item.name}`} className={styles.modal} onClose={onClose}>
    <div className={`${styles.now} ${reachedMinimum(balance, minimum) ? styles.reached : ""}`}><strong>{balance.toLocaleString()}</strong><span>{item.unit} in stock{minimum === undefined ? "" : reachedMinimum(balance, minimum) ? ` · minimum of ${minimum} reached` : ` · minimum ${minimum}`}</span></div>
    {canEdit && <form onSubmit={submit} noValidate>
      <div className={styles.pair}>
        <label>Actual count<input type="number" min="0" step="any" inputMode="decimal" value={count} onChange={edit(setCount)} /></label>
        <label>Minimum<input type="number" min="0" step="any" inputMode="decimal" placeholder="Not set" value={limit} onChange={edit(setLimit)} /></label>
      </div>
      {countChanged && <label>Reason for changing the count<select value={reason} onChange={edit(setReason)}><option value="" disabled>Choose a reason</option>{reasons.map((r) => <option key={r}>{r}</option>)}</select></label>}
      {countChanged && reason === "Other" && <label>Describe the reason<input maxLength={200} value={other} onChange={edit(setOther)} /></label>}
      <p className={styles.help}>{countChanged ? "Moved to another location? Record it in the stock card instead, so both locations update." : "The card turns red when stock reaches the minimum. Leave it blank for no minimum."}</p>
      {error && seen === balance && <p role="alert" className={`${base.error} ${styles.error}`}>{error}</p>}
      {seen !== balance && !busy && <p role="alert" className={`${base.error} ${styles.error}`}>Someone changed the stock here to {balance} while you were editing. <button type="button" onClick={() => { setSeen(balance); setCount(String(balance)); setError(""); }}>Use {balance}</button></p>}
      {saved && <p role="status" className={base.notice} style={{ margin: 0 }}>Saved and added to the history.</p>}
      <div className={styles.footer}><button type="button" onClick={onClose}>Close</button><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
    </form>}
    <section className={styles.history} aria-label={`${location} history`}>
      <h3>{location} history</h3>
      {history.length ? <ol tabIndex={0} aria-label="History entries">{history.map((event) => { const text = describeStockEvent(event, location, item.unit); return <li key={event.id}><strong>{text.title}</strong><p>{text.detail}</p><small>{event.at ? new Date(event.at).toLocaleString("en-GB", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : event.date} · {event.actor}</small></li>; })}</ol> : <p className={styles.help}>No changes recorded here yet.</p>}
    </section>
    {(onOpenCard || !canEdit) && <div className={styles.footer} style={{ marginTop: 16 }}>{!canEdit && <button type="button" onClick={onClose}>Close</button>}{onOpenCard && <button type="button" onClick={() => { onOpenCard(location); onClose(); }}>Open full stock card</button>}</div>}
  </InventoryModal>;
}
