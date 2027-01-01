"use client";
import { StatusBadge } from "./status-badge";

import { useEffect, useId, useState } from "react";
import { useAccess } from "./access-provider";
import { vesselLanding } from "@/lib/permissions";
import Image from "next/image";
import Link from "next/link";
import { ShellIcon } from "@/components/shell-icon";
import { boats, status, getVesselOperation, type RecordItem } from "@/lib/mock";
import { boatDetails } from "@/lib/boats";
import styles from "./fleet-directory.module.css";
import { compareFleetVessels, type FleetSort } from "@/lib/fleet-sort";

type FleetDirectoryProps = {
  records: RecordItem[];
  lang: string;
  t: (text: string) => string;
};

export function FleetDirectory({
  records,
  lang,
  t,
}: FleetDirectoryProps) {
  const access = useAccess();
  const [search, setSearch] = useState("");
  const [operationalFilter, setOperationalFilter] = useState("all");
  const [attentionFilter, setAttentionFilter] = useState("all");
  const [sort, setSort] = useState<FleetSort>("name");
  const [view, setView] = useState<"grid" | "list">("grid");
  useEffect(() => {
    queueMicrotask(() => {
      try {
        if (localStorage.getItem("sedar-fleet-view") === "list") setView("list");
      } catch {
        // View switching still works when browser storage is unavailable.
      }
    });
  }, []);
  const changeView = (next: "grid" | "list") => {
    setView(next);
    try {
      localStorage.setItem("sedar-fleet-view", next);
    } catch {
      // Keep the selection for this visit.
    }
  };
  const resultsId = useId();
  const msg = (en: string, fil: string) => (lang === "fil" ? fil : en);
  // Match the operational states already used by the sample vessel pages.
  const vessels = boats.map((id) => {
    const issues = records.filter((r) => r.boat === id && status(r) !== "green");
    return {
      id,
      name: `Sedar ${id}`,
      operation: getVesselOperation(id),
      issues,
      attention: issues.some((r) => status(r) === "red")
        ? "red"
        : issues.length ? "amber" : "green",
    };
  });
  const visible = vessels.filter((vessel) =>
    vessel.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (operationalFilter === "all" || vessel.operation === operationalFilter) &&
    (attentionFilter === "all" ||
      (attentionFilter === "attention" && vessel.issues.length > 0) ||
      (attentionFilter === "expired" && vessel.attention === "red") ||
      (attentionFilter === "healthy" && vessel.attention === "green")),
  ).sort((a, b) => compareFleetVessels(a, b, sort));
  const resetFilters = () => {
    setSearch("");
    setOperationalFilter("all");
    setAttentionFilter("all");
  };
  const filtered = Boolean(search || operationalFilter !== "all" || attentionFilter !== "all");
  const vesselsNeedingAttention = vessels.filter((v) => v.issues.length).length;
  const metrics = [
    { id: "total", label: msg("Total vessels", "Kabuuang bangka"), value: vessels.length, caption: msg("Across the fleet", "Sa buong fleet"), icon: "fleet" },
    { id: "available", label: t("Available"), value: vessels.filter((v) => v.operation === "Available").length, caption: msg("Currently available", "Kasalukuyang handa"), icon: "check" },
    { id: "assigned", label: t("On a job"), value: vessels.filter((v) => v.operation === "On a job").length, caption: msg("Currently assigned", "Kasalukuyang nakatalaga"), icon: "activity" },
    { id: "attention", label: msg("Need attention", "Kailangan ng pansin"), value: vesselsNeedingAttention, caption: msg("Vessels needing review", "Bangkang kailangang suriin"), icon: "attention" },
  ];
  const activeMetric = search.trim() ? null
    : operationalFilter === "all" && attentionFilter === "all" ? "total"
    : operationalFilter === "Available" && attentionFilter === "all" ? "available"
    : operationalFilter === "On a job" && attentionFilter === "all" ? "assigned"
    : operationalFilter === "all" && attentionFilter === "attention" ? "attention"
    : null;
  const selectMetric = (id: string) => {
    if (id === "total" || id === activeMetric) {
      resetFilters();
      return;
    }
    setSearch("");
    setOperationalFilter(id === "available" ? "Available" : id === "assigned" ? "On a job" : "all");
    setAttentionFilter(id === "attention" ? "attention" : "all");
  };
  type Vessel = (typeof vessels)[number];
  const vesselImage = (vessel: Vessel) => vessel.id % 3 === 0
    ? "/images/tug-dawn.png" : vessel.id % 2 === 0 ? "/images/tug-sunset.png" : "/images/tug.png";
  const vesselLocation = (vessel: Vessel) => boatDetails(vessel.id).location;
  const operationTag = (vessel: Vessel) => (
    <StatusBadge status={vessel.operation}>{t(vessel.operation)}</StatusBadge>
  );
  const attentionTag = (vessel: Vessel) => (
    <StatusBadge status={vessel.issues.length ? "Needs attention" : "All clear"}>
      <span>{vessel.issues.length
        ? <><strong>{vessel.issues.length}</strong>{" "}{msg(`${vessel.issues.length === 1 ? "needs" : "need"} attention`, "kailangan ng pansin")}</>
        : <>{msg("All clear", "Maayos lahat")}<span className="sr-only">{msg(" · Nothing needs attention", " · Walang kailangang asikasuhin")}</span></>}
      </span>
    </StatusBadge>
  );

  return (
    <section className={styles.directory} aria-labelledby="fleet-directory-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>{msg("FLEET OPERATIONS · VESSEL DIRECTORY", "OPERASYON NG MGA BANGKA · DIREKTORYO")}</p>
          <h1 id="fleet-directory-title">{t("Fleet")}</h1>
        </div>
        {access.developer && <Link className="button" href="/dev/boats">{msg("Add or edit boats", "Magdagdag o magbago ng bangka")}</Link>}
      </div>

      <div className={styles.metrics} role="group" aria-label={msg("Filter by fleet summary", "Salain ayon sa buod ng mga bangka")}>
        {metrics.map((metric) => (
          <button
            type="button"
            className={styles.metric}
            data-metric={metric.id}
            key={metric.id}
            aria-label={`${metric.label}: ${metric.value}`}
            aria-pressed={activeMetric === metric.id}
            aria-controls={resultsId}
            onClick={() => selectMetric(metric.id)}
          >
            <span className={styles.metricLabel}>{metric.label}</span>
            <span className={styles.metricValue}>
              <strong>{metric.value}</strong>
              <span>{metric.caption}</span>
            </span>
            <ShellIcon name={metric.icon} />
          </button>
        ))}
      </div>

      <div className={styles.toolbar} role="search" aria-label={msg("Filter fleet", "Salain ang mga bangka")}>
        <label className={styles.search}>
          <ShellIcon name="search" />
          <span className="sr-only">{msg("Search vessels", "Maghanap ng bangka")}</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={msg("Search vessels…", "Maghanap ng bangka…")}
          />
        </label>
        <label className={styles.filter}>
          <span className="sr-only">{msg("Operational status", "Katayuan ng operasyon")}</span>
          <span className={styles.filterLabel} aria-hidden="true">{msg("Status:", "Katayuan:")}</span>
          <select value={operationalFilter} onChange={(event) => setOperationalFilter(event.target.value)}>
            <option value="all">{t("All")}</option>
            {["Available", "On a job", "In dry dock"].map((state) => (
              <option key={state} value={state}>{t(state)}</option>
            ))}
          </select>
        </label>
        <label className={styles.filter}>
          <span className="sr-only">{msg("Attention level", "Antas ng pansin")}</span>
          <span className={styles.filterLabel} aria-hidden="true">{msg("Attention:", "Pansin:")}</span>
          <select value={attentionFilter} onChange={(event) => setAttentionFilter(event.target.value)}>
            <option value="all">{t("All")}</option>
            <option value="attention">{t("Needs attention")}</option>
            <option value="expired">{msg("Expired items", "Mga pasong tala")}</option>
            <option value="healthy">{msg("All clear", "Maayos lahat")}</option>
          </select>
        </label>
        <label className={`${styles.filter} ${styles.sort}`}>
          <span className="sr-only">{msg("Sort vessels", "Ayusin ang mga bangka")}</span>
          <span className={styles.filterLabel} aria-hidden="true">{msg("Sort:", "Ayos:")}</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as FleetSort)}
            title={msg("Urgency: expired items first, most overdue first, then number needing attention.", "Pagkaapurahan: mga paso muna, pinakamatagal na paso, saka dami ng kailangang asikasuhin.")}
          >
            <option value="name">{msg("Vessel name", "Pangalan")}</option>
            <option value="urgent">{msg("Most urgent first", "Pinakaapurahan")}</option>
          </select>
        </label>
        <div className={styles.toolbarUtilities}>
        <span className={styles.results} role="status" aria-live="polite" aria-atomic="true">
          {msg(`${visible.length} ${visible.length === 1 ? "vessel" : "vessels"}`, `${visible.length} bangka`)}
          <span className="sr-only">{sort === "name"
            ? msg(", sorted by vessel name", ", nakaayos ayon sa pangalan")
            : msg(", most urgent first", ", pinakaapurahan muna")}</span>
        </span>
        <div className={styles.viewToggle} role="group" aria-label={msg("Vessel view", "Ayos ng pagtingin")}>
          {(["grid", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-label={mode === "grid" ? msg("Grid view", "Grid na pagtingin") : msg("List view", "Listahang pagtingin")}
              title={mode === "grid" ? msg("Grid view", "Grid na pagtingin") : msg("List view", "Listahang pagtingin")}
              aria-pressed={view === mode}
              aria-controls={resultsId}
              onClick={() => changeView(mode)}
            >
              <ShellIcon name={mode === "grid" ? "overview" : "list"} />
            </button>
          ))}
        </div>
        </div>
      </div>

      {filtered && (
        <div className={styles.filterSummary}>
          <p>{msg("Filters applied", "May mga aktibong filter")}</p>
          <button type="button" onClick={resetFilters}>{msg("Clear filters", "Alisin ang mga filter")}</button>
        </div>
      )}

      <div id={resultsId}>
      {visible.length ? view === "list" ? (
        <div className={styles.list} data-view="list">
          <table className={styles.listTable} role="table">
            <caption className="sr-only">{msg("Fleet list", "Listahan ng mga bangka")}</caption>
            <thead>
              <tr>
                <th scope="col">{msg("Vessel", "Bangka")}</th>
                <th scope="col">{msg("Operational status", "Katayuan ng operasyon")}</th>
                <th scope="col">{msg("Attention", "Pansin")}</th>
                <th scope="col">{msg("Details", "Detalye")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((vessel) => (
                <tr key={vessel.id}>
                  <td className={styles.vesselCell}>
                    <Link href={vesselLanding(access, vessel.id)} className={styles.listIdentity}>
                      <Image src={vesselImage(vessel)} alt="" width={56} height={45} sizes="56px" />
                      <div><h2>M/TUG {vessel.name}</h2><p>{vesselLocation(vessel)}</p></div>
                    </Link>
                  </td>
                  <td className={styles.statusCell}>{operationTag(vessel)}</td>
                  <td className={styles.attentionCell}>{attentionTag(vessel)}</td>
                  <td className={styles.actionCell}>
                    <Link
                      className={styles.listAction}
                      href={vesselLanding(access, vessel.id)}
                      aria-label={msg(`View details for M/TUG ${vessel.name}`, `Tingnan ang detalye ng M/TUG ${vessel.name}`)}
                      title={msg("View full details", "Tingnan ang buong detalye")}
                    ><span aria-hidden="true">→</span></Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`boat-grid ${styles.grid}`} data-view="grid">
          {visible.map((vessel) => (
            <Link className={`boat-row ${styles.card}`} href={vesselLanding(access, vessel.id)} key={vessel.id}>
              <div className={styles.image}>
                <Image
                  src={vesselImage(vessel)}
                  alt={msg(`${vessel.name} harbor tug`, `Tugboat na ${vessel.name}`)}
                  width={1536}
                  height={1024}
                  sizes="(max-width: 600px) calc(100vw - 32px), (max-width: 1100px) 50vw, 33vw"
                />
              </div>
               {operationTag(vessel)}
              <div className={styles.body}>
                <div className={styles.cardHeading}>
                  <h2>M/TUG {vessel.name}</h2>
                </div>
                <p className={styles.location}>{vesselLocation(vessel)}</p>
              </div>
              <div className={styles.cardFooter}>
                <span className={styles.viewDetails}>
                  {msg("View full details", "Tingnan ang buong detalye")}
                  <span aria-hidden="true">→</span>
                </span>
                {attentionTag(vessel)}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <ShellIcon name="search" />
          <h2>{msg("No vessels found", "Walang nahanap na bangka")}</h2>
          <p>{msg("Try another name or clear your filters to see the full fleet.", "Subukan ang ibang pangalan o alisin ang mga filter para makita ang lahat ng bangka.")}</p>
          <button type="button" onClick={resetFilters}>{msg("Clear filters", "Alisin ang mga filter")}</button>
        </div>
      )}
      </div>
      <p className={styles.footer}>
        {msg(`Showing ${visible.length} of ${vessels.length} vessels`, `Ipinapakita ang ${visible.length} sa ${vessels.length} bangka`)}
      </p>
    </section>
  );
}
