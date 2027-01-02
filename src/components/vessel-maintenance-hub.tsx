"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccess } from "./access-provider";
import { ShellIcon } from "./shell-icon";
import { StatusBadge } from "./status-badge";
import { mayView, vesselPath } from "@/lib/permissions";
import { buildDrillBook, summarizeDrillBook } from "@/lib/safety-drills";
import { currentOil, oilAlerts } from "@/lib/oil-analysis";
import { label, serviceHoursLeft, status, type RecordItem } from "@/lib/mock";
import styles from "./vessel-maintenance-hub.module.css";

/**
 * Maintenance launchpad for a boat: the cards open the Engine Room PMS Console,
 * the Safety Drills record book and Oil Analysis. The Daily Engine Log and work
 * order actions stay inside the PMS Console — nothing mutates from this hub.
 */
export function VesselMaintenanceHub({
  boat,
  records,
}: {
  boat: number;
  records: RecordItem[];
}) {
  const access = useAccess();
  const pathname = usePathname();
  // Stay under whichever hub URL opened this page (`/boats/sedar-1/maintenance`
  // or the `/boats/1/parts` alias); only the `?boat=1` workspace alias falls
  // back to the account's canonical maintenance path.
  const base = pathname.startsWith("/boats/")
    ? pathname
    : vesselPath(access, boat, "parts");
  const summary = summarizeDrillBook(
    buildDrillBook(records.filter((record) => record.boat === boat)),
  );

  const mine = records.filter((record) => record.boat === boat), oil = currentOil(mine, boat), oilDue = oilAlerts(mine).filter((record) => status(record) !== "green");

  // The same rows the Overview counts, kept current by the engine log.
  const machines = records.filter((record) => record.boat === boat && record.section === "parts");
  const attention = machines.filter((record) => status(record) !== "green");
  const next = machines.filter((record) => serviceHoursLeft(record) !== undefined).sort((a, b) => serviceHoursLeft(a)! - serviceHoursLeft(b)!)[0];

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <div>
          <p className="eyebrow">FLEET OPERATIONS · MAINTENANCE</p>
          <h1>Maintenance</h1>
          <p className={styles.subtitle}>
            Planned maintenance and safety drills for M/TUG Sedar {boat} · Batangas Port
          </p>
        </div>
      </div>

      <div className={styles.grid}>
        {mayView(access, "engine") && <Link href={`${base}/pms`} className={styles.card}>
          <span className={styles.watermark} aria-hidden="true">
            <ShellIcon name="maintenance" />
          </span>
          <h2>PMS Console</h2>
          <p>
            Engine-room odometer intervals, due routines and checklist sign-offs for
            M/TUG Sedar {boat}.
          </p>
          <div className={styles.metric}>
            <strong>{next ? label(next) : "No hours yet"}</strong>
            <span>{next ? `Next service · ${next.name}` : "Record hours in the engine log"}</span>
          </div>
          <div className={styles.cardFooter}>
            {attention.length ? <StatusBadge status={attention.some((record) => status(record) === "red") ? "Overdue" : "Due soon"}>{attention.length} {attention.length === 1 ? "needs" : "need"} attention</StatusBadge> : <StatusBadge status="All clear" />}
            <span className={styles.cta}>
              Open PMS Console <b aria-hidden="true">→</b>
            </span>
          </div>
        </Link>}

        {mayView(access, "drills") && <Link href={`${base}/drills`} className={styles.card}>
          <span className={styles.watermark} aria-hidden="true">
            <ShellIcon name="shield" />
          </span>
          <h2>Safety Drills</h2>
          <p>
            Fire, abandon ship and emergency response drills held on their SMS
            cadence, with the record book for M/TUG Sedar {boat}.
          </p>
          <div className={styles.metric}>
            <strong>11 Drills</strong>
            <span>Mandated onboard</span>
          </div>
          <div className={styles.cardFooter}>
            <span className={styles.summary}>
              {summary.overdue} overdue · {summary.dueSoon} due soon{summary.unrecorded > 0 && ` · ${summary.unrecorded} not recorded yet`}
            </span>
            <span className={styles.cta}>
              Open Safety Drills <b aria-hidden="true">→</b>
            </span>
          </div>
        </Link>}

        {mayView(access, "oil") && <Link href={`${base}/oil`} className={styles.card}>
          <span className={styles.watermark} aria-hidden="true">
            <ShellIcon name="inventory" />
          </span>
          <h2>Oil Analysis</h2>
          <p>
            Lube oil samples sent to the laboratory, their results, and when the
            next sample is due for M/TUG Sedar {boat}.
          </p>
          <div className={styles.metric}>
            <strong>{oil.length ? oilDue.length ? label(oilDue[0]) : "All within limits" : "No sample yet"}</strong>
            <span>{oil.length ? `Last taken · ${oil.map((record) => record.oil.taken).sort().at(-1)}` : "Record the first sample"}</span>
          </div>
          <div className={styles.cardFooter}>
            {oilDue.length ? <StatusBadge status={oilDue.some((record) => status(record) === "red") ? "Overdue" : "Needs attention"} /> : <StatusBadge status={oil.length ? "All clear" : "Not recorded"} />}
            <span className={styles.cta}>
              Open Oil Analysis <b aria-hidden="true">→</b>
            </span>
          </div>
        </Link>}
      </div>
    </div>
  );
}
