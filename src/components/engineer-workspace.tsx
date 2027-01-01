"use client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
} from "react-router-dom";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { EngineRoomProvider } from "@/engineer/context/EngineRoomContext";
import { ChiefEngineerLayout } from "@/engineer/pages/chief-engineer/ChiefEngineerLayout";
import { ChiefEngineerHomePage } from "@/engineer/pages/chief-engineer/ChiefEngineerHomePage";
import { ChiefEngineerMonitoringPage } from "@/engineer/pages/chief-engineer/ChiefEngineerMonitoringPage";
import { ChiefEngineerPmsPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsPage";
import { ChiefEngineerPmsExecutePage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsExecutePage";
import { ChiefEngineerPmsSignedPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsSignedPage";
import { ChiefEngineerPmsReviewPage } from "@/engineer/pages/chief-engineer/ChiefEngineerPmsReviewPage";
import { useEngineRoom } from "@/engineer/context/engineRoomStore";
import { boats, vesselId } from "@/lib/boats";
import { useAccess } from "./access-provider";
import { DashboardLoader } from "./dashboard-loader";
import { mayEdit } from "@/lib/permissions";
import "@/engineer/scoped.css";
type HistoryRecord = {
  id: string;
  kind: string;
  at: string;
  actor: string;
  record: {
    preparedBy?: string;
    verifiedBy?: string;
    engineScope?: string;
    interval?: string;
    tasks?: {
      id: string;
      label: string;
      condition: string;
      findings?: string;
      photoDataUrl?: string;
    }[];
    logs?: { id: string; label: string; meterCurrent: number }[];
    signoff?: { preparedBy: string; verifiedBy: string };
  };
};
function History() {
  const { activeVesselId } = useEngineRoom();
  const [rows, setRows] = useState<HistoryRecord[]>([]);
  const path = useLocation().pathname;
  useEffect(() => {
    let active = true;
    const refresh = () => {
      fetch(`/api/engineer?boat=${activeVesselId.replace("sedar-", "")}`)
        .then((r) => r.json())
        .then((r) => {
          if (active) setRows(r?.data.history || []);
        })
        .catch(() => {});
    };
    refresh();
    const timer = setInterval(refresh, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activeVesselId]);
  const filtered = rows.filter(
    (r) =>
      r.kind === (path.includes("monitoring") ? "watch" : "pms") &&
      !path.endsWith("transmission") &&
      (!path.includes("main-engine") ||
        r.record.engineScope?.includes("M/E")) &&
      (!r.record.engineScope ||
        !path.includes("generator") ||
        r.record.engineScope.includes("GEN")),
  );
  return (
    <section className="tech-panel">
      <h1>
        {path.includes("monitoring") ? "Daily Logs History" : "PMS History"}
      </h1>
      {filtered.map((r) => (
        <details key={r.id}>
          <summary>
            {new Date(r.at).toLocaleString()} -{" "}
            {r.record.engineScope || "Watch log"} {r.record.interval} -{" "}
            {r.actor}
          </summary>
          {r.record.signoff && (
            <p>
              Prepared by {r.record.signoff.preparedBy}; verified by{" "}
              {r.record.signoff.verifiedBy}
            </p>
          )}
          <ul>
            {r.record.tasks?.map((t) => (
              <li key={t.id}>
                <strong>{t.label}</strong>:{" "}
                {t.condition === "issue" ? "Issue Found" : "Done"}
                <p>{t.findings}</p>
                {t.photoDataUrl && (
                  <a href={t.photoDataUrl} target="_blank" rel="noreferrer">
                    View evidence
                  </a>
                )}
              </li>
            ))}
            {r.record.logs?.map((l) => (
              <li key={l.id}>
                {l.label}: {l.meterCurrent} h
              </li>
            ))}
          </ul>
        </details>
      ))}
      {!filtered.length && <p>No signed records yet.</p>}
      <Link to="/chief-engineer/pms">Open PMS Console</Link>
    </section>
  );
}
function Pages() {
  const {
    reviewStatus,
    setReviewStatus,
    startNewWatch,
    activeVesselId: activeId,
  } = useEngineRoom();
  const [notice, setNotice] = useState("");
  const access = useAccess(),
    path = useLocation().pathname;
  const permitted = !access.assignedVessel || path === "/chief-engineer/monitoring";
  useEffect(() => {
    if (!window.location.search.includes("vessel=")) {
      const url = new URL(window.location.href);
      url.searchParams.set("vessel", activeId);
      window.history.replaceState(null, "", url);
    }
  }, [path, activeId]);
  const editable = mayEdit(
    access,
    path.includes("pms") ? "engineer-pms" : "engineer-log",
  );
  if (!permitted) return <p role="alert">This engineering page is not available for your vessel account.</p>;
  return (
    <>
      {notice && <p role="status">{notice}</p>}
      {path.endsWith("monitoring") &&
        reviewStatus === "approved" &&
        editable && <button onClick={startNewWatch}>Start new watch</button>}
      <fieldset
        key={editable ? "edit" : "view"}
        disabled={!editable}
        style={{ border: 0, padding: 0, minWidth: 0 }}
      >
        <Routes>
          <Route
            path="/chief-engineer"
            element={<ChiefEngineerLayout onNotify={setNotice} />}
          >
            <Route index element={<ChiefEngineerHomePage />} />
            <Route
              path="monitoring"
              element={
                <ChiefEngineerMonitoringPage
                  reviewStatus={reviewStatus}
                  onReviewStatusChange={setReviewStatus}
                />
              }
            />
            <Route path="monitoring/history" element={<History />} />
            <Route path="pms" element={<ChiefEngineerPmsPage />} />
            <Route
              path="pms/execute/:engineId/:interval"
              element={<ChiefEngineerPmsExecutePage />}
            />
            <Route
              path="pms/execute/:engineId/:interval/review"
              element={<ChiefEngineerPmsReviewPage />}
            />
            <Route path="pms/signed" element={<ChiefEngineerPmsSignedPage />} />
            <Route path="pms/history/:scope" element={<History />} />
          </Route>
        </Routes>
      </fieldset>
    </>
  );
}
export default function EngineerWorkspace() {
  const access = useAccess();
  const [mounted, setMounted] = useState(false);
  const query = useSearchParams();
  const router = useRouter();
  const [vessel,setVessel]=useState(access.assignedVessel || query.get("vessel") || vesselId(boats[0]));
  useEffect(()=>{const id=query.get("vessel");if(id && !access.assignedVessel)queueMicrotask(()=>setVessel(id));},[query, access.assignedVessel]);
  useEffect(() => {
    queueMicrotask(() => setMounted(true));
  }, []);
  if (!mounted) return <DashboardLoader />;
  return (
    <div className="engineer-workspace">
       {!access.assignedVessel && <label>
        Vessel{" "}
        <select
          value={vessel}
          onChange={(e) =>
            router.push("/chief-engineer?vessel=" + e.target.value)
          }
        >
          {boats.map((boat) => (
            <option key={boat} value={vesselId(boat)}>
              Sedar {boat}
            </option>
          ))}
        </select>
       </label>}
       <BrowserRouter>
         <EngineRoomProvider key={access.assignedVessel || vessel} initialVesselId={access.assignedVessel || vessel}>
          <Pages />
        </EngineRoomProvider>
      </BrowserRouter>
    </div>
  );
}
