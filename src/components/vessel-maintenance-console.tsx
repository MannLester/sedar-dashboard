"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useAccess } from "./access-provider";
import { mayAccess } from "@/lib/permissions";
import { canEditMaintenance, VesselPmsConsole } from "./vessel-pms-console";
import { saveFleet } from "@/app/fleet-actions";
import type { RecordItem } from "@/lib/mock";
import pmsStyles from "./vessel-pms.module.css";
import styles from "./vessel-maintenance-console.module.css";

const systems = [
  "Main Engines",
  "Twin Z-Drive",
  "Towing Winch & Hydraulics",
  "Safety & Pumps",
  "Electrical",
];
const machines = [
  "Main Engine (Port)",
  "Main Engine (Starboard)",
  "Aux Generator #1",
  "Aux Generator #2",
  "Aux Generator #3",
];

/** Create dialog for a planned / corrective work order (the console header's CTA). */
function NewWorkOrderDialog({
  boat,
  onClose,
  onSaved,
}: {
  boat: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const machine = String(data.get("equipment") || "");
    const rawHours = String(data.get("intervalHours") || "");
    const intervalHours = rawHours ? Number(rawHours) : undefined;
    const dueDate = String(data.get("dueDate") || "");
    if (machine && (intervalHours === undefined || !Number.isFinite(intervalHours) || intervalHours < 1)) {
      setError("Enter the interval hours for an equipment task.");
      return;
    }
    if (!machine && !dueDate) {
      setError("Set a due date for a calendar task.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const row: RecordItem = {
        id: crypto.randomUUID(),
        boat,
        section: "parts",
        name,
        detail: machine || "Calendar",
        next: machine ? intervalHours : undefined,
        history: [],
        pms: {
          kind: String(data.get("kind")) === "corrective" ? "corrective" : "planned",
          system: String(data.get("system")),
          equipment: machine || undefined,
          intervalHours: machine ? intervalHours : undefined,
          intervalDays: machine ? undefined : 30,
          dueDate: machine ? undefined : dueDate,
          assignedTo: String(data.get("assignee") || "Chief Engineer"),
        },
      };
      await saveFleet([{ id: row.id, data: row, revision: 0 }]);
      onSaved();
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
        aria-labelledby="new-work-order-title"
      >
        <div className={`${pmsStyles.modalHeading} flex items-start justify-between gap-4`}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#D97706]">
              FLEET OPERATIONS · WORK ORDERS
            </p>
            <h2 id="new-work-order-title">New Work Order</h2>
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
            Task / Equipment
            <input name="name" required placeholder="Twin Z-Drive Seawater Pump Impeller Inspect" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              System
              <select name="system">
                {systems.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select name="kind" defaultValue="planned">
                <option value="planned">Planned</option>
                <option value="corrective">Corrective</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Equipment (optional for calendar task)
              <select name="equipment" defaultValue="">
                <option value="">Calendar-based</option>
                {machines.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Interval Hours (if equipment selected)
              <input type="number" name="intervalHours" min="1" placeholder="500" />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Due Date (if calendar-based)
              <input type="date" name="dueDate" />
            </label>
            <label>
              Assigned To
              <input name="assignee" defaultValue="Chief Engineer" required />
            </label>
          </div>
          <div className={pmsStyles.modalActions}>
            <button type="button" className={pmsStyles.secondary} disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={pmsStyles.primary} disabled={busy}>
              {busy ? "Saving…" : "Create work order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Maintenance (PMS) screen for M/TUG Sedar 1: the Engine Room PMS Console is the
 * only view on this route. The console header carries the page's Daily Engine Log
 * entry point and the Allow Edits-gated "+ New Work Order" action.
 */
export function VesselMaintenanceConsole({ boat }: { boat: number }) {
  const access = useAccess();
  const editable = canEditMaintenance(access);
  const [creating, setCreating] = useState(false);
  const [saved, setSaved] = useState(false);

  const headerActions = editable ? (
    <div className={styles.headerActions}>
      {mayAccess(access, "/chief-engineer/monitoring") && (
        <Link
          href={`/chief-engineer/monitoring?vessel=sedar-${boat}`}
          className="button button-secondary button-lg"
        >
          Daily Engine Log
        </Link>
      )}
      <button
        type="button"
        className="button button-primary button-lg"
        onClick={() => {
          setSaved(false);
          setCreating(true);
        }}
      >
        + New Work Order
      </button>
    </div>
  ) : null;

  return (
    <div className={styles.block}>
      {saved && (
        <p role="status" className={styles.notice}>
          Work order saved to the Sedar {boat} maintenance records.
        </p>
      )}
      <VesselPmsConsole boat={boat} headerActions={headerActions} />
      {creating && (
        <NewWorkOrderDialog
          boat={boat}
          onClose={() => setCreating(false)}
          onSaved={() => setSaved(true)}
        />
      )}
    </div>
  );
}
