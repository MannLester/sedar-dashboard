"use client";
import { StatusBadge } from "./status-badge";

import { usePathname } from "next/navigation";
import { useAccess } from "./access-provider";
import { mayEdit } from "@/lib/permissions";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ShellIcon } from "@/components/shell-icon";
import { maintenanceGroup, remainingHours } from "@/lib/maintenance";
import type { RecordItem } from "@/lib/mock";
import styles from "./vessel-record-workspace.module.css";
import layout from "./vessel-maintenance.module.css";

const filters = ["All", "Due now", "Due soon", "Not due", "Not recorded", "Issue found"];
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

export function VesselMaintenance({ boat, records, selected, lang, modalOpen, t, onSelect, onClose, onAction }: Props) {
  const inVessel = usePathname().startsWith("/boats/");
  const viewerAccess = useAccess();
  const canEdit = !inVessel && mayEdit(viewerAccess, "vessel-maintenance");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState("remaining");
  const compact = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const modalRef = useRef(modalOpen);
  const actionRef = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const msg = (en: string, fil: string) => lang === "fil" ? fil : en;
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (modalRef.current && !modalOpen && compact) actionRef.current?.focus();
    modalRef.current = modalOpen;
  }, [modalOpen, compact]);
  useEffect(() => {
    if (!compact || !selected?.id) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]") || []);
    controls()[0]?.focus();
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

  const equipment = records.filter((record) => record.boat === boat && record.section === "parts");
  const byRemaining = (a: RecordItem, b: RecordItem) =>
    ((remainingHours(a) ?? Infinity) - (remainingHours(b) ?? Infinity) || 0) || a.name.localeCompare(b.name, undefined, { numeric: true });
  const visible = equipment.filter((record) =>
    (filter === "All" || maintenanceGroup(record) === filter) &&
    `${record.name} ${record.detail}`.toLowerCase().includes(query.trim().toLowerCase()),
  ).sort(sort === "remaining" ? byRemaining : (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const defaultRecord = selected || [...equipment].sort(byRemaining)[0];
  const labels: Record<string, string> = { All: "Lahat", "Due now": "Kailangan na", "Due soon": "Malapit na", "Not due": "Hindi pa kailangan", "Not recorded": "Hindi nakatala", "Issue found":"May isyu" };
  const groupLabel = (group: string) => msg(group, labels[group]);
  const hours = (value: number | undefined) => Number.isFinite(value) ? `${value!.toLocaleString(lang === "fil" ? "fil-PH" : "en-GB")} h` : "—";
  const remainingLabel = (record: RecordItem) => {
    const remaining = remainingHours(record);
    return remaining === undefined ? groupLabel("Not recorded")
      : remaining < 0 ? msg(`${hours(-remaining)} overdue`, `${hours(-remaining)} lampas na`)
      : remaining === 0 ? msg("Service due now", "Kailangan na ng serbisyo")
      : msg(`${hours(remaining)} left`, `${hours(remaining)} na lang`);
  };
  const badge = (record: RecordItem) => <StatusBadge status={maintenanceGroup(record)}>{groupLabel(maintenanceGroup(record))}</StatusBadge>;
  const clear = () => { setQuery(""); setFilter("All"); };
  const dueNow = equipment.filter((record) => maintenanceGroup(record) === "Due now").length;
  const dueSoon = equipment.filter((record) => maintenanceGroup(record) === "Due soon").length;

  return (
    <section className={`${styles.documents} ${layout.maintenance}`} data-record-workspace data-maintenance-workspace aria-labelledby={`${id}-heading`}>
      <div className={styles.heading}>
        <div>
          <h2 id={`${id}-heading`}>{t("Maintenance")}</h2>
          <p>{msg(`Sedar ${boat} · ${equipment.length} equipment records · ${dueNow} due now · ${dueSoon} due soon`, `Sedar ${boat} · ${equipment.length} kagamitan · ${dueNow} kailangan na · ${dueSoon} malapit na`)}</p>
        </div>
        <div className={layout.headerActions}>
          <button type="button" hidden={inVessel} disabled={!canEdit || !defaultRecord} onClick={() => onAction("Enter hours", defaultRecord)}>{t("Enter hours")}</button>
          <button type="button" className="primary" hidden={inVessel} disabled={!canEdit || !defaultRecord} onClick={() => onAction("Log a service", defaultRecord)}><span aria-hidden="true">+</span> {t("Log a service")}</button>
        </div>
      </div>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <ShellIcon name="search" /><span className="sr-only">{msg("Search equipment", "Maghanap ng kagamitan")}</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={msg("Search equipment or model…", "Maghanap ng kagamitan o modelo…")} />
        </label>
        <div className={styles.filters} role="group" aria-label={msg("Service status", "Katayuan ng serbisyo")}>
          {filters.map((group) => <button type="button" key={group} aria-pressed={filter === group} onClick={() => setFilter(group)}>
            {groupLabel(group)} <span>{group === "All" ? equipment.length : equipment.filter((record) => maintenanceGroup(record) === group).length}</span>
          </button>)}
        </div>
        <label className={styles.sort}>
          <span className="sr-only">{msg("Sort equipment", "Ayusin ang kagamitan")}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="remaining">{msg("Hours remaining", "Natitirang oras")}</option>
            <option value="name">{msg("Equipment name", "Pangalan ng kagamitan")}</option>
          </select>
        </label>
      </div>
      {(query || filter !== "All") && <div className={styles.filterSummary}>
        <span role="status">{msg(`${visible.length} of ${equipment.length} equipment records`, `${visible.length} sa ${equipment.length} kagamitan`)}</span>
        <button type="button" onClick={clear}>{msg("Clear filters", "Alisin ang mga filter")}</button>
      </div>}
      <div className={`${styles.layout}${selected ? ` ${styles.hasDetail} ${layout.split}` : ""}`}>
        <div className={styles.list}>
          <table className={styles.table} role="table">
            <caption className="sr-only">{msg(`Equipment for Sedar ${boat}`, `Kagamitan ng Sedar ${boat}`)}</caption>
            <thead><tr>
              <th scope="col">{msg("Equipment / model", "Kagamitan / modelo")}</th>
              <th scope="col">{msg("Running hours", "Oras ng paggamit")}</th>
              <th scope="col">{msg("Next service at", "Susunod na serbisyo")}</th>
              <th scope="col">{msg("Remaining / status", "Natitira / katayuan")}</th>
              <th scope="col"><span className="sr-only">{msg("Open", "Buksan")}</span></th>
            </tr></thead>
            <tbody>{visible.map((record) => <tr key={record.id} data-selected={selected?.id === record.id}>
              <td className={styles.identityCell}>
                <button type="button" className={`record-row ${styles.documentButton}`} onClick={() => onSelect(record)}>
                  <ShellIcon name="maintenance" /><span><strong id={`${id}-${record.id}`}>{record.name}</strong><small>{record.detail}</small></span>
                </button>
              </td>
              <td className={`${styles.expiryCell} ${layout.running}`}><span className={layout.mobileLabel}>{msg("Running", "Paggamit")}: </span>{hours(record.hours)}</td>
              <td className={`${styles.expiryCell} ${layout.next}`}><span className={layout.mobileLabel}>{msg("Next at", "Susunod")}: </span>{hours(record.next)}</td>
              <td className={`${styles.statusCell} ${layout.remaining}`}><strong>{remainingLabel(record)}</strong>{badge(record)}</td>
              <td className={styles.actionCell}><button type="button" className={styles.openDocument} onClick={() => onSelect(record)} aria-label={msg("View details", "Tingnan ang detalye")} aria-describedby={`${id}-${record.id}`}><span aria-hidden="true">→</span></button></td>
            </tr>)}</tbody>
          </table>
          {!visible.length && <div className={styles.empty}><ShellIcon name="search" /><h3>{msg("No equipment found", "Walang nahanap na kagamitan")}</h3><p>{msg("Try another name, model, or service status.", "Subukan ang ibang pangalan, modelo, o katayuan.")}</p><button type="button" onClick={clear}>{msg("Clear filters", "Alisin ang mga filter")}</button></div>}
          <p className={styles.footer} role="status">{msg(`Showing ${visible.length} of ${equipment.length} equipment records`, `Ipinapakita ang ${visible.length} sa ${equipment.length} kagamitan`)}</p>
        </div>
        {selected && <>
          {compact && <button type="button" className={styles.backdrop} aria-hidden="true" tabIndex={-1} onClick={onClose} />}
          <aside ref={panelRef} className={`detail ${styles.detailPanel}`} role={compact ? "dialog" : "region"} aria-modal={compact || undefined} aria-labelledby={`${id}-selected`} aria-hidden={modalOpen || undefined} inert={modalOpen}>
            <div className={styles.detailHeading}><p>{msg("Selected equipment", "Napiling kagamitan")}</p><button type="button" className={styles.close} aria-label={msg("Close details", "Isara ang detalye")} onClick={onClose}>×</button></div>
            <h2 id={`${id}-selected`}>{selected.name}</h2><p className={styles.memberRole}>{selected.detail}</p>
            <div className={styles.selectedStatus}>{badge(selected)}<span>{remainingLabel(selected)}</span></div>
            <dl className={styles.facts}>
              <div><dt>{msg("Running hours", "Oras ng paggamit")}</dt><dd>{hours(selected.hours)}</dd></div>
              <div><dt>{msg("Next service at", "Susunod na serbisyo")}</dt><dd>{hours(selected.next)}</dd></div>
            </dl>
            <div className={styles.actions}>{["Log a service", "Enter hours", "Plan service"].map((action, index) =>
              <button type="button" className={index === 0 ? "primary" : undefined} key={action} hidden={inVessel} disabled={!canEdit} onClick={(event) => { actionRef.current = event.currentTarget; onAction(action, selected); }}>{t(action)}</button>
            )}</div>
            <p className={styles.disclaimer}>{msg("Service status is based on saved running hours. Due soon means 50 h or less remaining.", "Batay sa nakatalang oras ang katayuan. Malapit na kapag 50 h o mas kaunti ang natitira.")}</p>
            {selected.issues?.map((issue,i)=><p role="note" key={i}>{msg("Outstanding finding","Natitirang isyu")}: {issue}</p>)}
            <h3>{t("History")}</h3>
            {selected.history.length ? selected.history.map((entry, index) => <div className={`history ${styles.historyItem}`} key={`${entry}-${index}`}><span className="history-dot" aria-hidden="true" /><strong>{entry}</strong></div>) : <p className={styles.noFile}>{msg("No service history recorded.", "Wala pang nakatalang serbisyo.")}</p>}
            <button type="button" className={styles.print} onClick={() => window.print()}>{t("Print history")}</button>
          </aside>
        </>}
      </div>
    </section>
  );
}
