"use client";
import { StatusBadge } from "./status-badge";

import { usePathname } from "next/navigation";
import { useAccess } from "./access-provider";
import { mayEdit } from "@/lib/permissions";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ShellIcon } from "@/components/shell-icon";
import { compareStockUrgency, stockGroup } from "@/lib/inventory";
import type { RecordItem } from "@/lib/mock";
import styles from "./vessel-record-workspace.module.css";
import layout from "./vessel-inventory.module.css";

const filters = ["All", "Out of stock", "Low stock", "Enough", "Order requested", "Not recorded"];
const mediaQuery = "(max-width: 1200px)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(mediaQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const snapshot = () => window.matchMedia(mediaQuery).matches;
const serverSnapshot = () => false;

type Props = {
  boat: number;
  records: RecordItem[];
  selected: RecordItem | null;
  lang: string;
  modalOpen: boolean;
  t: (text: string) => string;
  onSelect: (record: RecordItem) => void;
  onClose: () => void;
  onAction: (action: string, record: RecordItem) => void;
};

export function VesselInventory({ boat, records, selected, lang, modalOpen, t, onSelect, onClose, onAction }: Props) {
  const inVessel = usePathname().startsWith("/boats/");
  const viewerAccess = useAccess();
  const canEdit = !inVessel && mayEdit(viewerAccess, "vessel-inventory");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState("urgency");
  const compact = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const modalRef = useRef(modalOpen);
  const actionRef = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const msg = (en: string, fil: string) => lang === "fil" ? fil : en;
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (modalRef.current && !modalOpen && compact) {
      const trigger = actionRef.current;
      if (trigger && !trigger.disabled) trigger.focus();
      else panelRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    }
    modalRef.current = modalOpen;
  }, [modalOpen, compact]);
  useEffect(() => {
    if (!compact || !selected?.id) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]") || []);
    if (!modalRef.current) controls()[0]?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => {
      if (modalRef.current) return;
      if (event.key === "Escape") { event.preventDefault(); closeRef.current(); }
      if (event.key === "Tab") {
        const elements = controls(), first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keydown);
      if (previous?.isConnected) previous.focus();
    };
  }, [compact, selected?.id]);

  const items = records.filter((record) => record.boat === boat && record.section === "consumables");
  const matchesFilter = (record: RecordItem, group: string) => group === "All" || (group === "Order requested" ? Boolean(record.ordered) : stockGroup(record) === group);
  const visible = items.filter((record) =>
    matchesFilter(record, filter) && `${record.name} ${record.detail}`.toLowerCase().includes(query.trim().toLowerCase()),
  ).sort(sort === "urgency" ? compareStockUrgency : (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const defaultRecord = selected || [...items].sort(compareStockUrgency)[0];
  const labels: Record<string, string> = { All: "Lahat", "Out of stock": "Ubos na", "Low stock": "Mababang suplay", Enough: "Sapat", "Order requested": "May kahilingan", "Not recorded": "Hindi nakatala" };
  const groupLabel = (group: string) => msg(group, labels[group]);
  const amount = (value: number | undefined, unit: string) => Number.isFinite(value) && value! >= 0
    ? `${value!.toLocaleString(lang === "fil" ? "fil-PH" : "en-GB")} ${unit}`
    : "—";
  const badge = (record: RecordItem) => <StatusBadge status={stockGroup(record)}>{groupLabel(stockGroup(record))}</StatusBadge>;
  const clear = () => { setQuery(""); setFilter("All"); };
  const low = items.filter((record) => stockGroup(record) === "Low stock").length;
  const out = items.filter((record) => stockGroup(record) === "Out of stock").length;

  return (
    <section className={`${styles.documents} ${layout.inventory}`} data-record-workspace data-inventory-workspace aria-labelledby={`${id}-heading`}>
      <div className={styles.heading}>
        <div>
          <h2 id={`${id}-heading`}>{t("Inventory")}</h2>
          <p>{msg(`Sedar ${boat} · ${items.length} items · ${low} low stock · ${out} out of stock`, `Sedar ${boat} · ${items.length} suplay · ${low} mababa · ${out} ubos na`)}</p>
        </div>
        <button type="button" className="primary" hidden={inVessel} disabled={!canEdit || !defaultRecord} onClick={() => onAction("Record a delivery", defaultRecord)}><span aria-hidden="true">+</span> {t("Record a delivery")}</button>
      </div>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <ShellIcon name="search" /><span className="sr-only">{msg("Search inventory", "Maghanap ng suplay")}</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={msg("Search items or units…", "Maghanap ng suplay o yunit…")} />
        </label>
        <div className={styles.filters} role="group" aria-label={msg("Stock filters", "Mga filter ng suplay")}>
          {filters.map((group) => <button type="button" key={group} aria-pressed={filter === group} onClick={() => setFilter(group)}>
            {groupLabel(group)} <span>{items.filter((record) => matchesFilter(record, group)).length}</span>
          </button>)}
        </div>
        <label className={styles.sort}>
          <span className="sr-only">{msg("Sort inventory", "Ayusin ang suplay")}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="urgency">{msg("Low stock first", "Unahin ang mababang suplay")}</option>
            <option value="name">{msg("Item name", "Pangalan ng suplay")}</option>
          </select>
        </label>
      </div>
      {(query || filter !== "All") && <div className={styles.filterSummary}>
        <span role="status">{msg(`${visible.length} of ${items.length} items`, `${visible.length} sa ${items.length} suplay`)}</span>
        <button type="button" onClick={clear}>{msg("Clear filters", "Alisin ang mga filter")}</button>
      </div>}
      <div className={`${styles.layout}${selected ? ` ${styles.hasDetail} ${layout.split}` : ""}`}>
        <div className={styles.list}>
          <table className={styles.table} role="table">
            <caption className="sr-only">{msg(`Inventory for Sedar ${boat}`, `Mga suplay ng Sedar ${boat}`)}</caption>
            <thead><tr>
              <th scope="col">{msg("Item", "Suplay")}</th>
              <th scope="col">{msg("On hand", "Kasalukuyang dami")}</th>
              <th scope="col">{msg("Reorder level", "Antas ng pag-order")}</th>
              <th scope="col">{msg("Stock status", "Katayuan ng suplay")}</th>
              <th scope="col"><span className="sr-only">{msg("Open", "Buksan")}</span></th>
            </tr></thead>
            <tbody>{visible.map((record) => <tr key={record.id} data-selected={selected?.id === record.id}>
              <td className={styles.identityCell}>
                <button type="button" className={`record-row ${styles.documentButton}`} onClick={() => onSelect(record)}>
                  <ShellIcon name="inventory" /><span><strong id={`${id}-${record.id}`}>{record.name}</strong></span>
                </button>
              </td>
              <td className={`${styles.expiryCell} ${layout.quantity}`}><span className={layout.mobileLabel}>{msg("On hand", "Dami")}: </span><strong>{amount(record.quantity, record.detail)}</strong></td>
              <td className={`${styles.expiryCell} ${layout.threshold}`}><span className={layout.mobileLabel}>{msg("Reorder level", "Antas ng pag-order")}: </span>{amount(record.threshold, record.detail)}</td>
              <td className={`${styles.statusCell} ${layout.stock}`}>{badge(record)}{record.ordered && <small className={layout.requested}>{groupLabel("Order requested")}</small>}</td>
              <td className={styles.actionCell}><button type="button" className={styles.openDocument} onClick={() => onSelect(record)} aria-label={msg("View details", "Tingnan ang detalye")} aria-describedby={`${id}-${record.id}`}><span aria-hidden="true">→</span></button></td>
            </tr>)}</tbody>
          </table>
          {!visible.length && <div className={styles.empty}><ShellIcon name="search" /><h3>{msg("No inventory found", "Walang nahanap na suplay")}</h3><p>{msg("Try another item, unit, or stock filter.", "Subukan ang ibang suplay, yunit, o filter.")}</p><button type="button" onClick={clear}>{msg("Clear filters", "Alisin ang mga filter")}</button></div>}
          <p className={styles.footer} role="status">{msg(`Showing ${visible.length} of ${items.length} items`, `Ipinapakita ang ${visible.length} sa ${items.length} suplay`)}</p>
        </div>
        {selected && <>
          {compact && <button type="button" className={styles.backdrop} aria-hidden="true" tabIndex={-1} onClick={onClose} />}
          <aside ref={panelRef} className={`detail ${styles.detailPanel}`} role={compact ? "dialog" : "region"} aria-modal={compact || undefined} aria-labelledby={`${id}-selected`} aria-hidden={modalOpen || undefined} inert={modalOpen}>
            <div className={styles.detailHeading}><p>{msg("Selected item", "Napiling suplay")}</p><button type="button" className={styles.close} aria-label={msg("Close details", "Isara ang detalye")} onClick={onClose}>×</button></div>
            <h2 id={`${id}-selected`}>{selected.name}</h2>
            <p className={layout.onHand} data-stock-quantity>{amount(selected.quantity, selected.detail)}</p>
            <p className={layout.quantityLabel}>{msg("On hand", "Kasalukuyang dami")}</p>
            <div className={styles.selectedStatus}>{badge(selected)}{selected.ordered && <span>{groupLabel("Order requested")}</span>}</div>
            <dl className={styles.facts}>
              <div><dt>{msg("Reorder level", "Antas ng pag-order")}</dt><dd>{amount(selected.threshold, selected.detail)}</dd></div>
              <div><dt>{msg("Unit", "Yunit")}</dt><dd>{selected.detail || msg("Not recorded", "Hindi nakatala")}</dd></div>
            </dl>
            <div className={styles.actions}>{["Record a delivery", "Record usage", "Order more"].map((action, index) =>
              <button type="button" className={index === 0 ? "primary" : undefined} key={action} hidden={inVessel} disabled={!canEdit} onClick={(event) => { actionRef.current = event.currentTarget; onAction(action, selected); }}>{t(action)}</button>
            )}</div>
            <p className={styles.disclaimer}>{msg("Low stock means the quantity is below its reorder level. An order request does not change stock on hand.", "Mababa ang suplay kapag mas kaunti sa antas ng pag-order. Hindi nagbabago ang dami kapag humiling ng order.")}</p>
            <h3>{t("History")}</h3>
            {selected.history.length ? selected.history.map((entry, index) => <div className={`history ${styles.historyItem}`} key={`${entry}-${index}`}><span className="history-dot" aria-hidden="true" /><strong>{entry}</strong></div>) : <p className={styles.noFile}>{msg("No stock movements recorded.", "Wala pang nakatalang galaw ng suplay.")}</p>}
            <button type="button" className={styles.print} onClick={() => window.print()}>{t("Print history")}</button>
          </aside>
        </>}
      </div>
    </section>
  );
}
