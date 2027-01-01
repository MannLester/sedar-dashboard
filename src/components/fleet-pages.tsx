"use client";
import { StatusBadge } from "./status-badge";
import Link from "next/link";
import { documentGroup } from "@/lib/documents";
import { stockGroup } from "@/lib/inventory";
import { maintenanceGroup } from "@/lib/maintenance";
import { useState } from "react";
import { boats, status, label, type RecordItem } from "@/lib/mock";
const reportDay = (locale: string) => new Date().toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });

export function FleetPages({
  page,
  records,
  lang,
  t,
  onOpen,
}: {
  page: string;
  records: RecordItem[];
  lang: string;
  t: (s: string) => string;
  onOpen: (r: RecordItem) => void;
}) {
  const [query, setQuery] = useState(""),
    [vessel, setVessel] = useState(""),
    [attention, setAttention] = useState(false);
  const msg = (en: string, fil: string) => (lang === "fil" ? fil : en);
  const helpFil: Record<string, string> = {
    "Getting around": "Pag-navigate",
    "Access and saving": "Access at pag-save",
    "Choose Fleet to view a vessel. Vessel pages are read-only; open a record to work in Documents, Crew, Inventory, or Chief Engineer.":
      "Piliin ang Mga bangka, pagkatapos ang isang bangka upang makita ang mga tala nito. Gamitin ang sidebar para sa lahat ng tala.",
    "Open a certificate to view its copy and history. Upload a replacement with its certificate number and dates, or mark renewal as started.":
      "Buksan ang sertipiko upang makita ang kopya at kasaysayan. Mag-upload ng bagong kopya na may numero at mga petsa, o markahang sinimulan ang pag-renew.",
    "Open a crew member to review their records or transfer them to another vessel.":
      "Buksan ang tauhan upang suriin ang tala o ilipat sa ibang bangka.",
    "Record deliveries and usage against an item. Order more records a request; it does not increase stock.":
      "Itala ang paghahatid at paggamit ng suplay. Ang pag-order ay kahilingan lamang at hindi nagdaragdag ng suplay.",
    "Enter running hours, plan a service, or log completed work. Oil usage is deducted from vessel inventory.":
      "Ilagay ang oras, magplano ng serbisyo, o itala ang natapos na gawain. Ibinabawas ang nagamit na langis sa imbentaryo.",
    "Your account permissions determine available pages and actions. Saved fleet changes are shared with other signed-in users. Contact your administrator for edit access.":
      "Ang pahintulot ng account ang nagtatakda ng mga pahina at aksyon. Nakikita ng ibang naka-sign in na user ang mga na-save na pagbabago. Kontakin ang administrator para makapag-edit.",
  };
  const titles: Record<string, string> = {
    documents: "All documents",
    crew: "Crew",
    inventory: "Inventory",
    maintenance: "Maintenance",
    reports: "Reports",
    help: "Help",
  };
  const [group, setGroup] = useState("");
  const groupOf = (r: RecordItem) =>
    page === "inventory"
      ? stockGroup(r)
      : page === "maintenance"
        ? maintenanceGroup(r)
        : documentGroup(r);
  const groups = Array.from(
    new Set(
      records
        .filter(
          (r) =>
            r.section ===
            {
              documents: "documents",
              crew: "crew",
              inventory: "consumables",
              maintenance: "parts",
            }[page],
        )
        .map(groupOf),
    ),
  );
  const [role, setRole] = useState("");
  const sections: Record<string, string> = {
    documents: "documents",
    crew: "crew",
    inventory: "consumables",
    maintenance: "parts",
  };
  const selected = records
    .filter(
      (r) =>
        (!vessel || r.boat === Number(vessel)) &&
        (!sections[page] || r.section === sections[page]) &&
        (!group || groupOf(r) === group) &&
        (!role || r.role === role) &&
        (!attention || status(r) !== "green") &&
        `${r.name} ${r.role || ""} ${r.detail}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        ({ red: 0, amber: 1, green: 2 })[status(a)] -
          { red: 0, amber: 1, green: 2 }[status(b)] ||
        a.boat - b.boat ||
        a.name.localeCompare(b.name),
    );
  const counts = (boat: number) =>
    ["documents", "crew", "consumables", "parts"].map((section) => {
      const rows = records.filter(
        (r) => r.boat === boat && r.section === section,
      );
      return `${rows.filter((r) => status(r) !== "green").length} / ${rows.length}`;
    });
  const reportBoats = boats.filter((b) => !vessel || b === Number(vessel));
  function exportCsv() {
    const lines = [
      [
        "Vessel",
        "Document issues / total",
        "Crew issues / total",
        "Stock issues / total",
        "Service issues / total",
      ],
      ...reportBoats.map((b) => [`Sedar ${b}`, ...counts(b)]),
    ];
    const blob = new Blob(
      [
        lines
          .map((row) =>
            row
              .map((value) => '"' + value.replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sedar-fleet-summary.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            SEDAR &middot; {msg("FLEET OPERATIONS", "OPERASYON NG MGA BANGKA")}
          </p>
          <h1>{t(titles[page])}</h1>
          <p>
            {msg("Your fleet, in one place", "Ang mga bangka sa iisang lugar")}
          </p>
        </div>
        {page === "maintenance" && <Link className="button" href="/maintenance/oil">{msg("Oil analysis, all boats", "Pagsusuri ng langis, lahat ng bangka")}</Link>}
      </div>
      {page === "help" ? (
        <div className="panel" style={{ padding: 24 }}>
          {[
            [
              "Getting around",
              "Choose Fleet to view a vessel. Vessel pages are read-only; open a record to work in Documents, Crew, Inventory, or Chief Engineer.",
            ],
            [
              "Documents",
              "Open a certificate to view its copy and history. Upload a replacement with its certificate number and dates, or mark renewal as started.",
            ],
            [
              "Crew",
              "Open a crew member to review their records or transfer them to another vessel.",
            ],
            [
              "Inventory",
              "Record deliveries and usage against an item. Order more records a request; it does not increase stock.",
            ],
            [
              "Maintenance",
              "Enter running hours, plan a service, or log completed work. Oil usage is deducted from vessel inventory.",
            ],
            [
              "Access and saving",
              "Your account permissions determine available pages and actions. Saved fleet changes are shared with other signed-in users. Contact your administrator for edit access.",
            ],
          ].map(([heading, body]) => (
            <section key={heading} style={{ marginBottom: 24 }}>
              <h2>
                {lang === "fil" ? helpFil[heading] || t(heading) : heading}
              </h2>
              <p>{lang === "fil" ? helpFil[body] || body : body}</p>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className="filter-bar">{["documents","crew"].includes(page)&&<Link className="button" href={`/${page}?boat=${vessel||1}`}>{page==="documents"?"Manage documents":"Manage crew"}</Link>}
            <label>
              {t("Fleet")}{" "}
              <select
                aria-label="Vessel"
                value={vessel}
                onChange={(e) => setVessel(e.target.value)}
              >
                <option value="">{t("All boats")}</option>
                {boats.map((b) => (
                  <option key={b} value={b}>
                    Sedar {b}
                  </option>
                ))}
              </select>
            </label>
            {page === "crew" && (
              <select
                aria-label="Role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="">All roles</option>
                {Array.from(
                  new Set(
                    records
                      .filter((r) => r.section === "crew")
                      .map((r) => r.role)
                      .filter(Boolean),
                  ),
                ).map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </select>
            )}
            {page !== "reports" && (
              <select
                aria-label="Status"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
              >
                <option value="">{t("All")}</option>
                {groups.map((g) => (
                  <option key={g} value={g}>{t(g)}</option>
                ))}
              </select>
            )}
            {page !== "reports" && (
              <>
                <input
                  aria-label="Search records"
                  placeholder={msg("Search records", "Maghanap ng tala")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button
                  className={attention ? "chosen" : ""}
                  onClick={() => setAttention(!attention)}
                >
                  {t("Needs attention")}
                </button>
              </>
            )}
            {page === "reports" && (
              <>
                <button onClick={exportCsv}>
                  {msg("Export CSV", "I-export ang CSV")}
                </button>
                <button onClick={() => window.print()}>
                  {msg("Print report", "I-print ang ulat")}
                </button>
              </>
            )}
          </div>
          {page === "reports" ? (
            <div className="panel" style={{ overflowX: "auto", padding: 20 }}>
              <p>
                {msg(
                  `Issues / total records - ${reportDay("en-GB")}`,
                  `Mga isyu / kabuuang tala - ${reportDay("fil-PH")}`,
                )}
              </p>
              <table
                style={{
                  width: "100%",
                  textAlign: "left",
                  borderSpacing: "12px 18px",
                }}
              >
                <thead>
                  <tr>
                    {[
                      "Fleet",
                      "Documents",
                      "Crew",
                      "Inventory",
                      "Maintenance",
                    ].map((h) => (
                      <th key={h}>{t(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportBoats.map((b) => (
                    <tr key={b}>
                      <th>Sedar {b}</th>
                      {counts(b).map((n, i) => (
                        <td key={i}>{n}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="panel">
              {selected.length ? (
                <>
                  <p style={{ padding: 16 }}>
                    {selected.length} {msg("records", "tala")}
                  </p>
                  {selected.map((r) => (
                    <button
                      key={r.id}
                      className="boat-row"
                      style={{
                        width: "100%",
                        textAlign: "left",
                        borderRadius: 0,
                      }}
                      onClick={() => onOpen(r)}
                    >
                      <div style={{ flex: 1 }}>
                        <strong>{r.name}</strong>
                        <p>
                          Sedar {r.boat} &middot; {r.role || r.detail}
                        </p>
                      </div>
                      <StatusBadge status={status(r)} className="badge">
                        {t(label(r))}
                      </StatusBadge>
                      <span aria-hidden="true">&rsaquo;</span>
                    </button>
                  ))}
                </>
              ) : (
                <div style={{ padding: 32 }}>
                  <h2>{t("No results")}</h2>
                  <p>
                    {msg(
                      "Try another vessel or clear your filters.",
                      "Subukan ang ibang bangka o alisin ang filter.",
                    )}
                  </p>
                  <button
                    onClick={() => {
                      setQuery("");
                      setVessel("");
                      setAttention(false);
                      setGroup("");
                      setRole("");
                    }}
                  >
                    {msg("Clear filters", "Alisin ang mga filter")}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
