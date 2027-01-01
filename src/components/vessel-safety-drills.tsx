"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAccess } from "./access-provider";
import { StatusBadge } from "./status-badge";
import { canEditMaintenance } from "./vessel-pms-console";
import { vesselPath } from "@/lib/permissions";
import { saveAttachment } from "@/lib/attachments";
import { DrillAttendance } from "./drill-attendance";
import {
  attendance,
  DRILL_CADENCES,
  SAFETY_DRILLS,
  buildDrillBook,
  drillNextDue,
  formatDrillDate,
  summarizeDrillBook,
  toYmd,
  type DrillBookEntry,
} from "@/lib/safety-drills";
import type { RecordItem } from "@/lib/mock";
import pmsStyles from "./vessel-pms.module.css";
import styles from "./vessel-safety-drills.module.css";

function localDateTimeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Modal that records one safety drill against the fleet record book. */
function LogDrillDialog({
  boat,
  book,
  crew,
  initialId,
  onClose,
  onSaved,
  onPersist,
}: {
  boat: number;
  book: DrillBookEntry[];
  crew: RecordItem[];
  initialId: string;
  onClose: () => void;
  onSaved: (name: string, nextDue: string) => void;
  onPersist: (rows: RecordItem[]) => Promise<void>;
}) {
  const [drillId, setDrillId] = useState(initialId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [conducted, setConducted] = useState(localDateTimeValue(new Date()));
  const [absent, setAbsent] = useState<string[]>([]);

  const entry = book.find((item) => item.def.id === drillId) || book[0];
  const datePart = conducted.slice(0, 10);
  const nextDue = /^\d{4}-\d{2}-\d{2}$/.test(datePart)
    ? drillNextDue(datePart, entry.def.months)
    : "";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const conductedAt = String(data.get("conducted") || "");
    const conductedDate = conductedAt.slice(0, 10);
    const officer = String(data.get("officer") || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(conductedDate)) {
      setError("Enter the date and time the drill was conducted.");
      return;
    }
    if (conductedDate > toYmd(new Date())) {
      setError("A drill cannot be logged for a future date.");
      return;
    }
    if (!officer) {
      setError("Enter the conducting officer for this drill.");
      return;
    }
    if (crew.length && absent.length >= crew.length) {
      setError("Tick at least one person who joined.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const attachments: string[] = [];
      const file = data.get("attachment");
      if (file instanceof File && file.size > 0) {
        attachments.push(await saveAttachment(file, boat, "drills"));
      }
      const due = drillNextDue(conductedDate, entry.def.months);
      const duration = Number(data.get("duration") || "");
      const crewCount = Number(data.get("crewCount") || "");
      const record: RecordItem = {
        id: crypto.randomUUID(),
        boat,
        section: "drills",
        name: entry.def.name,
        detail: `${entry.def.cadence} safety drill`,
        history: [`${formatDrillDate(conductedDate)} · ${officer}`],
        drill: {
          conductedAt,
          nextDue: due,
          officer,
          durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : undefined,
          crewCount: Number.isFinite(crewCount) && crewCount > 0 ? crewCount : undefined,
          remarks: String(data.get("remarks") || "").trim() || undefined,
          ...attendance(crew, absent),
        },
        ...(attachments.length ? { attachments } : {}),
      };
      await onPersist([record]);
      onSaved(entry.def.name, due);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Save failed. Reload and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={pmsStyles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        className={pmsStyles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-drill-title"
      >
        <div className={`${pmsStyles.modalHeading} flex items-start justify-between gap-4`}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#D97706]">
              FLEET OPERATIONS · SAFETY DRILLS
            </p>
            <h2 id="log-drill-title">Log Safety Drill</h2>
          </div>
          <button
            type="button"
            className={pmsStyles.secondary}
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {error && (
          <p role="alert" className={pmsStyles.error}>
            {error}
          </p>
        )}
        <form onSubmit={submit}>
          <label>
            Drill Type
            <select value={drillId} onChange={(event) => setDrillId(event.target.value)}>
              {SAFETY_DRILLS.map((drill) => (
                <option key={drill.id} value={drill.id}>
                  {drill.name}
                </option>
              ))}
            </select>
            <small className={styles.helper}>
              Mandated frequency: {entry.def.cadence} · Last conducted:{" "}
              {entry.logged ? formatDrillDate(entry.lastConducted) : "Not recorded yet"}
            </small>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Date &amp; Time Conducted
              <input
                type="datetime-local"
                name="conducted"
                required
                value={conducted}
                onChange={(event) => setConducted(event.target.value)}
              />
            </label>
            <div className={styles.previewField}>
              <span className={styles.fieldLabel}>Next Due (auto)</span>
              <strong>{nextDue ? formatDrillDate(nextDue) : "—"}</strong>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Conducting Officer
              <input name="officer" required placeholder="Chief Mate" />
            </label>
            <label>
              Duration (min)
              <input type="number" name="duration" min="1" max="480" placeholder="45" />
            </label>
          </div>
          {crew.length > 0 ? (
            <DrillAttendance crew={crew} absent={absent} onChange={setAbsent} say={([en]) => en} disabled={busy} />
          ) : (
            <label>
              Crew participating
              <input type="number" name="crewCount" min="1" max="60" />
            </label>
          )}
          <label>
            Observations &amp; Remarks
            <textarea
              name="remarks"
              rows={3}
              placeholder="Coverage, timing, findings and follow-up actions…"
            />
          </label>
          <label>
            Attachment (PDF or JPG · optional)
            <input type="file" name="attachment" accept=".pdf,application/pdf,image/jpeg,image/png" />
          </label>
          <div className={pmsStyles.modalActions}>
            <button type="button" className={pmsStyles.secondary} disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={pmsStyles.primary} disabled={busy}>
              {busy ? "Saving…" : "Save & Record Drill"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Safety Drills record book for one boat: the 11 mandated drills grouped
 * by SMS cadence with last-conducted / next-due dates, shared status badges and
 * the Allow Edits-gated Log Drill action.
 */
export function VesselSafetyDrills({
  boat,
  records,
  onPersist,
}: {
  boat: number;
  records: RecordItem[];
  onPersist: (rows: RecordItem[]) => Promise<void>;
}) {
  const access = useAccess();
  const pathname = usePathname();
  // "Back to Maintenance" returns to the hub this page was opened from.
  const base = boat === 1 && pathname.startsWith("/boats/")
    ? pathname.replace(/\/(pms|drills)$/, "")
    : vesselPath(access, boat, "parts");
  const editable = canEditMaintenance(access);
  const book = buildDrillBook(records.filter((record) => record.boat === boat));
  const summary = summarizeDrillBook(book);
  // "Record drill" on another page opens the form for that drill straight away.
  const asked = useSearchParams().get("log");
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  if (asked !== opened) {
    setOpened(asked);
    if (asked && editable && book.some((entry) => entry.def.id === asked)) setLoggingId(asked);
  }
  const [notice, setNotice] = useState("");

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <div>
          <p className="eyebrow">FLEET OPERATIONS · SAFETY &amp; COMPLIANCE</p>
          <h1>Safety Drills</h1>
          <p className={styles.subtitle}>
            {summary.total} mandated drills · M/TUG Sedar {boat} · {summary.overdue} overdue ·{" "}
            {summary.dueSoon} due soon{summary.unrecorded > 0 && ` · ${summary.unrecorded} not recorded yet`}
          </p>
        </div>
        <Link href={base} className={pmsStyles.secondary}>
          ← Back to Maintenance
        </Link>
      </div>

      {notice && (
        <p role="status" className={pmsStyles.notice}>
          {notice}
        </p>
      )}

      <div className={styles.grid}>
        {DRILL_CADENCES.map((cadence) => {
          const entries = book.filter((entry) => entry.def.cadence === cadence);
          return (
            <section
              key={cadence}
              className={styles.column}
              aria-label={`${cadence} drills`}
            >
              <header className={styles.columnHead}>
                <h2>{cadence}</h2>
                <span>
                  {entries.length} {entries.length === 1 ? "drill" : "drills"}
                </span>
              </header>
              <ul className={styles.list}>
                {entries.map((entry) => (
                  <li key={entry.def.id} className={styles.drill}>
                    <div className={styles.drillTop}>
                      <strong>{entry.def.name}</strong>
                      <StatusBadge status={entry.status} />
                    </div>
                    <dl className={styles.dates}>
                      <div>
                        <dt>Last conducted</dt>
                        <dd>{formatDrillDate(entry.lastConducted)}</dd>
                      </div>
                      <div>
                        <dt>Next due</dt>
                        <dd>{formatDrillDate(entry.nextDue)}</dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      className={`${pmsStyles.secondary} ${styles.logButton}`}
                      disabled={!editable}
                      title={editable ? undefined : "Maintenance edit permission required"}
                      onClick={() => {
                        setNotice("");
                        setLoggingId(entry.def.id);
                      }}
                    >
                      Log Drill
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {loggingId && (
        <LogDrillDialog
          boat={boat}
          book={book}
          crew={records.filter((record) => record.boat === boat && record.section === "crew")}
          initialId={loggingId}
          onClose={() => {
            setLoggingId(null);
            // Drop the link's request, so asking for the same drill again opens the form again.
            if (asked) window.history.replaceState(null, "", pathname);
          }}
          onPersist={onPersist}
          onSaved={(name, due) =>
            setNotice(`Drill recorded — ${name} next due ${formatDrillDate(due)}.`)
          }
        />
      )}
    </div>
  );
}
