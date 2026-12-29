import { useRouter } from "next/navigation";
import { engineerRequest } from "../persistence";
import { useWords } from "@/components/use-language";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import {
  assignedVessels,
  createInitialEngineLogs,
  createInitialPmsChecklists,
  defaultVesselId,
  PMS_INTERVAL_HOURS,
  robReceivedByVessel as robReceivedSeed,
} from "../data/chiefEngineerMockData";
import type { EngineLog, WatchLogReviewStatus } from "../types/engineLog";
import type { MasterRob } from "../data/chiefEngineerMockData";
import type { PMSChecklist, TaskCondition } from "../types/pmsChecklist";
import type { Vessel } from "../types/vessel";
import { displayMeterOf, isRoutineDue, pmsOdometer } from "../utils/engineLog";
import {
  EngineRoomContext,
  type EngineRoomContextValue,
  type WatchLogSignoff,
} from "./engineRoomStore";

function buildByVessel<T>(
  create: (vessel: Vessel) => T[],
): Record<string, T[]> {
  return Object.fromEntries(
    assignedVessels.map((vessel) => [vessel.id, create(vessel)]),
  );
}

// Start a fresh execution cycle for a routine: tasks back to pending, sign-off cleared.
// completedOdometer is intentionally KEPT — it anchors the next due multiple (modulo).
function withFreshCycle(checklist: PMSChecklist): PMSChecklist {
  return {
    ...checklist,
    isDone: false,
    tasks: checklist.tasks.map((task) => ({
      ...task,
      condition: "pending" as TaskCondition,
      loggedAt: undefined,
      findings: undefined,
      photoDataUrl: undefined,
    })),
  };
}

// A stored watch may predate a machinery unit (e.g. Aux Generator #3 was added to every
// vessel later): append the missing seeded records so each engine tab has a log and its
// PMS routines. Stored records keep their order, and the normal save path then persists
// the upgrade on the next PUT.
function withMissing<T>(stored: T[], seeded: T[], key: (item: T) => string): T[] {
  const seen = new Set(stored.map(key));
  return [...stored, ...seeded.filter((item) => !seen.has(key(item)))];
}

