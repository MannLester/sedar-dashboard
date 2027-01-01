import { getAccess } from "@/lib/access";
import { mayAccess, mayEdit } from "@/lib/permissions";
import { dataset, supabase } from "@/lib/fleet-store";
import { verifyPin } from "@/lib/pin-store";
import {
  MACHINERY_TABS,
  PMS_INTERVALS,
  PMS_INTERVAL_HOURS,
} from "@/engineer/data/chiefEngineerMockData";
import { meterRowIdForEngine } from "@/lib/mock";
import { EngineLog } from "@/engineer/types/engineLog";
import { PMSChecklist } from "@/engineer/types/pmsChecklist";
import {
  displayMeterOf,
  pmsOdometer,
  nextDueHours,
  isRoutineDue,
} from "@/engineer/utils/engineLog";
const query = (boat: number) =>
  `/rest/v1/engineer_state?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}`;
export async function GET(req: Request) {
  try {
    const actor = await getAccess();
    if (
      !actor ||
      ![
        "/chief-engineer",
        "/chief-engineer/pms",
        "/chief-engineer/monitoring",
        "/chief-engineer/pms/history",
      ].some((p) => mayAccess(actor, p))
    )
      return new Response("Forbidden", { status: 403 });
    const boat = Number(new URL(req.url).searchParams.get("boat"));
    if (!Number.isInteger(boat) || boat < 1 || boat > 9 ||
        (actor.assignedVessel && (boat !== 1 || !mayAccess(actor, "/chief-engineer/monitoring"))))
      return new Response("Forbidden", { status: 403 });
    const [row] = await (await supabase(query(boat))).json();
    return Response.json(row || null, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response("Unable to load engineering records", { status: 503 });
  }
}
export async function PUT(req: Request) {
  try {
    const actor = await getAccess();
    if (!actor) return new Response("Forbidden", { status: 403 });
    const boat = Number(new URL(req.url).searchParams.get("boat"));
    const { data, revision, pin, approval } = await req.json();
    if (
      !Number.isInteger(boat) ||
      boat < 1 ||
      boat > 9 ||
      (actor.assignedVessel && boat !== 1) ||
      !Array.isArray(data.logs) ||
      data.logs.length !== MACHINERY_TABS.length ||
      !Array.isArray(data.checklists) ||
      JSON.stringify(data).length > 3500000
    )
      return new Response("Invalid records", { status: 400 });
    const [old] = await (await supabase(query(boat))).json();
    if ((old?.revision || 0) !== revision)
      return new Response("Records changed. Reload and retry.", {
        status: 409,
      });
    const before = old?.data;
    const engineIds = MACHINERY_TABS.map((tab) => tab.id);
    if (
      new Set(data.logs.map((l: EngineLog) => l.engineId)).size !==
        MACHINERY_TABS.length ||
      data.logs.some(
        (l: EngineLog) =>
          !engineIds.includes(l.engineId) ||
          !Number.isFinite(l.meterPrevious) ||
          l.meterPrevious < 0,
      ) ||
      data.checklists.length !==
        MACHINERY_TABS.length * PMS_INTERVALS.length ||
      data.checklists.some(
        (c: PMSChecklist) =>
          !engineIds.includes(c.engineId) ||
          !PMS_INTERVAL_HOURS[c.interval] ||
          !Array.isArray(c.tasks) ||
          !c.tasks.length,
      )
    )
      return new Response("Invalid machinery records", { status: 400 });

    // Machinery units added after the stored watch was saved (e.g. Aux Generator #3)
    // reach the server as appended records from the client's seed merge. Comparisons
    // against the snapshot only consider the records it already knew, so that schema
    // upgrade is never mistaken for a user edit or a signed-watch change.
    const priorEngineIds = new Set(
      (before?.logs ?? []).map((l: EngineLog) => l.engineId),
    );
    const priorChecklistIds = new Set(
      (before?.checklists ?? []).map((c: PMSChecklist) => c.id),
    );
    const watchLogs = before
      ? (data.logs as EngineLog[]).filter((log) =>
          priorEngineIds.has(log.engineId),
        )
      : data.logs;
    const watchChecklists = before
      ? (data.checklists as PMSChecklist[]).filter((check) =>
          priorChecklistIds.has(check.id),
        )
      : data.checklists;

    const signed = (data.checklists as PMSChecklist[]).filter(
      (c) =>
        c.isDone &&
        !before?.checklists?.find((o: PMSChecklist) => o.id === c.id)?.isDone,
    );
    const dryDockReset =
      signed.some((c) => c.interval === "12000H") &&
      before &&
      before.logs.every((old: EngineLog) => {
        const newer = data.logs.find(
          (l: EngineLog) => l.engineId === old.engineId,
        );
        return (
          newer &&
          JSON.stringify({ ...old, lastDrydockMeter: 0 }) ===
            JSON.stringify({ ...newer, lastDrydockMeter: 0 }) &&
          (!signed.some(
            (c) => c.interval === "12000H" && c.engineId === old.engineId,
          ) ||
            newer.lastDrydockMeter === displayMeterOf(newer))
        );
      });
    const cycleReset =
      before &&
      mayEdit(actor, "engineer-log") &&
      watchChecklists.every((c: PMSChecklist) => {
        const old = before.checklists.find((o: PMSChecklist) => o.id === c.id);
        return (
          JSON.stringify(old) === JSON.stringify(c) ||
          (old?.isDone &&
            !c.isDone &&
            c.completedOdometer === old.completedOdometer &&
            c.tasks.every(
              (t) =>
                t.condition === "pending" && !t.findings && !t.photoDataUrl,
            ))
        );
      });
    if (!before) {
      if (!mayEdit(actor, "engineer-log") && !mayEdit(actor, "engineer-pms"))
        return new Response("Read-only", { status: 403 });
    } else {
      if (
        JSON.stringify([
          before.logs,
          before.signoff,
          before.reviewStatus,
          before.robReceived,
          before.hydraulicOilAdded,
        ]) !==
          JSON.stringify([
            watchLogs,
            data.signoff,
            data.reviewStatus,
            data.robReceived,
            data.hydraulicOilAdded,
          ]) &&
        !mayEdit(actor, "engineer-log") &&
        !dryDockReset
      )
        return new Response("Read-only logs", { status: 403 });
      if (
        JSON.stringify(before.checklists) !==
          JSON.stringify(watchChecklists) &&
        !mayEdit(actor, "engineer-pms") &&
        !cycleReset
      )
        return new Response("Read-only PMS", { status: 403 });
    }
    let verifiedBy = "";
    const watchSigned =
      data.signoff?.signedAt &&
      data.signoff.signedAt !== before?.signoff?.signedAt;
    if (signed.length && (typeof approval?.preparedBy !== "string" || !approval.preparedBy.trim() || approval.preparedBy.length > 120))
      return new Response("Choose who did the work", { status: 400 });
    if (signed.length || watchSigned) {
      // The PIN belongs to the signed-in account, and the verifier is always that account's own name.
      const check = await verifyPin(actor.id, pin);
      if (!check.ok) return new Response("Incorrect PIN", { status: 403 });
      verifiedBy = check.name;
      if (watchSigned) data.signoff = { ...data.signoff, verifiedBy };
      if (
        signed.some((c) =>
          c.tasks.some(
            (t) =>
              t.condition === "pending" ||
              (t.condition === "issue" && !t.findings?.trim()),
          ),
        )
      )
        return new Response("Complete checklist statuses and issue remarks", {
          status: 400,
        });
    }
    if (
      before?.reviewStatus === "approved" &&
      data.reviewStatus === "approved" &&
      JSON.stringify(before.logs) !== JSON.stringify(watchLogs) &&
      !dryDockReset
    )
      return new Response("Signed watch logs are locked", { status: 409 });
    for (const c of data.checklists as PMSChecklist[]) {
      const prior = before?.checklists.find((o: PMSChecklist) => o.id === c.id);
      if (
        prior?.isDone &&
        c.isDone &&
        JSON.stringify(prior) !== JSON.stringify(c)
      )
        return new Response("Signed checklists are locked", { status: 409 });
      if (
        prior?.isDone &&
        !c.isDone &&
        !signed.some((x) => x.interval === "12000H") &&
        !isRoutineDue(
          pmsOdometer(
            data.logs.find((l: EngineLog) => l.engineId === c.engineId),
          ),
          PMS_INTERVAL_HOURS[c.interval],
          prior.completedOdometer,
        )
      )
        return new Response("Routine is not due", { status: 409 });
    }
    if (
      before?.reviewStatus === "approved" &&
      data.reviewStatus === "approved" &&
      watchSigned
    )
      return new Response("Watch is already signed", { status: 409 });
    for (const log of data.logs as EngineLog[]) {
      const prior = before?.logs.find(
        (l: EngineLog) => l.engineId === log.engineId,
      );
      if (!["operated", "standby", "no-operation"].includes(log.status))
        return new Response("Invalid operating state", { status: 400 });
      if (
        prior &&
        prior.id === log.id &&
        prior.meterPrevious !== log.meterPrevious
      )
        return new Response("Watch meter baseline is locked", { status: 409 });
      if (
        prior &&
        prior.id !== log.id &&
        (before.reviewStatus !== "approved" ||
          data.reviewStatus !== "draft" ||
          log.meterPrevious < displayMeterOf(prior))
      )
        return new Response("Invalid new watch", { status: 409 });
    }
    const history = [
      ...(before?.history || []),
      ...signed.map((c) => ({
        id: crypto.randomUUID(),
        kind: "pms",
        at: new Date().toISOString(),
        record: {
          ...c,
          preparedBy: approval?.preparedBy.trim(),
          verifiedBy,
        },
        actor: actor.email,
      })),
      ...(watchSigned
        ? [
            {
              id: crypto.randomUUID(),
              kind: "watch",
              at: data.signoff.signedAt,
              record: { logs: data.logs, signoff: data.signoff },
              actor: actor.email,
            },
          ]
        : []),
    ];
    data.history = history;
    const meters = (data.logs as EngineLog[]).flatMap((log) => {
      // Explicit engine → fleet-row mapping: the four original engines keep their
      // positional rows and Aux Generator #3 uses its own row, so a new engine can
      // never overwrite an unrelated equipment record (e.g. the Z-drive rows).
      const id = meterRowIdForEngine(boat, log.engineId);
      const checks = (data.checklists as PMSChecklist[]).filter(
        (c) => c.engineId === log.engineId,
      );
      if (!id || !checks.length) return [];
      const elapsed = pmsOdometer(log),
        hours = displayMeterOf(log);
      const next =
        hours +
        Math.min(
          ...checks.map(
            (c) =>
              nextDueHours(
                PMS_INTERVAL_HOURS[c.interval],
                c.completedOdometer,
              ) - elapsed,
          ),
        );
      const latest = new Map<string, PMSChecklist>();
      for (const h of history) {
        if (h.kind === "pms" && h.record.engineId === log.engineId)
          latest.set(h.record.interval, h.record);
      }
      const issues = [...latest.values()].flatMap((c) =>
        c.tasks
          .filter((t) => t.condition === "issue")
          .map((t) => t.findings || t.label),
      );
      return [{ id, hours, next, issues }];
    });
    await supabase("/rest/v1/rpc/save_engineer_state", {
      method: "POST",
      body: JSON.stringify({
        p_dataset: dataset(),
        p_boat: boat,
        p_revision: revision,
        p_data: data,
        p_meters: meters,
      }),
    });
    const [saved] = await (await supabase(query(boat))).json();
    return Response.json(saved);
  } catch {
    return new Response("Unable to save engineering records", { status: 503 });
  }
}
