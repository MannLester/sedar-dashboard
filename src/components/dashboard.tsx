"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { saveAttachment, openAttachment } from "@/lib/attachments";
import { boats, seed, status, label, RecordItem } from "@/lib/mock";
const translations: Record<string, string> = {
  "Fuel on board": "Nakasakay na gasolina",
  "Main engine hours": "Oras ng pangunahing makina",
  "Crew on board": "Nakasakay na tauhan",
  "Official no.": "Opisyal na numero",
  "Call sign": "Call sign",
  "Year built": "Taon ng paggawa",
  "Home port": "Daungang tahanan",
  "Gross tonnage": "Kabuuang tonelada",
  "Length overall": "Kabuuang haba",
  "Main engines": "Mga pangunahing makina",
  "Bollard pull": "Lakas ng paghila",
  Standard: "Karaniwan",
  Large: "Malaki",
  On: "Bukas",
  Off: "Patay",
  Fleet: "Mga bangka",
  "Document problems": "Problema sa dokumento",
  Dashboard: "Dashboard",
  "All boats": "Lahat ng bangka",
  Boats: "Mga bangka",
  Home: "Home",
  "To do": "Mga gagawin",
  Menu: "Menu",
  Documents: "Mga dokumento",
  Crew: "Mga tauhan",
  Consumables: "Mga suplay",
  Parts: "Mga piyesa",
  "All documents": "Lahat ng dokumento",
  Inventory: "Imbentaryo",
  Maintenance: "Pagpapanatili",
  Reports: "Mga ulat",
  "Most urgent": "Pinakaapurahan",
  "Needs attention": "Kailangan ng pansin",
  Open: "Buksan",
  "All good": "Maayos lahat",
  Available: "Handa",
  "On a job": "May trabaho",
  "In dry dock": "Nasa dry dock",
  "Coming soon": "Malapit na",
  "Back to boats": "Bumalik sa mga bangka",
  Save: "I-save",
  Cancel: "Kanselahin",
  "Add a document": "Magdagdag ng dokumento",
  "Add a crew member": "Magdagdag ng tauhan",
  "Record a delivery": "Itala ang paghahatid",
  "Log a service": "Itala ang serbisyo",
  All: "Lahat",
  Expired: "Paso na",
  "Expiring soon": "Malapit nang mapaso",
  "Low stock": "Mababang suplay",
  "Service soon": "Malapit na ang serbisyo",
  View: "Tingnan",
  "Search boats, people or documents": "Maghanap ng bangka, tao o dokumento",
  "No results": "Walang resulta",
  "Text size": "Laki ng teksto",
  Reminders: "Mga paalala",
  Help: "Tulong",
  "Sign out": "Mag-sign out",
  "Upload new copy": "Mag-upload ng bagong kopya",
  "I have started the renewal": "Sinimulan ko na ang pag-renew",
  "Order more": "Umorder pa",
  "Record usage": "Itala ang paggamit",
  "Enter hours": "Ilagay ang oras",
  "Move to another boat": "Ilipat sa ibang bangka",
  "Print history": "I-print ang kasaysayan",
  "Current and past copies": "Kasalukuyan at nakaraang kopya",
  History: "Kasaysayan",
  Saved: "Nai-save",
  "No expiry": "Walang pagkapaso",
  Valid: "Balido",
  Enough: "Sapat",
  "All documents valid": "Balido lahat ng dokumento",
};
const sections = ["documents", "crew", "consumables", "parts"];
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export default function Dashboard() {
  const path = usePathname();
  const router = useRouter();
  const segments = path.split("/").filter(Boolean);
  const boat = segments[0] === "boats" ? Number(segments[1]) : 0;
  const section = segments[2] || "";
  const page = segments[0] || "home";
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState("en");
  const [large, setLarge] = useState(false);
  const [reminders, setReminders] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<RecordItem | null>(null);
  const [action, setAction] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState("");
  const [upload, setUpload] = useState<File | null>(null);
  const [error, setError] = useState("");
  const t = (s: string): string => {
    if (lang !== "fil") return s;
    if (translations[s]) return translations[s];
    let m = s.match(/^Expired (\d+) days ago$/);
    if (m) return `Paso na ${m[1]} araw na ang nakalipas`;
    m = s.match(/^(\d+) days left$/);
    if (m) return `${m[1]} araw na lang`;
    m = s.match(/^(\d+) h left$/);
    if (m) return `${m[1]} oras na lang`;
    return s;
  };
  const msg = (en: string, fil: string) => (lang === "fil" ? fil : en);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem("sedar-records");
        const parsed = raw ? JSON.parse(raw) : seed();
        if (!Array.isArray(parsed)) throw new Error("Invalid saved records");
        setRecords(parsed);
        setLang(localStorage.getItem("sedar-language") || "en");
        setLarge(localStorage.getItem("sedar-large") === "true");
        setReminders(localStorage.getItem("sedar-reminders") !== "false");
      } catch {
        setRecords(seed());
        setNotice("Browser storage unavailable. Changes last for this visit.");
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem("sedar-records", JSON.stringify(records));
        localStorage.setItem("sedar-language", lang);
        localStorage.setItem("sedar-large", String(large));
        localStorage.setItem("sedar-reminders", String(reminders));
        document.documentElement.lang = lang;
      } catch {
        queueMicrotask(() =>
          setNotice(
            lang === "fil"
              ? "Hindi ma-save ang mga pagbabago sa browser."
              : "Unable to save changes in this browser.",
          ),
        );
      }
  }, [records, ready, lang, large, reminders]);
  useEffect(() => {
    queueMicrotask(() => {
      setFilter("All");
      setQuery("");
      setSelected(null);
    });
  }, [path]);
  const issues = records
    .filter((r) => status(r) !== "green")
    .sort(
      (a, b) =>
        ({ red: 0, amber: 1, green: 2 })[status(a)] -
          { red: 0, amber: 1, green: 2 }[status(b)] ||
        (a.days ?? 999) - (b.days ?? 999),
    );
  const boatIssues = (b: number) => issues.filter((r) => r.boat === b);
  const current = selected
    ? records.find((r) => r.id === selected.id) || selected
    : null;
  const open = (r: RecordItem) => {
    router.push(`/boats/${r.boat}/${r.section}?record=${r.id}`);
    setTimeout(() => setSelected(r), 80);
  };
  useEffect(() => {
    if (ready) {
      const id = new URLSearchParams(window.location.search).get("record");
      if (id)
        queueMicrotask(() =>
          setSelected(records.find((r) => r.id === id) || null),
        );
    }
  }, [ready, path, records]);
  useEffect(() => {
    if (!action) return;
    const previous = document.activeElement as HTMLElement;
    const modal = document.querySelector<HTMLElement>("[role=dialog]");
    const controls = () =>
      Array.from(
        modal?.querySelectorAll<HTMLElement>(
          "button,input,select,textarea,a[href]",
        ) || [],
      );
    controls()[0]?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAction("");
      if (e.key === "Tab") {
        const nodes = controls();
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [action]);
  function update(id: string, change: Partial<RecordItem>) {
    setRecords((old) =>
      old.map((r) => (r.id === id ? { ...r, ...change } : r)),
    );
  }
  function start(a: string, r?: RecordItem) {
    if (r) setSelected(r);
    setAction(a);
    setError("");
    setFile("");
    setUpload(null);
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const d = new FormData(e.currentTarget);
    const n = Number(d.get("quantity"));
    const note = String(d.get("note") || "");
    if (action === "Upload new copy" || action === "Add a document") {
      if (!file) {
        setError(
          msg("Choose a certificate image first.", "Pumili muna ng larawan."),
        );
        return;
      }
      const from = String(d.get("from"));
      const until = String(d.get("until"));
      if (until <= from) {
        setError(
          msg(
            "Expiry must be after the issue date.",
            "Dapat mas huli ang petsa ng pagkapaso.",
          ),
        );
        return;
      }
      setBusy(true);
      let attachment: string;
      try {
        attachment = await saveAttachment(upload!);
      } catch {
        setBusy(false);
        setError(
          msg(
            "Unable to save this image. Please try again.",
            "Hindi ma-save ang larawan. Subukang muli.",
          ),
        );
        return;
      }
      const days = Math.ceil(
        (new Date(until).getTime() - new Date("2026-12-07").getTime()) /
          86400000,
      );
      if (current && action === "Upload new copy")
        update(current.id, {
          days,
          renewal: false,
          attachments: [attachment, ...(current.attachments || [])],
          history: [
            `New copy · ${d.get("number")} · ${from} · ${until}`,
            ...current.history,
          ],
        });
      else
        setRecords((rs) => [
          ...rs,
          {
            id: crypto.randomUUID(),
            boat,
            section: "documents",
            name: String(d.get("name")),
            detail: String(d.get("number")),
            days,
            attachments: [attachment],
            history: [`Current copy · ${from} · ${until}`],
          },
        ]);
    } else if (action === "Add a crew member")
      setRecords((rs) => [
        ...rs,
        {
          id: crypto.randomUUID(),
          boat,
          section: "crew",
          name: String(d.get("name")),
          detail: "Assigned 7 Dec 2026",
          role: String(d.get("role")),
          days: 365,
          history: [`Sedar ${boat} · assigned today`],
        },
      ]);
    else if (current) {
      if (!Number.isFinite(n) || n < 0) {
        setError(msg("Enter a valid quantity.", "Ilagay ang tamang dami."));
        return;
      }
      if (action === "Move to another boat")
        update(current.id, {
          boat: n,
          history: [`Sedar ${n} · transferred 7 Dec 2026`, ...current.history],
        });
      else if (action === "Enter hours") {
        if (n < (current.hours || 0)) {
          setError(
            msg(
              "Running hours cannot decrease.",
              "Hindi maaaring bumaba ang oras ng makina.",
            ),
          );
          return;
        }
        update(current.id, { hours: n });
      } else if (action === "Record usage" || action === "Record a delivery") {
        const q =
          (current.quantity || 0) + (action === "Record usage" ? -n : n);
        if (q < 0) {
          setError(
            msg(
              "Not enough stock available.",
              "Hindi sapat ang natitirang suplay.",
            ),
          );
          return;
        }
        update(current.id, {
          quantity: q,
          history: [
            `${action === "Record usage" ? "-" : "+"}${n} ${current.detail} · ${note || action}`,
            ...current.history,
          ],
        });
      } else if (action === "Log a service") {
        const oil = records.find(
          (r) =>
            r.boat === boat &&
            r.section === "consumables" &&
            r.name === "Lube oil SAE 40",
        );
        if (oil && n > (oil.quantity || 0)) {
          setError(
            msg("Not enough lube oil available.", "Hindi sapat ang langis."),
          );
          return;
        }
        setRecords((rs) =>
          rs.map((r) =>
            r.id === current.id
              ? {
                  ...r,
                  next: (r.hours || 0) + 250,
                  history: [
                    `7 Dec · ${note || "Oil change"} at ${r.hours} h · used ${n} L oil`,
                    ...r.history,
                  ],
                }
              : r.id === oil?.id
                ? {
                    ...r,
                    quantity: (r.quantity || 0) - n,
                    history: [
                      `-${n} L · ${current.name} service`,
                      ...r.history,
                    ],
                  }
                : r,
          ),
        );
      } else if (action === "Order more")
        update(current.id, {
          ordered: true,
          history: [
            `Order requested · ${n} ${current.detail}`,
            ...current.history,
          ],
        });
      else
        update(current.id, {
          history: [`Service planned · ${note}`, ...current.history],
        });
    }
    setBusy(false);
    setAction(
      action === "Upload new copy" || action === "Add a document"
        ? "Saved"
        : "",
    );
    setNotice(t("Saved"));
  }
  const badge = (r: RecordItem) => (
    <span className={"badge " + status(r)}>
      {t(label(r))}
      {r.renewal ? " · " + msg("Renewal started", "Sinimulan ang renewal") : ""}
    </span>
  );
  const art = (b: number, hero = false) => (
    <div className={"art " + (hero ? "hero-art" : "")}>
      <Image
        src={
          b % 3 === 0
            ? "/images/tug-dawn.png"
            : b % 2 === 0
              ? "/images/tug-sunset.png"
              : "/images/tug.png"
        }
        alt={`Sedar ${b} harbor tug`}
        sizes={
          hero
            ? "(max-width: 600px) 100vw, 400px"
            : "(max-width: 600px) 320px, 180px"
        }
        width={1536}
        height={1024}
        priority={hero}
      />
    </div>
  );
  const nav = [
    ["◫", "Dashboard", "/"],
    ["⚓", "Fleet", "/boats"],
    ["▤", "All documents", "/documents"],
    ["♙", "Crew", "/crew"],
    ["▱", "Inventory", "/inventory"],
    ["⚒", "Maintenance", "/maintenance"],
    ["▥", "Reports", "/reports"],
    ["\u2630", "Menu", "/menu"],
  ];
  const isKnown =
    page === "home" ||
    (page === "boats" && (!segments[1] || boats.includes(boat))) ||
    page === "todo" ||
    page === "menu";
  const list = records
    .filter((r) => r.boat === boat && r.section === section)
    .filter(
      (r) =>
        !query ||
        `${r.name} ${r.detail}`.toLowerCase().includes(query.toLowerCase()),
    )
    .filter(
      (r) =>
        filter === "All" ||
        (filter === "Valid" && status(r) === "green") ||
        (filter === "Expired" && status(r) === "red") ||
        (filter === "No expiry" && r.days === undefined) ||
        (filter === "Expiring soon" && status(r) === "amber") ||
        (["Low stock", "Service soon", "Document problems"].includes(filter) &&
          status(r) !== "green"),
    )
    .sort(
      (a, b) =>
        ({ red: 0, amber: 1, green: 2 })[status(a)] -
        { red: 0, amber: 1, green: 2 }[status(b)],
    );
  return (
    <div className={large ? "app large" : "app"}>
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span>&#9875;</span>
          <div>
            SEDAR<small>Tug Services · Batangas</small>
          </div>
        </Link>
        <nav>
          {nav.map(([icon, name, url], i) => (
            <div key={url}>
              <Link
                className={path === url ? "active" : ""}
                aria-current={path === url ? "page" : undefined}
                href={url}
              >
                <span>{icon}</span>
                {t(name)}
              </Link>
              {i === 1 && (
                <div className="fleet-nav">
                  {boats.map((b) => (
                    <Link
                      href={`/boats/${b}`}
                      key={b}
                      className={boat === b ? "active" : undefined}
                      aria-current={
                        boat === b ? (section ? "location" : "page") : undefined
                      }
                    >
                      Sedar {b}
                      <span
                        className={
                          "mini " +
                          (boatIssues(b).some((r) => status(r) === "red")
                            ? "red"
                            : boatIssues(b).length
                              ? "amber"
                              : "green")
                        }
                      >
                        {boatIssues(b).length
                          ? `${boatIssues(b).length} ${msg("to do", "gagawin")}`
                          : t("All good")}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="profile">
          <span className="avatar">OP</span>
          <div>
            Operations<small>Office</small>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <div className="crumb">
            {boat ? (
              <>
                <Link href="/boats">{t("Boats")}</Link>
                <span> / </span>
                <Link href={`/boats/${boat}`}>Sedar {boat}</Link>
                {section && " / " + t(title(section))}
              </>
            ) : (
              <strong>{t(page === "home" ? "Dashboard" : title(page))}</strong>
            )}
          </div>
          <div className="mobile-brand">&#9875; SEDAR</div>
          <div className="header-actions">
            <label className="search">
              <span>&#8250;</span>
              <input
                aria-label={t("Search boats, people or documents")}
                placeholder={t("Search boats, people or documents")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="language">
              <button
                className={lang === "en" ? "chosen" : ""}
                onClick={() => setLang("en")}
              >
                EN<span>GLISH</span>
              </button>
              <button
                className={lang === "fil" ? "chosen" : ""}
                onClick={() => setLang("fil")}
              >
                FIL<span>IPINO</span>
              </button>
            </div>
            <button
              className="alert-link"
              popoverTarget="alerts-popover"
              type="button"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                <path d="M10 21h4" />
              </svg>
              {msg("Alerts", "Mga abiso")} <b>{issues.length}</b>
            </button>
            <section
              id="alerts-popover"
              popover="auto"
              role="dialog"
              aria-labelledby="alerts-title"
            >
              <div className="alerts-heading">
                <div>
                  <h2 id="alerts-title">{msg("Alerts", "Mga abiso")}</h2>
                  <p>
                    {issues.length
                      ? msg(
                          `${issues.length} outstanding tasks across your fleet`,
                          `${issues.length} natitirang gawain sa mga bangka`,
                        )
                      : msg(
                          "Your fleet is up to date.",
                          "Maayos ang lahat ng bangka.",
                        )}
                  </p>
                </div>
                <button
                  className="close"
                  aria-label={msg("Close alerts", "Isara ang mga abiso")}
                  onClick={() =>
                    document.getElementById("alerts-popover")?.hidePopover()
                  }
                >
                  &#215;
                </button>
              </div>
              <div className="alerts-list">
                {issues.length ? (
                  issues.map((r) => (
                    <button
                      className="alert-item"
                      key={r.id}
                      onClick={() => {
                        document
                          .getElementById("alerts-popover")
                          ?.hidePopover();
                        open(r);
                      }}
                    >
                      <span
                        className={"alert-indicator " + status(r)}
                        aria-hidden="true"
                      >
                        !
                      </span>
                      <div>
                        <strong>{r.name}</strong>
                        <p>Sedar {r.boat}</p>
                        {badge(r)}
                      </div>
                      <span aria-hidden="true">&#8250;</span>
                    </button>
                  ))
                ) : (
                  <div className="alerts-empty">
                    <span aria-hidden="true">&#10003;</span>
                    <strong>{t("All good")}</strong>
                    <p>
                      {msg(
                        "No outstanding tasks to review.",
                        "Walang natitirang gawain.",
                      )}
                    </p>
                  </div>
                )}
              </div>
              <Link
                className="alerts-footer"
                href="/todo"
                onClick={() => {
                  document.getElementById("alerts-popover")?.hidePopover();
                  setFilter("All");
                  setQuery("");
                }}
              >
                {msg("View all tasks", "Tingnan ang lahat ng gawain")}
              </Link>
            </section>
          </div>
        </header>
        <main>
          {notice && (
            <div role="status" className="notice">
              {notice}
              <button aria-label="Dismiss" onClick={() => setNotice("")}>
                &#215;
              </button>
            </div>
          )}
          {!ready ? (
            <div className="panel">
              {msg("Loading your fleet...", "Kinakarga ang mga bangka...")}
            </div>
          ) : (
            <>
              {!isKnown ? (
                <div className="coming panel">
                  <span className="coming-icon">&#8250;</span>
                  <p className="eyebrow">SEDAR · {t(title(page))}</p>
                  <h1>{t("Coming soon")}</h1>
                  <p>
                    {msg(
                      "This part of your workspace is on its way.",
                      "Malapit nang maging handa ang bahaging ito.",
                    )}
                  </p>
                  <Link className="button" href="/boats">
                    {t("Back to boats")}
                  </Link>
                </div>
              ) : null}
              {(page === "home" || (page === "boats" && !boat)) && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">
                        {msg("FLEET OPERATIONS", "OPERASYON NG MGA BANGKA")}
                      </p>
                      <h1>{t("All boats")}</h1>
                      <p>
                        {msg(
                          "Monday, 7 December 2026",
                          "Lunes, 7 Disyembre 2026",
                        )}
                      </p>
                    </div>
                    <div className="stats">
                      <span>
                        <strong>
                          {boats.filter((b) => boatIssues(b).length).length}
                        </strong>{" "}
                        {msg("boats need something", "bangka na may gagawin")}
                      </span>
                      <span>
                        <strong>
                          {boats.filter((b) => !boatIssues(b).length).length}
                        </strong>{" "}
                        {msg("boats all good", "bangka na maayos")}
                      </span>
                    </div>
                  </div>
                  <div
                    className={
                      page === "home" ? "dashboard-columns" : undefined
                    }
                  >
                    <div
                      className={
                        page === "boats" ? "boat-grid" : "boat-list panel"
                      }
                    >
                      {boats
                        .filter(
                          (b) =>
                            !query ||
                            `Sedar ${b}`
                              .toLowerCase()
                              .includes(query.toLowerCase()),
                        )
                        .map((b) => (
                          <Link
                            className="boat-row"
                            href={`/boats/${b}`}
                            key={b}
                          >
                            {art(b)}
                            <div className="boat-name">
                              <h2>Sedar {b}</h2>
                              <p>
                                <i
                                  className={
                                    "dot " +
                                    (b === 6
                                      ? "gray"
                                      : b % 2 === 0
                                        ? "blue"
                                        : "")
                                  }
                                />
                                {t(
                                  b === 6
                                    ? "In dry dock"
                                    : b % 2 === 0
                                      ? "On a job"
                                      : "Available",
                                )}
                                <span className="location">
                                  {" "}
                                  · {b === 6 ? "until 15 Dec" : "Batangas Port"}
                                </span>
                              </p>
                            </div>
                            <span
                              className={
                                "badge " +
                                (boatIssues(b).some((r) => status(r) === "red")
                                  ? "red"
                                  : boatIssues(b).length
                                    ? "amber"
                                    : "green")
                              }
                            >
                              {boatIssues(b).length
                                ? `${boatIssues(b).length} ${msg("to do", "gagawin")}`
                                : t("All good")}
                            </span>
                            <span className="open-btn">{t("Open")}</span>
                          </Link>
                        ))}
                    </div>
                    {page === "home" && (
                      <div className="panel urgent">
                        <div className="panel-title">
                          <h2>&#9888; {t("Most urgent")}</h2>
                          <Link href="/todo">
                            {msg("See everything", "Tingnan lahat")} (
                            {issues.length})
                          </Link>
                        </div>
                        {issues.slice(0, 3).map((r) => (
                          <button
                            className="task"
                            onClick={() => open(r)}
                            key={r.id}
                          >
                            {badge(r)}
                            <div>
                              <strong>
                                Sedar {r.boat} · {r.name}
                              </strong>
                              <p>{r.detail}</p>
                            </div>
                            <span className="button">{t("Open")}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {boat > 0 && boats.includes(boat) && (
                <>
                  <div
                    className={"boat-hero panel " + (section ? "compact" : "")}
                  >
                    {art(boat, true)}
                    <div className="vessel-info">
                      <p className="eyebrow">
                        {msg("YOUR FLEET", "IYONG MGA BANGKA")}
                      </p>
                      <h1>
                        Sedar {boat}{" "}
                        <span className="badge green">
                          {t("Available")} · Batangas Port
                        </span>
                      </h1>
                      <p>Harbor tug · Twin Z-drive</p>
                      <div className="specs">
                        {[
                          ["Official no.", "PH-000451"],
                          ["Call sign", "DUA-451"],
                          ["Year built", "2008"],
                          ["Home port", "Batangas"],
                          ["Gross tonnage", "198 GT"],
                          ["Length overall", "30.5 m"],
                          ["Main engines", "2 · 1,600 HP"],
                          ["Bollard pull", "30 t"],
                        ].map(([k, v]) => (
                          <div key={k}>
                            <small>{t(k)}</small>
                            <strong>{v}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                    {!section && (
                      <div className="vessel-metrics">
                        <small>{t("Fuel on board")}</small>
                        <h2>
                          {records
                            .find(
                              (r) =>
                                r.boat === boat && r.name === "Diesel fuel",
                            )
                            ?.quantity?.toLocaleString()}{" "}
                          L
                        </h2>
                        <progress
                          max={12000}
                          value={
                            records.find(
                              (r) =>
                                r.boat === boat && r.name === "Diesel fuel",
                            )?.quantity
                          }
                        />
                        <small>{t("Main engine hours")}</small>
                        <h2>
                          {records
                            .find(
                              (r) =>
                                r.boat === boat &&
                                r.name === "Port main engine",
                            )
                            ?.hours?.toLocaleString()}{" "}
                          h
                        </h2>
                        <small>{t("Crew on board")}</small>
                        <h2>
                          {
                            records.filter(
                              (r) => r.boat === boat && r.section === "crew",
                            ).length
                          }{" "}
                          assigned
                        </h2>
                      </div>
                    )}
                  </div>
                  {!section && (
                    <div className="mobile-boat-summary">
                      <div className="mobile-metric-grid">
                        <div className="panel">
                          <small>{t("Fuel on board")}</small>
                          <h2>
                            {records
                              .find(
                                (r) =>
                                  r.boat === boat && r.name === "Diesel fuel",
                              )
                              ?.quantity?.toLocaleString()}{" "}
                            L
                          </h2>
                        </div>
                        <div className="panel">
                          <small>{t("Main engine hours")}</small>
                          <h2>
                            {records
                              .find(
                                (r) =>
                                  r.boat === boat &&
                                  r.name === "Port main engine",
                              )
                              ?.hours?.toLocaleString()}{" "}
                            h
                          </h2>
                        </div>
                      </div>
                      <details className="panel">
                        <summary>
                          {msg("Boat details", "Mga detalye ng bangka")}
                        </summary>
                        <p>
                          Official no. PH-000451 ? Call sign DUA-451
                          <br />
                          Built 2008 ? 198 GT ? 30.5 m<br />2 x 1,600 HP ?
                          Bollard pull 30 t
                        </p>
                      </details>
                    </div>
                  )}
                  <div className="section-cards">
                    {sections.map((s, i) => (
                      <Link
                        className={
                          "panel section-card " +
                          (section === s ? "selected" : "")
                        }
                        key={s}
                        href={`/boats/${boat}/${s}`}
                      >
                        <span className="section-icon">
                          {["▤", "♙", "♧", "⚙"][i]}
                        </span>
                        <div>
                          <h2>
                            {t(title(s))}
                            <span className="section-total">
                              {
                                records.filter(
                                  (r) => r.boat === boat && r.section === s,
                                ).length
                              }
                            </span>
                          </h2>
                          <p>
                            {
                              records.filter(
                                (r) => r.boat === boat && r.section === s,
                              ).length
                            }{" "}
                            {msg("on file", "nakatala")}
                          </p>
                          <span
                            className={
                              "badge " +
                              (boatIssues(boat).some((r) => r.section === s)
                                ? "amber"
                                : "green")
                            }
                          >
                            {boatIssues(boat).filter((r) => r.section === s)
                              .length || t("All good")}
                            {boatIssues(boat).some((r) => r.section === s)
                              ? " " + msg("need action", "may gagawin")
                              : ""}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                  {!section ? (
                    <div className="overview-columns">
                      <div className="panel urgent">
                        <div className="panel-title">
                          <h2
                            className={
                              boatIssues(boat).length
                                ? undefined
                                : "healthy-heading"
                            }
                          >
                            <span aria-hidden="true">
                              {boatIssues(boat).length ? "\u26a0" : "\u2713"}
                            </span>{" "}
                            {t(
                              boatIssues(boat).length
                                ? "Needs attention"
                                : "All good",
                            )}
                          </h2>
                          {boatIssues(boat).length > 0 && (
                            <span>
                              {boatIssues(boat).length} {t("To do")}
                            </span>
                          )}
                        </div>
                        {boatIssues(boat).length ? (
                          boatIssues(boat).map((r) => (
                            <button
                              className="task"
                              key={r.id}
                              onClick={() => open(r)}
                            >
                              {badge(r)}
                              <div>
                                <strong>{r.name}</strong>
                                <p>{r.detail}</p>
                              </div>
                              <span>&#8250;</span>
                            </button>
                          ))
                        ) : (
                          <div className="empty healthy-empty">
                            {msg(
                              "No outstanding tasks for this boat.",
                              "Walang natitirang gawain para sa bangkang ito.",
                            )}
                          </div>
                        )}
                      </div>
                      <div className="panel health">
                        <h2>{t("Documents")}</h2>
                        <div className="ring">
                          {
                            records.filter(
                              (r) =>
                                r.boat === boat && r.section === "documents",
                            ).length
                          }
                        </div>
                        <p>
                          {msg("Documents on file", "Mga dokumentong nakatala")}
                        </p>
                        <hr />
                        <h2>{t("Service soon")}</h2>
                        {records
                          .filter(
                            (r) => r.boat === boat && r.section === "parts",
                          )
                          .slice(0, 3)
                          .map((r) => (
                            <div className="service-summary" key={r.id}>
                              <strong>{r.name}</strong>
                              <p>{label(r)}</p>
                              <progress
                                max={250}
                                value={250 - ((r.next || 0) - (r.hours || 0))}
                              />
                            </div>
                          ))}
                      </div>
                    </div>
                  ) : sections.includes(section) ? (
                    <div className="panel records-panel">
                      <div className="panel-title">
                        <h2>
                          {t(title(section))} · Sedar {boat}
                        </h2>
                        <button
                          className="primary"
                          onClick={() =>
                            start(
                              section === "documents"
                                ? "Add a document"
                                : section === "crew"
                                  ? "Add a crew member"
                                  : section === "consumables"
                                    ? "Record a delivery"
                                    : "Log a service",
                              list[0],
                            )
                          }
                        >
                          <span aria-hidden="true">+</span>{" "}
                          {t(
                            section === "documents"
                              ? "Add a document"
                              : section === "crew"
                                ? "Add a crew member"
                                : section === "consumables"
                                  ? "Record a delivery"
                                  : "Log a service",
                          )}
                        </button>
                      </div>
                      <div className="filter-bar">
                        {[
                          "All",
                          ...(section === "documents"
                            ? ["Expired", "Expiring soon", "Valid", "No expiry"]
                            : section === "crew"
                              ? ["Document problems"]
                              : section === "consumables"
                                ? ["Low stock"]
                                : ["Service soon"]),
                        ].map((f) => (
                          <button
                            className={filter === f ? "chosen" : ""}
                            key={f}
                            onClick={() => setFilter(f)}
                          >
                            {t(f)}
                          </button>
                        ))}
                      </div>
                      {section === "crew" && (
                        <div className="summary-strip">
                          {msg("Crew readiness", "Kahandaan ng mga tauhan")}:{" "}
                          <strong>
                            {
                              records.filter(
                                (r) =>
                                  r.boat === boat &&
                                  r.section === "crew" &&
                                  status(r) === "green",
                              ).length
                            }{" "}
                            {msg(
                              "cleared · 7 needed",
                              "handa · 7 ang kailangan",
                            )}
                          </strong>
                        </div>
                      )}
                      {section === "parts" && (
                        <div className="summary-strip">
                          {msg(
                            "Running hours last entered: Today, 6:00 AM",
                            "Huling tala ng oras: Ngayon, 6:00 AM",
                          )}
                          <button onClick={() => start("Enter hours", list[0])}>
                            {t("Enter hours")}
                          </button>
                        </div>
                      )}
                      <div
                        className={
                          "records-layout " + (current ? "has-detail" : "")
                        }
                      >
                        <div>
                          <div className="table-head">
                            <span>
                              {t(section === "crew" ? "Crew" : title(section))}
                            </span>
                            <span>{msg("Details", "Mga detalye")}</span>
                            <span>{msg("Status", "Kalagayan")}</span>
                            <span />
                          </div>
                          {list.length ? (
                            list.map((r) => (
                              <button
                                key={r.id}
                                className={
                                  "record-row " +
                                  (current?.id === r.id ? "selected" : "")
                                }
                                onClick={() => {
                                  setSelected(r);
                                  window.history.replaceState(
                                    null,
                                    "",
                                    `?record=${r.id}`,
                                  );
                                }}
                              >
                                <div>
                                  <strong>{r.name}</strong>
                                  <small>{r.role || r.detail}</small>
                                </div>
                                <div className="record-data">
                                  {r.quantity !== undefined ? (
                                    <>
                                      <strong>
                                        {r.quantity.toLocaleString()} {r.detail}
                                      </strong>
                                      <small>Order at {r.threshold}</small>
                                      <progress
                                        max={Math.max(
                                          (r.threshold || 1) * 2,
                                          r.quantity,
                                        )}
                                        value={r.quantity}
                                      />
                                    </>
                                  ) : r.hours !== undefined ? (
                                    <>
                                      <strong>
                                        {r.hours.toLocaleString()} h
                                      </strong>
                                      <small>
                                        Next at {r.next?.toLocaleString()} h
                                      </small>
                                    </>
                                  ) : r.role ? (
                                    r.detail
                                  ) : r.days === undefined ? (
                                    t("No expiry")
                                  ) : (
                                    "MARINA · 2026"
                                  )}
                                </div>
                                <div>{badge(r)}</div>
                                <span className="open-btn">{t("View")}</span>
                              </button>
                            ))
                          ) : (
                            <div className="empty">{t("No results")}</div>
                          )}
                          <p className="table-footer">
                            {list.length}{" "}
                            {msg("records · most urgent first", "tala")}
                          </p>
                        </div>
                        {current && (
                          <aside className="detail">
                            <button
                              className="close"
                              aria-label="Close details"
                              onClick={() => setSelected(null)}
                            >
                              &#215;
                            </button>
                            <h2>{current.name}</h2>
                            {badge(current)}
                            <p>{current.role || current.detail}</p>
                            {current.quantity !== undefined && (
                              <h1>
                                {current.quantity}{" "}
                                <small>{current.detail}</small>
                              </h1>
                            )}
                            {current.hours !== undefined && (
                              <h1>
                                {current.hours?.toLocaleString()}{" "}
                                <small>h</small>
                              </h1>
                            )}
                            <div className="detail-actions">
                              {section === "documents" || section === "crew" ? (
                                <>
                                  <button
                                    className="primary"
                                    onClick={() => start("Upload new copy")}
                                  >
                                    {t("Upload new copy")}
                                  </button>
                                  <button
                                    onClick={() => {
                                      update(current.id, { renewal: true });
                                      setNotice(t("Saved"));
                                    }}
                                  >
                                    {t("I have started the renewal")}
                                  </button>
                                  {section === "crew" && (
                                    <button
                                      onClick={() =>
                                        start("Move to another boat")
                                      }
                                    >
                                      {t("Move to another boat")}
                                    </button>
                                  )}
                                </>
                              ) : section === "consumables" ? (
                                <>
                                  <button
                                    className="primary"
                                    onClick={() => start("Order more")}
                                  >
                                    {current.ordered
                                      ? msg("Order requested", "Nai-order na")
                                      : t("Order more")}
                                  </button>
                                  <button onClick={() => start("Record usage")}>
                                    {t("Record usage")}
                                  </button>
                                  <button
                                    onClick={() => start("Record a delivery")}
                                  >
                                    {t("Record a delivery")}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    className="primary"
                                    onClick={() => start("Log a service")}
                                  >
                                    {t("Log a service")}
                                  </button>
                                  <button onClick={() => start("Enter hours")}>
                                    {t("Enter hours")}
                                  </button>
                                  <button onClick={() => start("Plan service")}>
                                    {msg(
                                      "Plan service",
                                      "Magplano ng serbisyo",
                                    )}
                                  </button>
                                </>
                              )}
                            </div>
                            <h3>
                              {t(
                                section === "documents"
                                  ? "Current and past copies"
                                  : "History",
                              )}
                            </h3>
                            {current.attachments?.map((id, i) => (
                              <button
                                className="attachment-link"
                                key={id}
                                onClick={async () => {
                                  try {
                                    const blob = await openAttachment(id);
                                    if (!blob) {
                                      setNotice(
                                        msg(
                                          "File unavailable.",
                                          "Hindi makita ang file.",
                                        ),
                                      );
                                      return;
                                    }
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `certificate-${i + 1}.png`;
                                    a.click();
                                    setTimeout(
                                      () => URL.revokeObjectURL(url),
                                      1000,
                                    );
                                  } catch {
                                    setNotice(
                                      msg(
                                        "File unavailable.",
                                        "Hindi makita ang file.",
                                      ),
                                    );
                                  }
                                }}
                              >
                                {msg("Download copy", "I-download ang kopya")}{" "}
                                {i + 1}
                              </button>
                            ))}
                            {section === "documents" &&
                              !current.attachments?.length && (
                                <a
                                  className="attachment-link"
                                  href="/images/certificate.png"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {msg(
                                    "View current copy",
                                    "Tingnan ang kasalukuyang kopya",
                                  )}
                                </a>
                              )}
                            {current.history.map((h, i) => (
                              <div className="history" key={i}>
                                <span className="history-dot" />
                                <strong>{h}</strong>
                              </div>
                            ))}
                            <button onClick={() => window.print()}>
                              {t("Print history")}
                            </button>
                          </aside>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="panel coming">
                      <h1>{t("Coming soon")}</h1>
                    </div>
                  )}
                </>
              )}
              {page === "todo" && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">
                        {msg("KEEP THINGS MOVING", "ITULOY ANG OPERASYON")}
                      </p>
                      <h1>{t("To do")}</h1>
                      <p>
                        {msg(
                          "All boats · most urgent first",
                          "Lahat ng bangka · pinakaapurahan muna",
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="filter-bar">
                    <button
                      className={filter === "All" ? "chosen" : ""}
                      onClick={() => setFilter("All")}
                    >
                      {t("All boats")}
                    </button>
                    {boats.map((b) => (
                      <button
                        key={b}
                        onClick={() => setFilter(String(b))}
                        className={filter === String(b) ? "chosen" : ""}
                      >
                        Sedar {b}
                      </button>
                    ))}
                  </div>
                  {["red", "amber"].map((color) => (
                    <div key={color} className="panel urgent">
                      <h2>
                        {color === "red"
                          ? msg("Do now", "Gawin ngayon")
                          : msg("Coming up", "Mga susunod")}
                      </h2>
                      {issues
                        .filter(
                          (r) =>
                            status(r) === color &&
                            (filter === "All" || r.boat === Number(filter)),
                        )
                        .map((r) => (
                          <button
                            className="task"
                            key={r.id}
                            onClick={() => open(r)}
                          >
                            {badge(r)}
                            <div>
                              <strong>{r.name}</strong>
                              <p>Sedar {r.boat}</p>
                            </div>
                            <span>&#8250;</span>
                          </button>
                        ))}
                    </div>
                  ))}
                </>
              )}
              {page === "menu" && (
                <>
                  <h1>{t("Menu")}</h1>
                  <div className="panel menu-panel">
                    <h2>Operations</h2>
                    <p>Office · Sedar Tug Services</p>
                    {nav.slice(2).map(([i, n, u]) => (
                      <Link key={u} href={u}>
                        {i} {t(n)} <span>&#8250;</span>
                      </Link>
                    ))}
                    <button onClick={() => setLarge(!large)}>
                      {t("Text size")}{" "}
                      <strong>{t(large ? "Large" : "Standard")}</strong>
                    </button>
                    <button onClick={() => setReminders(!reminders)}>
                      {t("Reminders")}{" "}
                      <strong>{t(reminders ? "On" : "Off")}</strong>
                    </button>
                    <Link href="/help">
                      {t("Help")} <span>&#8250;</span>
                    </Link>
                    <Link href="/sign-out">{t("Sign out")}</Link>
                  </div>
                </>
              )}
              {query && page !== "boats" && (
                <div className="panel search-results">
                  <h2>{msg("Search results", "Mga resulta")}</h2>
                  {records
                    .filter((r) =>
                      r.name.toLowerCase().includes(query.toLowerCase()),
                    )
                    .slice(0, 12)
                    .map((r) => (
                      <button
                        className="task"
                        key={r.id}
                        onClick={() => open(r)}
                      >
                        <strong>{r.name}</strong>
                        <span>Sedar {r.boat}</span>
                      </button>
                    ))}
                </div>
              )}
            </>
          )}
        </main>
        <footer>
          SEDAR <span>&#8250;</span> Tug Services, Batangas
        </footer>
      </div>
      <nav className="bottom-nav">
        {[
          ["◫", "Home", "/"],
          ["⚓", "Boats", "/boats"],
          ["☷", "To do", "/todo"],
          ["☰", "Menu", "/menu"],
        ].map(([i, n, u]) => (
          <Link
            className={path === u || (u === "/boats" && boat) ? "active" : ""}
            href={u}
            key={u}
          >
            <span>
              {i}
              {n === "To do" && <b>{issues.length}</b>}
            </span>
            {t(n)}
          </Link>
        ))}
      </nav>
      {action && (
        <div className="modal-backdrop" onClick={() => setAction("")}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              onClick={() => setAction("")}
              aria-label="Close"
            >
              &#215;
            </button>
            <p className="eyebrow">SEDAR {boat}</p>
            <h2 id="dialog-title">{t(action)}</h2>
            <p>{current?.name}</p>
            {action === "Saved" ? (
              <div className="receipt">
                <Image
                  src={file || "/images/certificate.png"}
                  width={140}
                  height={180}
                  unoptimized
                  alt="Saved certificate"
                />
                <p>
                  {msg(
                    "The new certificate is saved. Your document history and tasks are up to date.",
                    "Nai-save na ang bagong sertipiko. Na-update na ang kasaysayan at mga gagawin.",
                  )}
                </p>
                <button className="primary" onClick={() => setAction("")}>
                  {msg("Back to Documents", "Bumalik sa mga dokumento")}
                </button>
                <button
                  onClick={() => {
                    setAction("");
                    router.push("/todo");
                  }}
                >
                  {msg("See what else to do", "Tingnan ang iba pang gagawin")}
                </button>
              </div>
            ) : (
              <form onSubmit={save}>
                {(action === "Add a document" ||
                  action === "Add a crew member") && (
                  <label>
                    {msg("Name", "Pangalan")}
                    <input name="name" required autoFocus />
                  </label>
                )}
                {action === "Add a crew member" && (
                  <label>
                    {msg("Position", "Posisyon")}
                    <input name="role" required />
                  </label>
                )}
                {(action === "Upload new copy" ||
                  action === "Add a document") && (
                  <>
                    <label className="upload">
                      {msg(
                        "Take a photo or choose a certificate",
                        "Kunan o pumili ng larawan ng sertipiko",
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            if (f.size > 5000000) {
                              setError(
                                "Please choose an image smaller than 5 MB.",
                              );
                              return;
                            }
                            setUpload(f);
                            setFile(URL.createObjectURL(f));
                            setError("");
                          }
                        }}
                      />
                    </label>
                    {file && (
                      <Image
                        className="certificate-preview"
                        src={file}
                        alt="Certificate to save"
                        width={300}
                        height={210}
                        unoptimized
                      />
                    )}
                    <label>
                      {msg("Certificate number", "Numero ng sertipiko")}
                      <input name="number" required />
                    </label>
                    <div className="form-columns">
                      <label>
                        {msg("Valid from", "Balido mula")}
                        <input
                          type="date"
                          name="from"
                          required
                          defaultValue="2026-12-04"
                        />
                      </label>
                      <label>
                        {msg("Valid until", "Balido hanggang")}
                        <input
                          type="date"
                          name="until"
                          required
                          defaultValue="2027-12-04"
                        />
                      </label>
                    </div>
                    <p>
                      {msg(
                        "The old copy stays under Past copies.",
                        "Mananatili ang lumang kopya sa kasaysayan.",
                      )}
                    </p>
                  </>
                )}
                {action === "Move to another boat" ? (
                  <label>
                    {t("Boats")}
                    <select name="quantity">
                      {boats
                        .filter((b) => b !== boat)
                        .map((b) => (
                          <option key={b} value={b}>
                            Sedar {b}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : (
                  [
                    "Record usage",
                    "Record a delivery",
                    "Order more",
                    "Enter hours",
                    "Log a service",
                  ].includes(action) && (
                    <>
                      <label>
                        {action === "Log a service"
                          ? msg("Lube oil used (L)", "Nagamit na langis (L)")
                          : action === "Enter hours"
                            ? msg("Current running hours", "Kasalukuyang oras")
                            : msg("Quantity", "Dami")}
                        <input
                          autoFocus
                          name="quantity"
                          type="number"
                          min={action === "Log a service" ? 0 : 1}
                          step="any"
                          required
                          defaultValue={
                            action === "Enter hours"
                              ? current?.hours
                              : undefined
                          }
                        />
                      </label>
                      {(action === "Record a delivery" ||
                        action === "Log a service") && (
                        <label>
                          {msg("Record", "Tala")}
                          <select
                            value={current?.id || ""}
                            onChange={(e) =>
                              setSelected(
                                records.find((r) => r.id === e.target.value) ||
                                  null,
                              )
                            }
                          >
                            {records
                              .filter(
                                (r) =>
                                  r.boat === boat &&
                                  r.section ===
                                    (action === "Log a service"
                                      ? "parts"
                                      : "consumables"),
                              )
                              .map((r) => (
                                <option value={r.id} key={r.id}>
                                  {r.name}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                    </>
                  )
                )}
                {![
                  "Upload new copy",
                  "Add a document",
                  "Add a crew member",
                  "Move to another boat",
                ].includes(action) && (
                  <label>
                    {msg("Notes", "Mga tala")}
                    <textarea
                      name="note"
                      required={action === "Plan service"}
                    />
                  </label>
                )}
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
                <div className="form-actions">
                  <button type="button" onClick={() => setAction("")}>
                    {t("Cancel")}
                  </button>
                  <button type="submit" className="primary" disabled={busy}>
                    {t("Save")}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