export function EngineRoomProvider({
  children,initialVesselId,
}: {
  children: React.ReactNode;initialVesselId?:string;
}) {
  const router = useRouter();
  const say = useWords();
  const [activeVesselId] = useState(
    initialVesselId || (typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("vessel") ||
          defaultVesselId
      : defaultVesselId),
  );
  const [logsByVessel, setLogsByVessel] = useState<Record<string, EngineLog[]>>(
    () => buildByVessel(createInitialEngineLogs),
  );
  const [checklistsByVessel, setChecklistsByVessel] = useState<
    Record<string, PMSChecklist[]>
  >(() => buildByVessel(createInitialPmsChecklists));
  const [reviewStatus, setReviewStatus] =
    useState<WatchLogReviewStatus>("draft");
  // Vessel-level hydraulic oil (steering gear & winch), tracked per vessel like the engine logs.
  const [hydraulicOilByVessel, setHydraulicOilByVessel] = useState<
    Record<string, number>
  >(() => Object.fromEntries(assignedVessels.map((vessel) => [vessel.id, 0])));
  // Received during the watch (bunkering / drum deliveries) — feeds the R.O.B. received column.
  const [robReceivedByVessel, setRobReceivedByVessel] =
    useState<Record<string, MasterRob>>(robReceivedSeed);
  // Per-vessel sign-off record written by the kiosk two-step flow (details → Security Check PIN).
  const [signoffByVessel, setSignoffByVessel] = useState<
    Record<string, WatchLogSignoff>
  >({});
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  const [loaded, setLoaded] = useState(false),
    [saveError, setSaveError] = useState("");
  const [saving,setSaving]=useState(false);
  const [savedCount,setSavedCount]=useState(0);
  const pendingSaves=useRef(0);
  const revision = useRef(0),
    queue = useRef(Promise.resolve()),
    last = useRef("");
  useEffect(() => {
    let active = true;
    queueMicrotask(() => setLoaded(false));
    engineerRequest(Number(activeVesselId.replace("sedar-", "")))
      .then((row) => {
        if (!active) return;
        revision.current = row?.revision || 0;
        const d = row?.data;
        if (d) {
          setLogsByVessel((x) => ({
            ...x,
            [activeVesselId]: withMissing<EngineLog>(d.logs, x[activeVesselId] ?? [], (log) => log.engineId),
          }));
          setChecklistsByVessel((x) => ({
            ...x,
            [activeVesselId]: withMissing<PMSChecklist>(d.checklists, x[activeVesselId] ?? [], (check) => check.id),
          }));
          setReviewStatus(d.reviewStatus || "draft");
          setHydraulicOilByVessel((x) => ({
            ...x,
            [activeVesselId]: d.hydraulicOilAdded || 0,
          }));
          setRobReceivedByVessel((x) => ({
            ...x,
            [activeVesselId]: d.robReceived,
          }));
          setSignoffByVessel((x) => ({ ...x, [activeVesselId]: d.signoff }));
        }
        last.current = d
          ? JSON.stringify({
              logs: d.logs,
              checklists: d.checklists,
              reviewStatus: d.reviewStatus || "draft",
              hydraulicOilAdded: d.hydraulicOilAdded || 0,
              robReceived: d.robReceived,
              signoff: d.signoff || null,
            })
          : "";
        setLoaded(true);
      })
      .catch(() =>
        setSaveError("Unable to load engineering records. Reload to retry."),
      );
    return () => {
      active = false;
    };
  }, [activeVesselId]);
  useEffect(() => {
    if (!loaded) return;
    const data = {
      logs: logsByVessel[activeVesselId],
      checklists: checklistsByVessel[activeVesselId],
      reviewStatus,
      hydraulicOilAdded: hydraulicOilByVessel[activeVesselId] || 0,
      robReceived: robReceivedByVessel[activeVesselId],
      signoff: signoffByVessel[activeVesselId] || null,
    };
    const serialized = JSON.stringify(data);
    if (serialized === last.current) return;
    {
      last.current = serialized;
      pendingSaves.current++;queueMicrotask(()=>setSaving(true));
      queue.current = queue.current
        .then(async () => {
          const row = await engineerRequest(
            Number(activeVesselId.replace("sedar-", "")),
            { data, revision: revision.current },
          );
          revision.current = row.revision;
          setSavedCount((count) => count + 1);
          setSaveError("");
          pendingSaves.current--;if(!pendingSaves.current)setSaving(false);
        })
        .catch(() => {
          setSaveError(
            "Engineering changes could not be saved. Reload the latest records before continuing.",
          );
        });
    }
  }, [
    loaded,
    activeVesselId,
    logsByVessel,
    checklistsByVessel,
    reviewStatus,
    hydraulicOilByVessel,
    robReceivedByVessel,
    signoffByVessel,
  ]);
  useEffect(() => {
    let active = true;
    const snapshot = JSON.stringify({
      logs: logsByVessel[activeVesselId],
      checklists: checklistsByVessel[activeVesselId],
      reviewStatus,
      hydraulicOilAdded: hydraulicOilByVessel[activeVesselId] || 0,
      robReceived: robReceivedByVessel[activeVesselId],
      signoff: signoffByVessel[activeVesselId] || null,
    });
    const refresh = async () => {
      if (!loaded || saveError || document.hidden) return;
      await queue.current;
      const version = revision.current;
      try {
        const row = await engineerRequest(
          Number(activeVesselId.replace("sedar-", "")),
        );
        if (
          !active ||
          !row ||
          row.revision <= revision.current ||
          version !== revision.current ||
          snapshot !== last.current
        )
          return;
        const d = row.data;
        revision.current = row.revision;
        last.current = JSON.stringify({
          logs: d.logs,
          checklists: d.checklists,
          reviewStatus: d.reviewStatus,
          hydraulicOilAdded: d.hydraulicOilAdded || 0,
          robReceived: d.robReceived,
          signoff: d.signoff || null,
        });
        setLogsByVessel((x) => ({
          ...x,
          [activeVesselId]: withMissing<EngineLog>(d.logs, x[activeVesselId] ?? [], (log) => log.engineId),
        }));
        setChecklistsByVessel((x) => ({
          ...x,
          [activeVesselId]: withMissing<PMSChecklist>(d.checklists, x[activeVesselId] ?? [], (check) => check.id),
        }));
        setReviewStatus(d.reviewStatus);
        setHydraulicOilByVessel((x) => ({
          ...x,
          [activeVesselId]: d.hydraulicOilAdded || 0,
        }));
        setRobReceivedByVessel((x) => ({
          ...x,
          [activeVesselId]: d.robReceived,
        }));
        setSignoffByVessel((x) => ({ ...x, [activeVesselId]: d.signoff }));
      } catch {
        /* Keep the last loaded records; saves still require a fresh revision. */
      }
    };
    const timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [
    activeVesselId,
    loaded,
    saveError,
    logsByVessel,
    checklistsByVessel,
    reviewStatus,
    hydraulicOilByVessel,
    robReceivedByVessel,
    signoffByVessel,
  ]);
  const activeVessel =
    assignedVessels.find((vessel) => vessel.id === activeVesselId) ??
    assignedVessels[0];

  const selectVessel = useCallback(
    (vesselId: string) => {
      router.push("/chief-engineer?vessel=" + vesselId);
    },
    [router],
  );

  const setSignoff = useCallback(
    (signoff: WatchLogSignoff) =>
      setSignoffByVessel((current) => ({
        ...current,
        [activeVesselId]: signoff,
      })),
    [activeVesselId],
  );

  const setHydraulicOilAdded = useCallback(
    (value: number) =>
      setHydraulicOilByVessel((current) => ({
        ...current,
        [activeVesselId]: value,
      })),
    [activeVesselId],
  );

  const setRobReceived = useCallback(
    (field: keyof MasterRob, value: number) =>
      setRobReceivedByVessel((current) => ({
        ...current,
        [activeVesselId]: {
          ...(current[activeVesselId] ?? robReceivedSeed[activeVesselId]),
          [field]: value,
        },
      })),
    [activeVesselId],
  );

  // Odometer writes happen ONLY here (reconciliation, status/time edits), so this is
  // the single choke point for the recurring cycle rollover: if this write crossed the
  // next multiple of a signed routine's interval, the routine is due again — start a
  // fresh execution cycle (tasks pending, sign-off cleared) while KEEPING
  // completedOdometer so the next due multiple advances. Identity-preserving (same
  // state object when nothing expired), so it can never cascade.
  const updateLog = useCallback(
    (updated: EngineLog) => {
      setLogsByVessel((current) => ({
        ...current,
        [activeVesselId]: (current[activeVesselId] ?? []).map((log) =>
          log.engineId === updated.engineId ? updated : log,
        ),
      }));
      setChecklistsByVessel((current) => {
        const list = current[activeVesselId] ?? [];
        const odometer = pmsOdometer(updated);
        let changed = false;
        const next = list.map((checklist) => {
          if (checklist.engineId !== updated.engineId) return checklist;
          if (!checklist.isDone || checklist.completedOdometer === undefined)
            return checklist;
          if (
            !isRoutineDue(
              odometer,
              PMS_INTERVAL_HOURS[checklist.interval],
              checklist.completedOdometer,
            )
          )
            return checklist;
          changed = true;
          return withFreshCycle(checklist);
        });
        if (!changed) return current;
        return { ...current, [activeVesselId]: next };
      });
    },
    [activeVesselId],
  );

  const setTaskCondition = useCallback(
    (checklistId: string, taskId: string, condition: TaskCondition) => {
      setChecklistsByVessel((current) => ({
        ...current,
        [activeVesselId]: (current[activeVesselId] ?? []).map((checklist) => {
          if (checklist.id !== checklistId) return checklist;
          return {
            ...checklist,
            tasks: checklist.tasks.map((task) => {
              if (task.id !== taskId) return task;
              // Auto-timestamp fires only on the first pick (pending → resolved) so
              // later Done↔Issue switches and manual overrides keep their logged time.
              const loggedAt =
                task.condition === "pending"
                  ? (task.loggedAt ?? new Date().toISOString())
                  : task.loggedAt;
              return condition === "issue"
                ? { ...task, condition, loggedAt }
                : // Leaving the issue state drops defect evidence, but the optional
                  // remark survives into Done (still useful inspection context).
                  { ...task, condition, loggedAt, photoDataUrl: undefined };
            }),
          };
        }),
      }));
    },
    [activeVesselId],
  );

  const setTaskRemarks = useCallback(
    (
      checklistId: string,
      taskId: string,
      findings: string,
      photoDataUrl?: string,
    ) => {
      setChecklistsByVessel((current) => ({
        ...current,
        [activeVesselId]: (current[activeVesselId] ?? []).map((checklist) => {
          if (checklist.id !== checklistId) return checklist;
          return {
            ...checklist,
            tasks: checklist.tasks.map((task) =>
              task.id === taskId
                ? {
                    ...task,
                    findings: findings || undefined,
                    photoDataUrl: photoDataUrl || undefined,
                  }
                : task,
            ),
          };
        }),
      }));
    },
    [activeVesselId],
  );

  const setTaskLoggedAt = useCallback(
    (checklistId: string, taskId: string, loggedAt: string) => {
      setChecklistsByVessel((current) => ({
        ...current,
        [activeVesselId]: (current[activeVesselId] ?? []).map((checklist) => {
          if (checklist.id !== checklistId) return checklist;
          return {
            ...checklist,
            tasks: checklist.tasks.map((task) =>
              task.id === taskId ? { ...task, loggedAt } : task,
            ),
          };
        }),
      }));
    },
    [activeVesselId],
  );

  // Explicit sign-off. Snapshots the odometer (modulo anchor) and, for the master
  // 12,000-H Drydocking tier, resets the engine's odometer epoch: the lifetime-meter
  // base moves to the current display meter (odometer → 0) and every OTHER routine
  // for that engine starts a fresh cycle (old snapshots would be meaningless).
  const signoffChecklist = useCallback(
    (checklistId: string) => {
      const checklist = (checklistsByVessel[activeVesselId] ?? []).find(
        (item) => item.id === checklistId,
      );
      if (!checklist) return;
      if (checklist.tasks.some((task) => task.condition === "pending")) return;
      const log = (logsByVessel[activeVesselId] ?? []).find(
        (item) => item.engineId === checklist.engineId,
      );
      if (!log) return;
      const odometer = pmsOdometer(log);
      const isDrydock = checklist.interval === "12000H";
      const stamp = new Date().toISOString();

      setChecklistsByVessel((current) => ({
        ...current,
        [activeVesselId]: (current[activeVesselId] ?? []).map((item) => {
          if (item.id === checklistId) {
            return {
              ...item,
              isDone: true,
              completedAt: stamp,
              // Fresh epoch on drydock: anchor at 0 so the next drydock is due at 12,000 again.
              completedOdometer: isDrydock ? 0 : odometer,
            };
          }
          if (isDrydock && item.engineId === checklist.engineId) {
            // Fresh epoch for EVERY OTHER routine on this engine: old snapshots are
            // meaningless once the odometer returns to 0 (they would wrongly delay
            // the next cycle's due point).
            return {
              ...withFreshCycle(item),
              completedOdometer: undefined,
              completedAt: undefined,
            };
          }
          return item;
        }),
      }));

      if (isDrydock) {
        setLogsByVessel((current) => ({
          ...current,
          [activeVesselId]: (current[activeVesselId] ?? []).map((item) =>
            item.engineId === checklist.engineId
              ? { ...item, lastDrydockMeter: displayMeterOf(item) }
              : item,
          ),
        }));
      }
    },
    [activeVesselId, checklistsByVessel, logsByVessel],
  );

  const value = useMemo<EngineRoomContextValue>(() => {
    const logs = logsByVessel[activeVesselId] ?? [];
    const checklists = checklistsByVessel[activeVesselId] ?? [];
    return {
      startNewWatch: () => {
        setLogsByVessel((current) => ({
          ...current,
          [activeVesselId]: current[activeVesselId].map((log) => ({
            ...log,
            id: crypto.randomUUID(),
            date: new Date().toISOString().slice(0, 10),
            timeStart: null,
            timeStop: null,
            status: "no-operation",
            meterPrevious: displayMeterOf(log),
            meterCurrent: displayMeterOf(log),
            fuelRobStart: log.fuelRobStop,
            lubeOilAdded: 0,
            fwCoolantAdded: 0,
          })),
        }));
        setReviewStatus("draft");
        setSignoffByVessel((current) => ({
          ...current,
          [activeVesselId]: null as unknown as WatchLogSignoff,
        }));
      },
      reviewStatus,
      setReviewStatus,
      hydraulicOilAdded: hydraulicOilByVessel[activeVesselId] ?? 0,
      setHydraulicOilAdded,
      robReceived:
        robReceivedByVessel[activeVesselId] ?? robReceivedSeed[activeVesselId],
      setRobReceived,
      vessels: assignedVessels,
      activeVesselId,
      activeVessel,
      selectVessel,
      now,
      logs,
      checklists,
      updateLog,
      setTaskCondition,
      setTaskRemarks,
      setTaskLoggedAt,
      signoffChecklist,
      saving,
      savedCount,
      signoff: signoffByVessel[activeVesselId] ?? null,
      setSignoff,
    };
  }, [
    reviewStatus,
    hydraulicOilByVessel,
    setHydraulicOilAdded,
    robReceivedByVessel,
    setRobReceived,
    logsByVessel,
    checklistsByVessel,
    activeVesselId,
    activeVessel,
    selectVessel,
    now,
    updateLog,
    setTaskCondition,
    setTaskRemarks,
    setTaskLoggedAt,
    signoffChecklist,
    saving,
    savedCount,
    signoffByVessel,
    setSignoff,
  ]);

  if (saveError) return <p role="alert">{saveError}</p>;
  if (!loaded)
    return <p role="status">{saveError || "Loading engineering records..."}</p>;
  return (
    <>
      {saving && <p role="status" className="engine-saving">{say(["Saving…", "Sine-save…"])}</p>}
      <EngineRoomContext.Provider value={value}>
        {children}
      </EngineRoomContext.Provider>
    </>
  );
}
