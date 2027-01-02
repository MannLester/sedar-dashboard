"use client";
import { StatusBadge } from "./status-badge";
import Link from "next/link";
import { documentGroup } from "@/lib/documents";
import { stockGroup } from "@/lib/inventory";
import { maintenanceGroup } from "@/lib/maintenance";
import { useState } from "react";
import { boats, status, label, type RecordItem } from "@/lib/mock";
import { mayView } from "@/lib/permissions";
import { useAccess } from "./access-provider";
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
  const access = useAccess(), showStatus = page !== "crew" || mayView(access, "crew-papers");
  const msg = (en: string, fil: string) => (lang === "fil" ? fil : en);
  // The report only has the tabs this person may open.
  const columns = ([["Documents", "documents", "documents", "Document"], ["Crew", "crew", "crew-papers", "Crew"], ["Inventory", "consumables", "inventory", "Stock"], ["Maintenance", "parts", "maintenance", "Service"]] as const).filter(([, , key]) => mayView(access, key));
  const help: [string, string, string, string][] = [
    ["Finding a boat", "Choose Fleet, then the boat. Its page shows its job, what needs attention and its details.", "Paghanap ng bangka", "Piliin ang Mga bangka, pagkatapos ang bangka. Makikita roon ang trabaho nito, ang kailangang gawin at mga detalye."],
    ["Sending a boat to a job", "Open the boat and press Log Dispatch. The boat changes to On a job, and its captain sees the job on the Today page.", "Pagpapadala ng bangka sa trabaho", "Buksan ang bangka at pindutin ang Log Dispatch. Magiging On a job ito, at makikita ng kapitan ang trabaho sa pahinang Today."],
    ["Signing requests", "Supply and repair requests wait under To sign. Read the request, sign in the box, or send it back with a reason.", "Pagpirma ng mga hiling", "Nasa To sign ang mga hiling. Basahin ang hiling, pumirma sa kahon, o ibalik ito na may dahilan."],
    ["Documents", "Open a certificate to see its copy and history. To renew one, add the new copy with its number and dates.", "Mga dokumento", "Buksan ang sertipiko para makita ang kopya at kasaysayan. Para mag-renew, idagdag ang bagong kopya, numero at mga petsa."],
    ["Crew", "Open a person to see their papers and safety drills, or to move them to another boat.", "Crew", "Buksan ang tao para makita ang papeles at mga safety drill, o para ilipat sa ibang bangka."],
    ["Inventory", "Stock changes when items are delivered, used or moved. Asking for supplies does not change it until they arrive.", "Imbentaryo", "Nagbabago ang stock kapag may dumating, nagamit o inilipat. Hindi ito nagbabago sa paghiling hanggang dumating ang mga ito."],
    ["Maintenance", "Each boat has its engine checklists, safety drills and oil analysis here. Oil analysis, all boats shows every boat in one table.", "Pagpapanatili", "Narito ang mga checklist ng makina, safety drill at pagsusuri ng langis ng bawat bangka. May isang talaan din para sa langis ng lahat ng bangka."],
    ["Who can change things", "Your account decides which pages you can open and change. Everyone sees saved changes. Ask the administrator if you need more access.", "Sino ang puwedeng magbago", "Ang account mo ang nagtatakda ng mga pahinang mabubuksan at mababago mo. Nakikita ng lahat ang na-save. Magtanong sa administrator kung kailangan mo pa ng access."],
  ];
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
    columns.map(([, section]) => {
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
        ...columns.map(([, , , name]) => `${name} issues / total`),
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
        {page === "maintenance" && mayView(access, "oil") && <Link className="button" href="/maintenance/oil">{msg("Oil analysis, all boats", "Pagsusuri ng langis, lahat ng bangka")}</Link>}
      </div>
      {page === "help" ? (
        <div className="panel" style={{ padding: 24 }}>
          {help.map(([heading, body, headingFil, bodyFil]) => (
            <section key={heading} style={{ marginBottom: 24 }}>
              <h2>{msg(heading, headingFil)}</h2>
              <p>{msg(body, bodyFil)}</p>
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
            {page !== "reports" && showStatus && (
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
                {showStatus && <button
                  className={attention ? "chosen" : ""}
                  onClick={() => setAttention(!attention)}
                >
                  {t("Needs attention")}
                </button>}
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
                  `${reportDay("en-GB")}. Each box shows how many need attention, out of all records.`,
                  `${reportDay("fil-PH")}. Ipinapakita ng bawat kahon kung ilan ang kailangang tingnan, sa kabuuang tala.`,
                )}
              </p>
              <table
                style={{
                  width: "100%",
                  marginTop: 16,
                  textAlign: "left",
                  borderCollapse: "collapse",
                }}
              >
                <thead>
                  <tr>
                    {[
                      "Fleet",
                      ...columns.map(([name]) => name),
                    ].map((h) => (
                      <th key={h} style={{ padding: "12px 8px" }}>{t(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportBoats.map((b) => (
                    <tr key={b} style={{ borderTop: "1px solid #e2e8f0" }}>
                      <th style={{ padding: "12px 8px" }}>Sedar {b}</th>
                      {counts(b).map((n, i) => (
                        <td key={i} style={{ padding: "12px 8px", fontVariantNumeric: "tabular-nums", ...(String(n).startsWith("0 ") ? {} : { color: "#b91c1c", fontWeight: 700 }) }}>{String(n).replace(" / ", " of ")}</td>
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
                      {showStatus && <StatusBadge status={status(r)} className="badge">
                        {t(label(r))}
                      </StatusBadge>}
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
