"use client";
import { CrewDrills } from "./drill-attendance";
import { StatusBadge } from "./status-badge";

import { usePathname } from "next/navigation";
import { useAccess } from "./access-provider";
import { mayEdit, mayView } from "@/lib/permissions";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ShellIcon } from "@/components/shell-icon";
import { openAttachment } from "@/lib/attachments";
import { documentExpiry, documentGroup, type DocumentFilter } from "@/lib/documents";
import { daysLeft, type RecordItem } from "@/lib/mock";
import styles from "./vessel-record-workspace.module.css";

const filters: DocumentFilter[] = ["All", "Expired", "Expiring soon", "Valid", "No expiry"];
const compactQuery = "(max-width: 1200px)";
function subscribeToCompact(callback: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const compactSnapshot = () => window.matchMedia(compactQuery).matches;
const serverSnapshot = () => false;

export type VesselRecordWorkspaceProps = {
  mode?: "documents" | "crew";
  boat: number;
  records: RecordItem[];
  selected: RecordItem | null;
  lang: string;
  modalOpen: boolean;
  t: (text: string) => string;
  onSelect: (record: RecordItem) => void;
  onClose: () => void;
  onAdd: () => void;
  onUpload: () => void;
  onRenew: (record: RecordItem) => void;
  onMove?: () => void;
  onNotice: (notice: string) => void;
};

export function VesselRecordWorkspace({
  mode = "documents", boat, records, selected, lang, modalOpen, t,
  onSelect, onClose, onAdd, onUpload, onRenew, onMove, onNotice,
}: VesselRecordWorkspaceProps) {
  const crew = mode === "crew";
  const onVesselPage = usePathname().startsWith("/boats/");
  const viewerAccess = useAccess();
  // Fleet staff only view here and edit in the fleet workspace; the vessel's own account edits in place.
  const mayChange = mayEdit(viewerAccess, crew ? "crew" : "documents");
  const inVessel = onVesselPage && (!viewerAccess.assignedVessel || !mayChange);
  const Heading = onVesselPage ? "h1" : "h2";
  const canEdit = !inVessel && mayChange;
  // A person and their papers are two settings: someone may keep the crew list without seeing the papers.
  const papers = !crew || mayView(viewerAccess, "crew-papers"), paperEdit = crew ? mayEdit(viewerAccess, "crew-papers") && !(onVesselPage && !viewerAccess.assignedVessel) : canEdit;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [role, setRole] = useState("");
  const [sort, setSort] = useState("expiry");
  const [downloading, setDownloading] = useState<string | null>(null);
  const compact = useSyncExternalStore(subscribeToCompact, compactSnapshot, serverSnapshot);
  const detailRef = useRef<HTMLElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);
  const actionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef(onClose);
  const modalRef = useRef(modalOpen);
  const id = useId();
  const msg = (en: string, fil: string) => lang === "fil" ? fil : en;
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (modalRef.current && !modalOpen && compact) (actionTriggerRef.current || uploadRef.current)?.focus();
    modalRef.current = modalOpen;
  }, [modalOpen, compact]);
  useEffect(() => {
    if (!compact || !selected?.id) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = detailRef.current;
    const controls = () => Array.from(panel?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]") || []);
    controls()[0]?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (modalRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === "Tab") {
        const elements = controls();
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handleKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [compact, selected?.id]);

  const documents = records.filter((record) => record.boat === boat && record.section === mode);
  const needsReview = (record: RecordItem) => (daysLeft(record) ?? Infinity) <= 30;
  const reviewGroup = (record: RecordItem) => needsReview(record) ? "Needs review" : record.days === undefined ? "Not recorded" : "No expiry flags";
  const activeFilters = !papers ? ["All"] : crew ? ["All", "Needs review", "No expiry flags", "Not recorded"] : filters;
  const visible = documents.filter((record) =>
    (filter === "All" || (crew ? reviewGroup(record) : documentGroup(record)) === filter) &&
    (!crew || !role || record.role === role) &&
    `${record.name} ${record.role || ""} ${record.detail}`.toLowerCase().includes(query.trim().toLowerCase()),
  ).sort((a, b) => (sort === "expiry" ? (a.days ?? Infinity) - (b.days ?? Infinity) || 0 : 0) ||
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  const attentionCount = documents.filter((record) => ["Expired", "Expiring soon"].includes(documentGroup(record))).length;
  const formatDate = (record: RecordItem) => {
    const expiry = documentExpiry(record);
    return expiry
      ? new Intl.DateTimeFormat(lang === "fil" ? "fil-PH" : "en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(expiry)
      : crew ? msg("Not recorded", "Hindi nakatala") : t("No expiry");
  };
  const timeLabel = (record: RecordItem) => {
    const left = daysLeft(record);
    return left === undefined ? ""
      : left < 0 ? msg(`${-left} ${left === -1 ? "day" : "days"} overdue`, `${-left} araw nang paso`)
      : left === 0 ? msg("Expires today", "Mapapaso ngayon")
      : msg(`${left} ${left === 1 ? "day" : "days"} left`, `${left} araw na lang`);
  };
  const stateBadge = (record: RecordItem) => (
    <StatusBadge status={crew ? reviewGroup(record) : documentGroup(record)}>
      {crew
        ? msg(reviewGroup(record), needsReview(record) ? "Kailangang suriin" : record.days === undefined ? "Hindi nakatala" : "Walang babala sa pagkapaso")
        : t(documentGroup(record) === "Expiring soon" ? msg("Due soon", "Malapit nang mapaso") : documentGroup(record))}
    </StatusBadge>
  );
  const resetFilters = () => { setQuery(""); setFilter("All"); setRole(""); };
  async function downloadCopy(attachment: string, index: number) {
    if (downloading) return;
    setDownloading(attachment);
    try {
      const blob = await openAttachment(attachment);
      if (!blob) { onNotice(msg("File unavailable.", "Hindi makita ang file.")); return; }
      const extension = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[blob.type] || "bin";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = blob instanceof File ? blob.name : `certificate-${index + 1}.${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { onNotice(msg("File unavailable.", "Hindi makita ang file.")); }
    finally { setDownloading(null); }
  }

  // The next step comes first: start the renewal, then upload the new copy.
  const startRenewal = !!selected && paperEdit && needsReview(selected) && !selected.renewal;
  const renewButton = selected && <button type="button" className={startRenewal ? "primary" : undefined} onClick={() => onRenew(selected)} hidden={!paperEdit} disabled={selected.renewal}>
                {selected.renewal ? msg("Renewal started", "Sinimulan ang renewal") : t("I have started the renewal")}
              </button>;

  return (
    <section className={styles.documents} data-record-workspace data-documents-workspace={!crew || undefined} data-crew-workspace={crew || undefined} aria-labelledby={`${id}-heading`}>
      <div className={styles.heading}>
        <div>
          <Heading id={`${id}-heading`}>{t(crew ? "Crew" : "Documents")}</Heading>
          <p>{crew
            ? !papers ? msg(`Sedar ${boat} · ${documents.length} assigned`, `Sedar ${boat} · ${documents.length} tauhan`) : msg(`Sedar ${boat} · ${documents.length} assigned · ${attentionCount} ${attentionCount === 1 ? "record needs" : "records need"} review`, `Sedar ${boat} · ${documents.length} tauhan · ${attentionCount} talang kailangang suriin`)
            : msg(`Sedar ${boat} · ${documents.length} documents · ${attentionCount} need attention`, `Sedar ${boat} · ${documents.length} dokumento · ${attentionCount} kailangan ng pansin`)}</p>
        </div>
        <button className="primary" type="button" hidden={inVessel} disabled={!canEdit} onClick={onAdd}><span aria-hidden="true">+</span> {t(crew ? "Add a crew member" : "Add a document")}</button>
      </div>

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <ShellIcon name="search" />
          <span className="sr-only">{crew ? msg("Search crew", "Maghanap ng tauhan") : msg("Search documents", "Maghanap ng dokumento")}</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={crew ? msg("Search crew by name or role…", "Maghanap ng pangalan o tungkulin…") : msg("Search documents or references…", "Maghanap ng dokumento o sanggunian…")} />
        </label>
        <div className={styles.filters} role="group" aria-label={crew ? msg("Crew record checks", "Pagsusuri ng tala ng tauhan") : msg("Document status", "Katayuan ng dokumento")}>
          {activeFilters.map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >{crew ? msg(value, ({ All: "Lahat", "Needs review": "Kailangang suriin", "No expiry flags": "Walang babala", "Not recorded": "Hindi nakatala" } as Record<string, string>)[value]) : t(value)} <span>{value === "All" ? documents.length : documents.filter((record) => (crew ? reviewGroup(record) : documentGroup(record)) === value).length}</span></button>
          ))}
        </div>
        {crew && <label className={styles.sort}>
          <span className="sr-only">{msg("Filter by role", "Salain ayon sa tungkulin")}</span>
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">{msg("All roles", "Lahat ng tungkulin")}</option>
            {[...new Set(documents.map((record) => record.role).filter((value): value is string => Boolean(value)))].sort().map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>}
        {papers && <label className={styles.sort}>
          <span className="sr-only">{crew ? msg("Sort crew", "Ayusin ang tauhan") : msg("Sort documents", "Ayusin ang mga dokumento")}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="expiry">{crew ? msg("Needs review first", "Unahin ang kailangang suriin") : msg("Expiry soonest", "Pinakamalapit na pagkapaso")}</option>
            <option value="name">{crew ? msg("Crew name", "Pangalan ng tauhan") : msg("Document name", "Pangalan ng dokumento")}</option>
          </select>
        </label>}
      </div>
      {(query || filter !== "All" || role) && <div className={styles.filterSummary}>
        <span role="status">{crew ? msg(`${visible.length} of ${documents.length} crew members`, `${visible.length} sa ${documents.length} tauhan`) : msg(`${visible.length} of ${documents.length} documents`, `${visible.length} sa ${documents.length} dokumento`)}</span>
        <button type="button" onClick={resetFilters}>{msg("Clear filters", "Alisin ang mga filter")}</button>
      </div>}

      <div className={`${styles.layout}${selected ? ` ${styles.hasDetail}` : ""}`}>
        <div className={styles.list}>
          <table className={styles.table} role="table">
            <caption className="sr-only">{crew ? msg(`Crew for Sedar ${boat}`, `Mga tauhan ng Sedar ${boat}`) : msg(`Documents for Sedar ${boat}`, `Mga dokumento ng Sedar ${boat}`)}</caption>
            <thead><tr>
              <th scope="col">{crew ? msg("Crew member", "Tauhan") : msg("Document / issuer or reference", "Dokumento / tagapagbigay o sanggunian")}</th>
              <th scope="col">{crew ? msg("Role", "Tungkulin") : msg("Expiry date", "Petsa ng pagkapaso")}</th>
              {papers && <th scope="col">{crew ? msg("Credential check", "Pagsusuri ng tala") : msg("Status", "Katayuan")}</th>}
              <th scope="col"><span className="sr-only">{msg("Open", "Buksan")}</span></th>
            </tr></thead>
            <tbody>
              {visible.map((record) => (
                <tr key={record.id} data-selected={selected?.id === record.id}>
                  <td className={styles.identityCell}>
                    <button type="button" className={`record-row ${styles.documentButton}`} onClick={() => onSelect(record)}>
                      {crew ? <span className={styles.avatar} aria-hidden="true">{record.name.replace(/^Capt\.\s*/, "").split(/\s+/).filter((_, index, names) => index === 0 || index === names.length - 1).map((name) => name[0]).join("")}</span> : <ShellIcon name="documents" />}
                      <span><strong id={`${id}-${record.id}`}>{record.name}</strong>{!crew && <small>{record.detail}</small>}</span>
                    </button>
                  </td>
                  <td className={styles.expiryCell}>
                    <span>{crew ? record.role || msg("Not recorded", "Hindi nakatala") : formatDate(record)}</span>
                    {!crew && record.days !== undefined && <small data-status={documentGroup(record)}>{timeLabel(record)}</small>}
                  </td>
                  {papers && <td className={styles.statusCell}>{stateBadge(record)}{crew && needsReview(record) && <small>{timeLabel(record)}</small>}{record.renewal && <small>{msg("Renewal started", "Sinimulan ang renewal")}</small>}</td>}
                  <td className={styles.actionCell}>
                    <button type="button" className={styles.openDocument} onClick={() => onSelect(record)} aria-label={msg("View details", "Tingnan ang detalye")} aria-describedby={`${id}-${record.id}`} title={record.name}><span aria-hidden="true">→</span></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <div className={styles.empty}>
            <ShellIcon name="search" />
            <h3>{crew ? msg("No crew found", "Walang nahanap na tauhan") : msg("No documents found", "Walang nahanap na dokumento")}</h3>
            <p>{crew ? msg("Try another name, role, or record check.", "Subukan ang ibang pangalan, tungkulin, o katayuan.") : msg("Try another name, issuer, or status.", "Subukan ang ibang pangalan, tagapagbigay, o katayuan.")}</p>
            <button type="button" onClick={resetFilters}>{msg("Clear filters", "Alisin ang mga filter")}</button>
          </div>}
          <p className={styles.footer} role="status">{crew ? msg(`Showing ${visible.length} of ${documents.length} assigned crew`, `Ipinapakita ang ${visible.length} sa ${documents.length} tauhan`) : msg(`Showing ${visible.length} of ${documents.length} documents`, `Ipinapakita ang ${visible.length} sa ${documents.length} dokumento`)}</p>
        </div>

        {selected && <>
          {compact && <button type="button" className={styles.backdrop} aria-label={msg("Close details", "Isara ang detalye")} onClick={onClose} tabIndex={-1} aria-hidden="true" />}
          <aside
            ref={detailRef}
            className={`detail ${styles.detailPanel}`}
            role={compact ? "dialog" : "region"}
            aria-modal={compact ? true : undefined}
            aria-labelledby={`${id}-selected-title`}
            aria-hidden={modalOpen || undefined}
            inert={modalOpen}
          >
            <div className={styles.detailHeading}>
              <p>{crew ? msg("Selected crew member", "Napiling tauhan") : msg("Selected document", "Napiling dokumento")}</p>
              <button type="button" className={styles.close} aria-label={msg("Close details", "Isara ang detalye")} onClick={onClose}>×</button>
            </div>
            <h2 id={`${id}-selected-title`}>{selected.name}</h2>
            {crew && <p className={styles.memberRole}>{selected.role || msg("Role not recorded", "Hindi nakatala ang tungkulin")} · Sedar {boat}</p>}
            {papers && <div className={styles.selectedStatus}>{stateBadge(selected)}<span>{timeLabel(selected)}</span></div>}
            {crew && papers && <p className={styles.disclaimer}>{msg("Credential type is not specified in this record. Expiry flags are not a qualification or manning assessment.", "Hindi tinukoy ang uri ng kredensyal. Ang babala sa pagkapaso ay hindi pagtatasa ng kwalipikasyon o kinakailangang tauhan.")}</p>}
            <dl className={styles.facts}>
              {papers && <div><dt>{msg("Expiry date", "Petsa ng pagkapaso")}</dt><dd>{formatDate(selected)}</dd></div>}
              <div><dt>{crew ? msg("Assignment note", "Tala ng pagtatalaga") : msg("Issuer / reference", "Tagapagbigay / sanggunian")}</dt><dd>{selected.detail}</dd></div>
            </dl>
            {paperEdit && needsReview(selected) && <div className={styles.renewSteps}>
              <strong>{msg("What to do", "Ano ang gagawin")}</strong>
              <ol>
                <li data-done={selected.renewal || undefined}>{selected.renewal ? msg("Renewal started.", "Nasimulan na ang renewal.") : msg("Arrange the renewal, then tap “I have started the renewal”.", "Asikasuhin ang renewal, saka pindutin ang “Sinimulan ko na ang pag-renew”.")}</li>
                <li>{msg("When you have the new certificate, tap “Upload new copy”.", "Kapag nasa iyo na ang bagong sertipiko, pindutin ang “Mag-upload ng bagong kopya”.")}</li>
              </ol>
            </div>}
            <div className={styles.actions}>
              {startRenewal && renewButton}
              <button ref={uploadRef} hidden={!paperEdit} type="button" className={startRenewal ? undefined : "primary"} onClick={(event) => { actionTriggerRef.current = event.currentTarget; onUpload(); }}>{t("Upload new copy")}</button>
              {!startRenewal && renewButton}
              {crew && onMove && <button hidden={inVessel} disabled={!canEdit} type="button" onClick={(event) => { actionTriggerRef.current = event.currentTarget; onMove(); }}>{t("Move to another boat")}</button>}
            </div>
            {papers && <><h3>{t("Current and past copies")}</h3>
            {selected.attachments?.length
              ? selected.attachments.map((attachment, index) => (
                  <button type="button" className={styles.download} key={attachment} disabled={downloading !== null} onClick={() => downloadCopy(attachment, index)}>
                    <ShellIcon name="documents" />{msg("Download copy", "I-download ang kopya")} {index + 1}
                  </button>
                ))
              : <p className={styles.noFile}>{msg("No file uploaded yet. Upload a copy to keep it with this record.", "Wala pang na-upload na file. Mag-upload ng kopya para sa talang ito.")}</p>}</>}
            {crew && <CrewDrills heading="h3" person={selected} records={records} say={([en, fil]) => msg(en, fil)} />}
            {papers && <h3>{t("History")}</h3>}
            {selected.history.map((entry, index) => (
              <div className={`history ${styles.historyItem}`} key={`${entry}-${index}`}><span className="history-dot" aria-hidden="true" /><strong>{entry}</strong></div>
            ))}
            <button type="button" hidden={!papers} className={styles.print} onClick={() => window.print()}>{t("Print history")}</button>
          </aside>
        </>}
      </div>
    </section>
  );
}
