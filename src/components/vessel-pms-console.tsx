"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import { EngineRoomProvider } from "@/engineer/context/EngineRoomContext";
import { ChiefEngineerLayout } from "@/engineer/pages/chief-engineer/ChiefEngineerLayout";
import { CaptainPmsPage } from "@/engineer/pages/chief-engineer/CaptainPmsPage";
import { ChiefEngineerPmsPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsPage";
import { ChiefEngineerPmsExecutePage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsExecutePage";
import { ChiefEngineerPmsSignedPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsSignedPage";
import { ChiefEngineerPmsReviewPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsReviewPage";
import { useAccess } from "./access-provider";
import { mayEdit, type Access } from "@/lib/permissions";
import "@/engineer/scoped.css";

/** Allow Edits on Maintenance decides whether checklists can start or sign off. */
export function canEditMaintenance(access: Access, key: "engine" | "drills" | "oil" = "engine") {
  return mayEdit(access, key) && access.id !== "local-demo";
}

/**
 * Renders the shared Engine Room Console PMS view (equipment tabs, PMS odometer,
 * interval alerts and checklist cards) inside the vessel Maintenance screen, so the
 * console is the primary Maintenance view for M/TUG Sedar 1 without leaving the
 * shared `#091829` sidebar shell.
 *
 * The console keeps its own router context: the Next.js URL stays on the Maintenance
 * route, so the sidebar, breadcrumb and collapsed state are untouched while the
 * console and its checklist pages navigate internally. The console header carries the
 * page's "Daily Engine Log" entry point via `headerActions`.
 */
export function VesselPmsConsole({
  boat = 1,
  headerActions,
}: {
  boat?: number;
  /** Extra console-header controls (Daily Engine Log, New Work Order); null hides them. */
  headerActions?: ReactNode;
}) {
  const access = useAccess();
  const vesselId = `sedar-${boat}`;
  // Allow Access is enforced by the route itself; Allow Edits decides whether the
  // console can start/sign off checklists. View-only sessions keep full inspection.
  const editable = canEditMaintenance(access);
  const [notice, setNotice] = useState("");
  const params = useSearchParams();
  // Next.js keeps a page it left in memory; coming back starts the console fresh instead of on the last "Saved" screen.
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((count) => count + 1), []);

  return (
    <div className="engineer-workspace vessel-pms-console">
      {notice && <p role="status">{notice}</p>}
      <MemoryRouter key={`${visit}:${params}`} initialEntries={[`/chief-engineer/pms?vessel=${vesselId}${params.has("start") ? "&start=1" : ""}`]}>
        <EngineRoomProvider key={vesselId} initialVesselId={vesselId}>
          <Routes>
            <Route path="/chief-engineer" element={<ChiefEngineerLayout onNotify={setNotice} />}>
              <Route
                path="pms"
                element={access.assignedVessel ? <CaptainPmsPage canEdit={editable} /> : <ChiefEngineerPmsPage canEdit={editable} headerActions={headerActions} />}
              />
              <Route
                path="pms/execute/:engineId/:interval"
                element={
                  <fieldset
                    disabled={!editable}
                    style={{ border: 0, padding: 0, minWidth: 0 }}
                  >
                    <ChiefEngineerPmsExecutePage />
                  </fieldset>
                }
              />
              <Route
                path="pms/execute/:engineId/:interval/review"
                element={
                  <fieldset
                    disabled={!editable}
                    style={{ border: 0, padding: 0, minWidth: 0 }}
                  >
                    <ChiefEngineerPmsReviewPage />
                  </fieldset>
                }
              />
              <Route path="pms/signed" element={<ChiefEngineerPmsSignedPage />} />
            </Route>
            {/* Any console-internal link that has no embedded route lands back on the PMS view. */}
            <Route path="*" element={<Navigate to="/chief-engineer/pms" replace />} />
          </Routes>
        </EngineRoomProvider>
      </MemoryRouter>
    </div>
  );
}
