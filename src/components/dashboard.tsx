"use client";
import { StatusBadge } from "./status-badge";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { setSidebarCollapsed, useSidebarCollapsed } from "./sidebar-state";
import { signOut } from "@/app/auth-actions";
import { useAccess } from "./access-provider";
import { mayAccess, mayEdit, maySee, mayView, ownBoat, tabsFor, sectionKey, vesselLanding, landing, vesselPath } from "@/lib/permissions";
import { authorizeEdits } from "@/app/access-actions";
import { ShellIcon } from "@/components/shell-icon";
import { useStock } from "./shared-inventory";
import { drillAlerts, isDrillAlert } from "@/lib/safety-drills";
import { isOilAlert, oilAlerts } from "@/lib/oil-analysis";
import { boatDetails, boatStatus, isBoat, vesselNumber } from "@/lib/boats";
import { FleetOilTable, OilAnalysis } from "@/components/oil-analysis";
import { boatStockRecords, stockAlerts, stockRecordItem } from "@/lib/inventory-alerts";
import { captainDeliveries } from "@/lib/captain-today";
import { MyPin } from "./pin-form";
import { MyPassword } from "./my-password";
import { ToSignPage } from "./to-sign";
import { useToSign } from "./use-to-sign";
import { useBoatRequests } from "./use-boat-requests";
import { InventoryAlerts, useNewRequests } from "./inventory-alerts";
import { ShellSkeleton } from "@/components/shell-skeleton";
import { FleetDirectory } from "@/components/fleet-directory";
import { VesselOverview } from "@/components/vessel-overview";
import { CaptainDrills, CaptainMaintenance } from "@/components/captain-maintenance";
import { CaptainRecords } from "@/components/captain-records";
import { CaptainPages, CaptainToday } from "@/components/captain-today";
import { VesselOperationalWorkspace } from "@/components/vessel-operational-workspace";
import { NewRequisitionScreen } from "@/components/new-requisition-screen";
import { VesselDocuments } from "@/components/vessel-documents";
import { VesselCrew } from "@/components/vessel-crew";
import { VesselMaintenance } from "@/components/vessel-maintenance";
import { VesselMaintenanceConsole } from "@/components/vessel-maintenance-console";
import { VesselMaintenanceHub } from "@/components/vessel-maintenance-hub";
import { VesselSafetyDrills } from "@/components/vessel-safety-drills";
import { UnifiedInventory } from "@/components/unified-inventory";
import { RequestsPage } from "./requests-page";
import { SupplierDirectory } from "./suppliers";
import { HomeCards } from "./home-cards";
import { loadFleet, saveFleet, type FleetRow } from "@/app/fleet-actions";
import EngineerWorkspace from "./engineer-workspace";
import { FleetPages } from "./fleet-pages";
import { saveAttachment, openAttachment, shrinkPhoto } from "@/lib/attachments";
import { boats, status, label, engineForMeterRow, expiryDays, manilaDay, RecordItem } from "@/lib/mock";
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
  Today: "Ngayon",
  Requests: "Mga hiling",
  Settings: "Mga setting",
  Documents: "Mga dokumento",
  Crew: "Mga tauhan",
  Consumables: "Mga suplay",
  Parts: "Mga piyesa",
  "All documents": "Lahat ng dokumento",
  Inventory: "Imbentaryo",
  Maintenance: "Pagpapanatili",
  Suppliers: "Mga supplier",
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
  "Out of stock": "Ubos na",
  "Service due now": "Kailangan na ng serbisyo",
  "Due today": "Gagawin ngayon",
  "Service soon": "Malapit na ang serbisyo",
  View: "Tingnan",
  "Search boats, people or documents": "Maghanap ng bangka, tao o dokumento",
  "No results": "Walang resulta",
  "Text size": "Laki ng teksto",
  Help: "Tulong",
  "Sign out": "Mag-sign out",
  "Upload new copy": "Mag-upload ng bagong kopya",
  "I have started the renewal": "Sinimulan ko na ang pag-renew",
  "Order more": "Umorder pa",
  "Record usage": "Itala ang paggamit",
  "Enter hours": "Ilagay ang oras",
  "Plan service": "Magplano ng serbisyo",
  "Move to another boat": "Ilipat sa ibang bangka",
  "Print history": "I-print ang kasaysayan",
  "Current and past copies": "Kasalukuyan at nakaraang kopya",
  History: "Kasaysayan",
  Saved: "Na-save na",
  "No expiry": "Walang pagkapaso",
  "Expires today": "Mapapaso ngayon",
  Valid: "Balido",
  Enough: "Sapat",
  "All documents valid": "Balido lahat ng dokumento",
};
const sections = ["documents", "crew", "consumables", "parts"];
const fullDay = (locale: string) => new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });
/** Brings a form's message into view; on a phone it can start below the visible part. */
const showError = (message: HTMLElement | null) => message?.scrollIntoView({ block: "center" });
const recordDay = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" });
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sectionLabel = (section: string) =>
  section === "parts" ? "Maintenance" : section === "consumables" ? "Inventory" : title(section);
export default function Dashboard({ email }: { email: string }) {
  const access = useAccess();
  const allowed = (url: string) => mayAccess(access, url);
  const path = usePathname();
  const router = useRouter();
  const segments = path.split("/").filter(Boolean);
  const query = useSearchParams();
  const page = segments[0] || "home";
  const workSection = ({documents:"documents",crew:"crew",inventory:"consumables",maintenance:"parts"} as Record<string,string>)[page];
  const workspace = Boolean(workSection && query.get("boat"));
  const own = ownBoat(access), vesselAccount = own > 0;
  const boat = segments[0] === "boats" ? vesselNumber(segments[1]) || Number(segments[1]) : workspace ? Number(query.get("boat")) : 0;
  const section = workspace ? workSection : vesselAccount ? ({ maintenance: "parts", inventory: "consumables" } as Record<string, string>)[segments[2]] || segments[2] || "" : segments[2] === "inventory" ? "consumables" : segments[2] || "";
  // Every boat's Maintenance section is a launchpad: the bare route opens the hub, `…/pms` opens the Engine Room PMS Console and `…/drills` opens
  // the Safety Drills record book (aliases land on the hub). The section reads
  // `parts` for the assigned crew's mapped URLs and `maintenance` elsewhere.
  const maintenanceRoute = (section === "parts" || section === "maintenance") && isBoat(boat);
  const maintenanceView: "" | "hub" | "pms" | "drills" | "oil" = maintenanceRoute
    ? segments[3] === "pms"
      ? "pms"
      : segments[3] === "drills" || segments[3] === "oil"
        ? segments[3]
        : "hub"
    : "";
  // The tugboat account's own first page: Today, or one of its two side pages.
  const captainView = vesselAccount && page === "boats" && boat === own && !section ? ["about", "pages"].includes(query.get("view") || "") ? query.get("view")! : "today" : "";
  const vesselUrl = (part = "") => vesselPath(access, own, part);
  // Documents and Crew inside a vessel show the saved fleet records. The vessel's own
  // account works on them right there; fleet staff edit them in the fleet workspaces.
  const vesselRecords = page === "boats" && !segments[3] && (section === "documents" || section === "crew");
  const editsHere = workspace || vesselAccount && vesselRecords;
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [revisions, setRevisions] = useState(new Map<string, number>());
  const [loadError, setLoadError] = useState(false);
  const [ready, setReady] = useState(false);
  const [skeletonExiting, setSkeletonExiting] = useState(false);
  const [skeletonGone, setSkeletonGone] = useState(false);
  const [lang, setLang] = useState("en");
  const [large, setLarge] = useState(false);
  const sidebarCollapsed = useSidebarCollapsed();
  const workspacePopoverId = useId();
  const alertsPopoverId = useId();
  const alertsTitleId = useId();
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarToggleUsed = useRef(false);
  useEffect(() => {
    if (sidebarToggleUsed.current) sidebarToggleRef.current?.focus();
  }, [sidebarCollapsed]);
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
    let m = s.match(/^Expired (\d+) days? ago$/);
    if (m) return `Paso na ${m[1]} araw na ang nakalipas`;
    m = s.match(/^(\d+) days? left$/);
    if (m) return `${m[1]} araw na lang`;
    m = s.match(/^([\d.]+) h left$/);
    if (m) return `${m[1]} oras na lang`;
    m = s.match(/^([\d.]+) h overdue$/);
    if (m) return `Lampas na ng ${m[1]} oras`;
    m = s.match(/^Overdue by (\d+) days?$/);
    if (m) return `Lampas na ng ${m[1]} araw`;
    m = s.match(/^Due in (\d+) days?$/);
    if (m) return `Gagawin sa loob ng ${m[1]} araw`;
    return s;
  };
  const msg = (en: string, fil: string) => (lang === "fil" ? fil : en);
  useEffect(() => {
    queueMicrotask(() => {
      try {

        setLang(localStorage.getItem("sedar-language") || "en");
        setLarge(localStorage.getItem("sedar-large") === "true");
      } catch {

        setNotice("Browser storage unavailable. Display preferences last for this visit.");
      }

    });
  }, []);
  function acceptRows(rows: FleetRow[]) {
    setRevisions(new Map(rows.map(r=>[r.id,r.revision])));
    // Supplies now come from the shared inventory; the older supply rows stay in the database but are no longer used.
    setRecords(rows.map(r=>r.data).filter(r=>r.section!=="consumables")); setReady(true); setLoadError(false);
  }
  useEffect(() => {
    let active=true;
    const refresh=async()=>{try {const rows=await loadFleet(); if(active) acceptRows(rows);} catch {if(active){setLoadError(true);setNotice("Unable to load fleet data. Check your connection and reload.");}}};
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden && !action && !busy) void refresh();},10000);
    window.addEventListener("focus",refresh);
    return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  }, [action,busy,path]);
  // Once fleet data is ready the skeleton crossfades out over the incoming
  // content so the shell swap never cuts to a blank frame. Reduced motion
  // skips the fade through CSS; an error swaps the skeleton for a panel.
  useEffect(() => {
    if (!ready || loadError) return;
    const fade = window.setTimeout(() => setSkeletonExiting(true), 0);
    const gone = window.setTimeout(() => setSkeletonGone(true), 450);
    return () => { window.clearTimeout(fade); window.clearTimeout(gone); };
  }, [ready, loadError]);
  async function persist(next: RecordItem[]) {
    const changes=next.filter(r=>JSON.stringify(r)!==JSON.stringify(records.find(old=>old.id===r.id))).map(data=>({id:data.id,data,revision:revisions.get(data.id)||0}));
    if(changes.length) acceptRows(await saveFleet(changes));
  }
  useEffect(() => {
    if (ready)
      try {

        localStorage.setItem("sedar-language", lang);
        localStorage.setItem("sedar-large", String(large));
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
  }, [records, ready, lang, large]);
  useEffect(() => {
    queueMicrotask(() => {
      setFilter("All");
      setSelected(null);
    });
  }, [path]);
  const { data: stock } = useStock(mayView(access, "inventory"));
  const stockRecords = useMemo(() => stock ? boatStockRecords(stock) : [], [stock]);
  const visibleRecords = [...records, ...stockRecords, ...(ready ? [...drillAlerts(records), ...oilAlerts(records)] : [])].filter(r => maySee(access, r.boat, r.section));
  const issues = visibleRecords
    .filter((r) => status(r) !== "green")
    .sort(
      (a, b) =>
        ({ red: 0, amber: 1, green: 2 })[status(a)] -
          { red: 0, amber: 1, green: 2 }[status(b)] ||
        (a.days ?? 999) - (b.days ?? 999),
    );
  const boatIssues = (b: number) => issues.filter((r) => r.boat === b);
  const RecordWorkspace = section === "crew" ? VesselCrew : VesselDocuments;
  const current = selected
    ? records.find((r) => r.id === selected.id) || selected
    : null;
  const open = (r: RecordItem) => {
    const engine = r.section==="parts" ? engineForMeterRow(r.id) : null;
    const stockItem = stockRecordItem(r.id);
    if (isOilAlert(r.id)) { router.push(`${vesselPath(access, r.boat, "parts")}/oil`); return; }
    if (isDrillAlert(r.id)) { router.push(`${vesselPath(access, r.boat, "parts")}/drills`); return; }
    if (vesselAccount) {
      const home = vesselUrl(r.section);
      if (!allowed(home)) { setNotice("You do not have access to that workspace."); return; }
      router.push(engine ? `${home}/pms` : r.section === "documents" || r.section === "crew" ? `${home}?record=${r.id}` : stockItem ? `${home}?item=${encodeURIComponent(stockItem)}` : home);
      return;
    }
    if(stockItem){router.push(`${vesselPath(access, r.boat, r.section)}?item=${encodeURIComponent(stockItem)}`);return;}
    if(engine && mayView(access, "engine")){router.push(`/chief-engineer/pms?vessel=sedar-${r.boat}&engine=${engine}`);return;}
    const destination=`/${({consumables:"inventory",parts:"maintenance"} as Record<string,string>)[r.section] || r.section}?boat=${r.boat}&record=${r.id}`;
    if(!allowed(destination)){setSelected(r);setNotice("You do not have access to that workspace.");return;}
    router.push(destination);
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
    const modal = document.querySelector<HTMLElement>(".modal[role=dialog]");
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
  async function update(id: string, change: Partial<RecordItem>) {
    const record = records.find(r => r.id === id);
    try { if (!record || !await authorizeEdits([record.section === "crew" ? "crew-papers" : sectionKey(record.section)])) { setNotice("You have read-only access."); return; } } catch { setNotice("Unable to verify edit permission. Please try again."); return; }
    try { await persist(records.map(r=>r.id===id?{...r,...change}:r)); setNotice(t("Saved")); }
    catch {setNotice(msg("Not saved. Reload the page and try again.", "Hindi na-save. I-reload ang pahina at subukang muli."));}
  }

  /** A new copy changes a person's papers; the rest changes the record itself. */
  const editKey = (name: string) => section === "crew" && name === "Upload new copy" ? "crew-papers" as const : sectionKey(section);
  function start(a: string, r?: RecordItem) {
    if (!editsHere) return;
    if (!mayEdit(access, editKey(a))) { setNotice("You have read-only access."); return; }
    if (r) setSelected(r);
    setAction(a);
    setError("");
    setFile("");
    setUpload(null);
  }
  function selectWorkspaceRecord(record: RecordItem) {
    setSelected(record);
    const url = new URL(window.location.href);
    url.searchParams.set("record", record.id);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  function closeWorkspaceRecord() {
    setSelected(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("record");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    let draft=records;
    const setRecords=(change: (rs: RecordItem[])=>RecordItem[])=>{draft=change(draft);};
    const update=(id:string,change:Partial<RecordItem>)=>{draft=draft.map(r=>r.id===id?{...r,...change}:r);};
    const d = new FormData(e.currentTarget);
    const n = Number(d.get("quantity"));
    const note = String(d.get("note") || "");
    setBusy(true);
    try {
      const keys = [editKey(action)];
      if (action === "Log a service" && n > 0) keys.push("inventory");
      if (!await authorizeEdits(keys)) { setError("You do not have permission to make this change."); setBusy(false); return; }
    } catch { setError("Unable to verify edit permission. Please try again."); setBusy(false); return; }
    setBusy(false);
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
      if (action === "Upload new copy" && until < manilaDay()) {
        setError(msg("This date has already passed. Check the expiry date on the new certificate.", "Lumipas na ang petsang ito. Tingnan ang petsa ng pagkapaso sa bagong sertipiko."));
        return;
      }
      setBusy(true);
      let attachment: string;
      try {
        attachment = await saveAttachment(upload!, boat, section);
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
      const days = expiryDays(until);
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
          detail: `Assigned ${recordDay()}`,
          role: String(d.get("role")),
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
          history: [`Sedar ${n} · transferred ${recordDay()}`, ...current.history],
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
        if (!Number.isFinite(current.quantity) || current.quantity! < 0) {
          setError(msg("Current stock quantity is not recorded. Confirm the opening balance before recording a movement.", "Hindi nakatala ang kasalukuyang dami. Kumpirmahin muna ang panimulang balanse."));
          return;
        }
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
        if (!Number.isFinite(current.hours)) {
          setError(msg("Enter running hours before logging a service.", "Ilagay muna ang oras ng paggamit bago itala ang serbisyo."));
          return;
        }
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
                    `${recordDay()} · ${note || "Oil change"} at ${r.hours} h · used ${n} L oil`,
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
    setBusy(true);
    try { await persist(draft); }
    catch {setError(msg("Not saved. Reload the page and try again.", "Hindi na-save. I-reload ang pahina at subukang muli."));setBusy(false);return;}
    setBusy(false);
    setAction(
      action === "Upload new copy" || action === "Add a document"
        ? "Saved"
        : "",
    );
    setNotice(t("Saved"));
  }
  useEffect(() => {
    if (!mayEdit(access, sectionKey(section)) && !(section === "crew" && mayEdit(access, "crew-papers"))) queueMicrotask(() => setAction(""));
  }, [access, section]);
  const badge = (r: RecordItem) => (
    <StatusBadge status={status(r)} className="badge">
      {t(label(r))}
      {r.renewal ? " · " + msg("Renewal started", "Sinimulan ang renewal") : ""}
    </StatusBadge>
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
  const person = !vesselAccount, onTabs = tabsFor(vesselAccount).filter((tab) => mayView(access, tab.key)).map((tab) => tab.key);
  // Someone who only handles supplies signs them on the Requests page, so a second list would only repeat it.
  const suppliesOnly = person && onTabs.every((tab) => ["inventory", "requests", "suppliers"].includes(tab));
  const newRequests = useNewRequests(person && mayView(access, "requests"));
  const boatRequests = useBoatRequests(own, vesselAccount && mayAccess(access, vesselPath(access, own, "requisitions")));
  const deliveries = vesselAccount ? captainDeliveries(boatRequests, own, access) : [];
  const toSign = useToSign(true);
  const signsHere = suppliesOnly && mayView(access, "requests"), repairsOnly = toSign.rows.filter((row) => row.kind === "SJR");
  const signing = toSign.signer && (!signsHere || repairsOnly.length > 0), signRows = !signing ? [] : signsHere ? repairsOnly : toSign.rows;
  const waiting = person ? newRequests.requests.filter((row) => !signRows.some((item) => item.id === row.id)) : [];
  const alertCount = issues.length + deliveries.length + signRows.length + waiting.length;
  const linkCount = (url: string) => url === "/requests" ? newRequests.requests.length : 0;
  const linkName = (name: string, url: string) => linkCount(url) ? `${t(name)}, ${linkCount(url)} ${msg("new", "bago")}` : t(name);
  const overview = msg("Overview", "Pangkalahatan"), resources = msg("Records & resources", "Mga tala at suplay"), engineRoom = msg("Engine room", "Silid ng makina");
  // Icon, name, address and the heading it sits under. Each person sees the ones that are switched on for them.
  const nav = ((vesselAccount ? [
    ["overview", "Today", vesselUrl(), "Vessel operations"],
    ["maintenance", "Maintenance", vesselUrl("parts"), "Vessel operations"],
    ["documents", "Documents", vesselUrl("documents"), "Vessel operations"],
    ["crew", "Crew", vesselUrl("crew"), "Vessel operations"],
    ["inventory", "Inventory", vesselUrl("consumables"), "Vessel operations"],
    ["tasks", "Requests", vesselUrl("requisitions"), "Vessel operations"],
  ] : [
    ["overview", "Dashboard", "/", overview],
    ["fleet", "Fleet", "/boats", t("Fleet")],
    ["documents", "All documents", "/documents", resources],
    ["crew", "Crew", "/crew", resources],
    ["inventory", "Inventory", "/inventory", resources],
    ["tasks", "Requests", "/requests", resources],
    ["suppliers", "Suppliers", "/suppliers", resources],
    ["maintenance", "Maintenance", "/maintenance", resources],
    ["reports", "Reports", "/reports", msg("Insights", "Mga ulat")],
    ["maintenance","Console","/chief-engineer", engineRoom],
    ["clock","Daily Engine Log","/chief-engineer/monitoring", engineRoom],
    ["maintenance","PMS Console","/chief-engineer/pms", engineRoom],
    ["documents","Daily Logs History","/chief-engineer/monitoring/history", engineRoom],
    ["maintenance","PMS History: Main Engine","/chief-engineer/pms/history/main-engine", engineRoom],
    ["maintenance","PMS History: Transmission","/chief-engineer/pms/history/transmission", engineRoom],
    ["maintenance","PMS History: Generator","/chief-engineer/pms/history/generator", engineRoom],
    ["settings", "Settings", "/menu", "Workspace"],
  ]) as [string, string, string, string][]).filter(([, , url]) => allowed(url));
  /** What needs attention behind each tab, for the cards on the first page. */
  const homeCount = (url: string) => {
    const of = (...sections: string[]) => issues.filter((record) => sections.includes(record.section)).length;
    return url === "/requests" ? newRequests.requests.length : url === "/documents" ? of("documents") : url === "/crew" ? mayView(access, "crew-papers") ? of("crew") : undefined
      : url === "/inventory" ? stock ? stockAlerts(stock, manilaDay().slice(0, 7)).length : undefined : url === "/maintenance" ? of("parts", "drills", "oil") : undefined;
  };
  const navActive = (url: string) => {
    if (url === '/inventory') return path === url || path.startsWith('/inventory/items/');
    return path === url || path.startsWith(`${url}/`) && url.endsWith('/requisitions') || !!vesselAccount && path === '/chief-engineer/monitoring' && url === vesselUrl('parts') || !!vesselAccount && url === vesselUrl('parts') && path.startsWith(`${url}/`);
  };
  const isKnown = page === "chief-engineer" ||
    ["documents","crew","inventory","requests","suppliers","maintenance","reports","help"].includes(page) ||
    page === "home" ||
    (page === "boats" && (!segments[1] || boats.includes(boat))) ||
    page === "todo" ||
    path === "/sign" ||
    page === "menu";
  const list = records
    .filter((r) => r.boat === boat && r.section === section)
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
  const maintenanceWorkspace = (
    <VesselMaintenance
      key={`${boat}-parts`}
      boat={boat}
      records={records}
      selected={current?.boat === boat && current.section === "parts" ? current : null}
      lang={lang}
      modalOpen={Boolean(action)}
      t={t}
      onSelect={workspace ? selectWorkspaceRecord : open}
      onClose={closeWorkspaceRecord}
      onAction={(action, record) => {
        if (!workspace || (record.section==="parts" && engineForMeterRow(record.id))) { open(record); return; }
        selectWorkspaceRecord(record);
        start(action, record);
      }}
    />
  );
  return (
    <div className={`app sidebar-reference${ready ? " sidebar-ready" : ""}${large ? " large" : ""}${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      {!ready && loadError && (
        <div className="shell-load-error" role="alert">
          <div className="shell-load-error-card">
            <p className="eyebrow">FLEET OPERATIONS</p>
            <h1>Unable to load fleet data</h1>
            <p>Check your connection and try again.</p>
            <button type="button" className="button" onClick={() => window.location.reload()}>Retry</button>
          </div>
        </div>
      )}
      {!skeletonGone && !loadError && <ShellSkeleton exiting={skeletonExiting} />}
      <a className="skip-link" href="#main-content">
        {msg("Skip to content", "Lumaktaw sa nilalaman")}
      </a>
      <aside className="sidebar" aria-label={msg("Fleet operations sidebar", "Sidebar ng operasyon")}>
        <div className="sidebar-brand-block">
          {sidebarCollapsed ? (
            <button
              type="button"
              ref={sidebarToggleRef}
              className="sidebar-brand-expand"
              disabled={!ready}
              aria-label={msg("Expand sidebar", "Palawakin ang sidebar")}
              aria-expanded={false}
              onClick={() => {
                sidebarToggleUsed.current = true;
                setSidebarCollapsed(false);
              }}
              title={msg("Expand sidebar", "Palawakin ang sidebar")}
            >
              <Image className="sidebar-expand-logo" src="/images/sedar-logo.png" alt="" width={48} height={36} />
              <PanelLeftOpen className="sidebar-expand-icon" aria-hidden="true" size={16} strokeWidth={1.75} />
            </button>
          ) : (
            <Link href={allowed("/") ? "/" : landing(access)} className="sidebar-brand-link" aria-label="SEDAR">
              <Image src="/images/sedar-logo.png" alt="" width={48} height={36} />
              <span className="sidebar-brand-wordmark">
                <strong className="sidebar-brand-title">SEDAR</strong>
                <small className="sidebar-brand-subtitle">FLEET OPS</small>
              </span>
            </Link>
          )}
          <button
            type="button"
            ref={sidebarCollapsed ? undefined : sidebarToggleRef}
            className="sidebar-collapse-toggle"
            disabled={!ready}
            aria-label={msg("Collapse sidebar", "Paliitin ang sidebar")}
            aria-expanded={!sidebarCollapsed}
            onClick={() => {
              sidebarToggleUsed.current = true;
              setSidebarCollapsed(true);
            }}
          >
            <PanelLeftClose aria-hidden="true" size={16} strokeWidth={1.75} />
          </button>
        </div>
        <nav aria-label={msg("Main navigation", "Pangunahing nabigasyon")}>
          {signing && <div><Link className={path === "/sign" ? "active" : ""} aria-current={path === "/sign" ? "page" : undefined} href="/sign" aria-label={`${msg("To sign", "Pipirmahan")}, ${signRows.length}`} title={sidebarCollapsed ? `${msg("To sign", "Pipirmahan")}, ${signRows.length}` : undefined}><span><ShellIcon name="check" /></span><span className="sidebar-link-label">{msg("To sign", "Pipirmahan")}</span>{signRows.length > 0 && <b className="sidebar-count" aria-hidden="true">{signRows.length}</b>}</Link></div>}
          {nav.map(([icon, name, url, heading], i) => (
            <div key={url}>
              {nav[i - 1]?.[3] !== heading && <p className={url === "/boats" ? "nav-label fleet-group-heading" : "nav-label"}>{heading}</p>}
              {(url !== "/boats" || sidebarCollapsed) && <Link
                className={navActive(url) ? "active" : ""}
                aria-current={navActive(url) ? "page" : undefined}
                href={url}
                aria-label={linkName(name, url)}
                title={sidebarCollapsed ? linkName(name, url) : undefined}
              >
                <span><ShellIcon name={icon} /></span>
                <span className="sidebar-link-label">{t(name)}</span>
                {linkCount(url) > 0 && <b className="sidebar-count" aria-hidden="true">{linkCount(url)}</b>}
              </Link>}
              {url === "/boats" && (
                <div className="fleet-nav" aria-label={msg("Vessel shortcuts", "Mga shortcut ng bangka")}>
                  {boats.filter((b, index) => index < 12 || b === boat).map((b) => {
                    const tasks = boatIssues(b);
                    const vesselStatus = tasks.some((r) => status(r) === "red")
                      ? "red"
                      : tasks.length ? "amber" : "green";
                    const taskLabel = tasks.length
                      ? `${tasks.length} ${msg("outstanding tasks", "natitirang gawain")}${vesselStatus === "red" ? msg(" · Includes expired items", " · May mga pasong tala") : ""}`
                      : t("All good");
                    return (
                    <Link
                      href={vesselLanding(access, b)}
                      key={b}
                      className={boat === b ? "active" : undefined}
                      aria-current={
                        boat === b ? (section ? "location" : "page") : undefined
                      }
                    >
                      <span className="fleet-vessel-name">
                        <ShellIcon name="fleet" />
                        <span>Sedar {b}</span>
                      </span>
                      <span
                        className="fleet-status-dot"
                        data-status={vesselStatus}
                        aria-hidden="true"
                      />
                      <span className="sr-only">{taskLabel}</span>
                      <span className="fleet-tooltip" aria-hidden="true">{taskLabel}</span>
                    </Link>
                    );
                  })}
                  <Link
                    className={`fleet-view-all${path === "/boats" ? " active" : ""}`}
                    href="/boats"
                    aria-current={path === "/boats" ? "page" : undefined}
                  >
                    <span>{msg("View all vessels", "Lahat ng bangka")} ({boats.length})</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer-wrapper">
          <button
            type="button"
            className="sidebar-workspace-trigger"
            popoverTarget={workspacePopoverId}
            aria-label={msg("Workspace options", "Mga opsyon ng workspace")}
            title={sidebarCollapsed ? msg("Workspace options", "Mga opsyon ng workspace") : undefined}
          >
            <span className="sidebar-footer-avatar" aria-hidden="true">{vesselAccount ? `S${own}` : email.slice(0, 2).toUpperCase()}</span>
            <span className="sidebar-footer-copy">
              <strong>{vesselAccount ? `M/TUG Sedar ${own}` : access.name || (access.developer ? "Developer" : "Office account")}</strong>
              <small>{email}</small>
            </span>
          </button>
          <form action={signOut} className="sidebar-signout-form">
            <button type="submit" aria-label="Sign out" title="Sign out"><LogOut aria-hidden="true" size={17} strokeWidth={1.8} /></button>
          </form>
          <div id={workspacePopoverId} className="workspace-popover" popover="auto" aria-label={msg("Workspace options", "Mga opsyon ng workspace")}>
            <p>{msg("Your workspace", "Iyong workspace")}</p>
            {access.developer && <Link href="/dev">Developer dashboard</Link>}
            {allowed("/menu") && <Link href="/menu" onClick={() => document.getElementById(workspacePopoverId)?.hidePopover()}>{t("Settings")}</Link>}
            {allowed("/todo") && <Link href="/todo" onClick={() => document.getElementById(workspacePopoverId)?.hidePopover()}>{t("To do")} <span>{issues.length}</span></Link>}
            <form action={signOut} className="signout-form"><button type="submit">{t("Sign out")}</button></form>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <main
          key={path}
          id="main-content"
          tabIndex={-1}
          className={`workspace-content${page === "boats" && !boat ? " fleet-page" : ""}${path === "/chief-engineer/monitoring" ? " monitoring-page" : ""}`}
        >
          {path !== "/chief-engineer/monitoring" && !captainView && <div className={page === "boats" ? "page-context-row" : undefined}>
          {page === "boats" && <nav className="crumb page-crumb" aria-label={msg("Breadcrumb", "Breadcrumb")}>
            <ol>
              <li className="crumb-root">
                 <Link href={vesselAccount ? vesselUrl() : "/"}>{msg("Workspace", "Workspace")}</Link>
              </li>
                {boat > 0 ? <>
                   {allowed("/boats") && <li><Link href="/boats">{t("Fleet")}</Link></li>}
                   <li>
                     {section ? <Link href={vesselAccount ? vesselUrl() : vesselLanding(access, boat)}>Sedar {boat}</Link> : <span aria-current="page">Sedar {boat}</span>}
                   </li>
                    {section && <li>{section === "requisitions" && segments[3] === "new" ? <Link href={vesselPath(access, boat, "requisitions")}>{vesselAccount ? t("Requests") : "Requisitions"}</Link> : maintenanceRoute && segments[3] ? <Link href={vesselPath(access, boat, "parts")}>{t(sectionLabel(section))}</Link> : <span aria-current="page">{vesselAccount && section === "requisitions" ? t("Requests") : t(sectionLabel(section))}</span>}</li>}
                   {section === "requisitions" && segments[3] === "new" && <li><span aria-current="page">{msg("New Request", "Bagong hiling")}</span></li>}
                   {maintenanceRoute && segments[3] && <li><span aria-current="page">{vesselAccount ? segments[3] === "drills" ? msg("Safety drills", "Mga safety drill") : segments[3] === "oil" ? msg("Oil analysis", "Pagsusuri ng langis") : msg("Checklists", "Mga checklist") : segments[3] === "drills" ? "Safety Drills" : segments[3] === "oil" ? "Oil Analysis" : "PMS Console"}</span></li>}
                </> : <li><span aria-current="page">{t("Fleet")}</span></li>}
            </ol>
          </nav>}
          <div className="page-tools">
            {suppliesOnly ? <InventoryAlerts msg={msg} {...newRequests} /> : <>
            <button
              className="alert-link alert-icon"
              popoverTarget={alertsPopoverId}
              aria-label={`${msg("Alerts", "Mga abiso")} ${alertCount}`}
              title={msg("Alerts", "Mga abiso")}
              type="button"
            >
              <svg
                aria-hidden="true"
                width="23"
                height="23"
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
              {alertCount > 0 && <b aria-hidden="true">{alertCount}</b>}
            </button>
            <section
              id={alertsPopoverId}
              className="alerts-popover"
              popover="auto"
              role="dialog"
              aria-labelledby={alertsTitleId}
            >
              <div className="alerts-heading">
                <div>
                  <h2 id={alertsTitleId}>{msg("Alerts", "Mga abiso")}</h2>
                  <p>
                    {signRows.length ? msg(`${signRows.length} to sign, ${alertCount - signRows.length} other ${alertCount - signRows.length === 1 ? "task" : "tasks"}`, `${signRows.length} pipirmahan, ${alertCount - signRows.length} iba pang gawain`) : vesselAccount ? alertCount ? msg(`${alertCount} ${alertCount === 1 ? "thing" : "things"} to do`, `${alertCount} kailangang gawin`) : msg("Nothing to do right now.", "Wala kang kailangang gawin ngayon.") : alertCount
                      ? msg(
                          `${alertCount} ${alertCount === 1 ? "thing needs" : "things need"} attention`,
                          `${alertCount} kailangan ng pansin`,
                        )
                      : msg(
                          "Nothing needs your attention.",
                          "Maayos ang lahat ng bangka.",
                        )}
                  </p>
                </div>
                <button
                  className="close"
                  aria-label={msg("Close alerts", "Isara ang mga abiso")}
                  onClick={() =>
                    document.getElementById(alertsPopoverId)?.hidePopover()
                  }
                >
                  &#215;
                </button>
              </div>
              <div className="alerts-list">
                {signRows.map((row) => <button className="alert-item" key={`sign-${row.id}`} onClick={() => { document.getElementById(alertsPopoverId)?.hidePopover(); router.push("/sign"); }}>
                  <span className="alert-indicator amber" aria-hidden="true">!</span>
                  <div><strong>{row.data.materialForm?.purpose || row.data.title}</strong><p>Sedar {row.boat} · {row.kind}-{row.id}</p><StatusBadge status="Submitted">{msg("Needs your signature", "Kailangan ng pirma mo")}</StatusBadge></div><span aria-hidden="true">&#8250;</span>
                </button>)}
                {waiting.map((row) => <button className="alert-item" key={`waiting-${row.id}`} onClick={() => { document.getElementById(alertsPopoverId)?.hidePopover(); router.push("/requests"); }}>
                  <span className="alert-indicator amber" aria-hidden="true">!</span>
                  <div><strong>{row.data.materialForm?.purpose || row.data.title}</strong><p>Sedar {row.boat} · SR-{row.id}</p><StatusBadge status="Submitted">{msg("Needs an answer", "Kailangan ng sagot")}</StatusBadge></div><span aria-hidden="true">&#8250;</span>
                </button>)}
                {deliveries.map((task) => <button className="alert-item" key={task.id} onClick={() => { document.getElementById(alertsPopoverId)?.hidePopover(); router.push(task.href); }}>
                  <span className="alert-indicator amber" aria-hidden="true">!</span>
                  <div><strong>{msg(...task.name)}</strong><p>{msg(...task.why)}</p><StatusBadge status="Approved">{msg(...task.action)}</StatusBadge></div><span aria-hidden="true">&#8250;</span>
                </button>)}
                {issues.length ? (
                  issues.map((r) => (
                    <button
                      className="alert-item"
                      key={r.id}
                      onClick={() => {
                        document
                          .getElementById(alertsPopoverId)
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
                ) : !deliveries.length && !signRows.length && !waiting.length && (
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
              {allowed("/todo") && <Link
                className="alerts-footer"
                href="/todo"
                onClick={() => {
                  document.getElementById(alertsPopoverId)?.hidePopover();
                  setFilter("All");
                }}
              >
                {msg("View all tasks", "Tingnan ang lahat ng gawain")}
              </Link>}
            </section>
            </>}
          </div>
          </div>}
          {notice && (
            <div role="status" className="notice">
              {notice}
              <button aria-label="Dismiss" onClick={() => setNotice("")}>
                &#215;
              </button>
            </div>
          )}
          {!ready ? null : (
            <>
              {page === "chief-engineer" && <EngineerWorkspace />}
              {page === "inventory" && <UnifiedInventory />}
              {page === "requests" && <RequestsPage />}
              {page === "suppliers" && <SupplierDirectory key={query.get("supplier") || "all"} />}
              {path === "/maintenance/oil" && <FleetOilTable records={records} />}
              {!workspace && path !== "/maintenance/oil" && ["documents","crew","maintenance","reports","help"].includes(page) && <FleetPages page={page} records={visibleRecords} lang={lang} t={t} onOpen={open} />}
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
                  <Link className="button" href={landing(access)}>
                    {msg("Back to the dashboard", "Bumalik sa dashboard")}
                  </Link>
                </div>
              ) : null}
              {page === "boats" && !boat && (
                <FleetDirectory
                  records={visibleRecords}
                  lang={lang}
                  t={t}
                />
              )}
              {page === "home" && !allowed("/boats") && <HomeCards cards={nav.filter(([, , url]) => url !== "/" && url !== "/menu" && !url.startsWith("/chief-engineer/")).map(([icon, name, url]) => ({ icon, name: url === "/chief-engineer" ? engineRoom : t(name), url, count: homeCount(url) }))} name={access.name} date={fullDay(lang === "fil" ? "fil-PH" : "en-GB")} issues={issues.slice(0, 5)} onOpen={open} badge={badge} msg={msg} />}
              {page === "home" && allowed("/boats") && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">
                        {msg("FLEET OPERATIONS", "OPERASYON NG MGA BANGKA")}
                      </p>
                      <h1>{t("All boats")}</h1>
                      <p>
                        {msg(
                          fullDay("en-GB"),
                          fullDay("fil-PH"),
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
                  <div className="dashboard-columns">
                    <div className="boat-list panel">
                      {boats.map((b) => (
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
                                    (boatStatus(b) === "In dry dock"
                                      ? "gray"
                                      : boatStatus(b) === "On a job"
                                        ? "blue"
                                        : "")
                                  }
                                />
                                {t(boatStatus(b))}
                                <span className="location">
                                  {" "}
                                  · {boatDetails(b).location}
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
                          <Link href={allowed("/todo") ? "/todo" : vesselLanding(access, boat || 1)}>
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
              {page === "boats" && boat > 0 && boats.includes(boat) && section === "requisitions" && segments[3] === "new" && <NewRequisitionScreen boat={boat} />}
              {page === "boats" && boat > 0 && boats.includes(boat) && !workspace && !segments[3] && !maintenanceRoute && ["", "parts", "consumables", "requisitions"].includes(section) && (
                captainView === "today" ? <CaptainToday onRows={acceptRows} boat={boat} records={visibleRecords} requests={boatRequests} date={fullDay(lang === "fil" ? "fil-PH" : "en-GB")} lang={lang} setLang={setLang} />
                : captainView === "pages" ? <CaptainPages lang={lang} setLang={setLang} aboutHref={`${vesselUrl()}?view=about`} pages={nav.slice(1).filter(([, , url]) => allowed(url)).map(([icon, name, href]) => ({ icon, name: t(name), href }))}><form action={signOut}><button type="submit">{t("Sign out")}</button></form></CaptainPages>
                : <VesselOperationalWorkspace onRows={acceptRows} boat={boat} section={section} records={visibleRecords} about={captainView === "about"} />
              )}
              {page !== "inventory" && boat > 0 && boats.includes(boat) && maintenanceRoute && (
                maintenanceView === "pms" ? (
                  <VesselMaintenanceConsole key={`${boat}-pms`} boat={boat} />
                ) : maintenanceView === "oil" ? (
                  <OilAnalysis key={`${boat}-oil`} boat={boat} records={records} onPersist={persist} />
                ) : maintenanceView === "drills" ? (
                  vesselAccount ? <CaptainDrills boat={boat} records={records} onPersist={persist} /> : <VesselSafetyDrills
                    key={`${boat}-drills`}
                    boat={boat}
                    records={visibleRecords}
                    onPersist={persist}
                  />
                ) : (
                  vesselAccount ? <CaptainMaintenance boat={boat} records={visibleRecords} /> : <VesselMaintenanceHub key={`${boat}-hub`} boat={boat} records={visibleRecords} />
                )
              )}
              {page !== "inventory" && boat > 0 && boats.includes(boat) && !maintenanceRoute && (workspace || vesselRecords || !["", "documents", "crew", "parts", "consumables", "requisitions"].includes(section)) && (
                <>
                  {vesselRecords ? null : workspace ? <div className="page-heading"><h1>{t(sectionLabel(section))} - Sedar {boat}</h1><Link href={allowed(`/boats/${boat}`) ? `/boats/${boat}/${section}` : `/${page}`}>{allowed(`/boats/${boat}`) ? "Back to vessel" : "All boats"}</Link></div> : <VesselOverview boat={boat} section={section} records={records} lang={lang} t={t} />}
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
                            visibleRecords.filter(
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

                            </div>
                          ))}
                      </div>
                    </div>
                  ) : section === "consumables" ? (
                    <UnifiedInventory key={boat} boat={boat} />
                  ) : section === "parts" ? (
                    maintenanceWorkspace
                  ) : vesselAccount && (section === "documents" || section === "crew") ? (
                    <CaptainRecords
                      key={section}
                      mode={section}
                      boat={boat}
                      records={records}
                      lang={lang}
                      saving={busy}
                      onAdd={() => start(section === "crew" ? "Add a crew member" : "Add a document")}
                      onUpload={(record) => start("Upload new copy", record)}
                      onRenew={(record) => void update(record.id, { renewal: true })}
                    />
                  ) : section === "documents" || section === "crew" ? (
                    <RecordWorkspace
                      key={`${boat}-${section}`}
                      boat={boat}
                      records={records}
                      selected={current?.boat === boat && current.section === section ? current : null}
                      lang={lang}
                      modalOpen={Boolean(action)}
                      t={t}
                      onSelect={editsHere ? selectWorkspaceRecord : open}
                      onClose={closeWorkspaceRecord}
                      onAdd={() => editsHere ? start(section === "crew" ? "Add a crew member" : "Add a document") : router.push(`/${section}?boat=${boat}`)}
                      onUpload={() => editsHere ? start("Upload new copy") : current && open(current)}
                      onMove={vesselAccount ? undefined : () => workspace ? start("Move to another boat") : current && open(current)}
                      onRenew={(record) => {
                        if (editsHere) void update(record.id, { renewal: true }); else open(record);
                      }}
                      onNotice={setNotice}
                    />
                  ) : sections.includes(section) ? (
                    <div className="panel records-panel">
                      <div className="panel-title">
                        <h2>
                          {t(sectionLabel(section))} · Sedar {boat}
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
                      <div
                        className={
                          "records-layout " + (current ? "has-detail" : "")
                        }
                      >
                        <div>
                          <div className="table-head">
                            <span>
                              {t(sectionLabel(section))}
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
                                      void update(current.id, { renewal: true });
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
              {path === "/sign" && <ToSignPage {...toSign} />}
              {page === "menu" && (
                <>
                  <h1>{t("Settings")}</h1>
                  <div className="panel menu-panel">
                    <p>{email}</p>
                    <section className="settings-section" aria-labelledby="settings-title">
                      <h2 id="settings-title">{msg("Preferences", "Mga kagustuhan")}</h2>
                      <div className="settings-language-row">
                        <div>
                          <strong>{msg("Language", "Wika")}</strong>
                          <small>{msg("Choose your preferred language.", "Piliin ang iyong gustong wika.")}</small>
                        </div>
                        <div className="language settings-language" role="group" aria-label={msg("Language", "Wika")}>
                          <button
                            type="button"
                            aria-pressed={lang === "en"}
                            className={lang === "en" ? "chosen" : ""}
 onClick={() => setLang("en")}
                          >
                            ENGLISH
                          </button>
                          <button
                            type="button"
                            aria-pressed={lang === "fil"}
                            className={lang === "fil" ? "chosen" : ""}
 onClick={() => setLang("fil")}
                          >
                            FILIPINO
                          </button>
                        </div>
                      </div>
                    <button onClick={() => setLarge(!large)}>
                      {t("Text size")}{" "}
                      <strong>{t(large ? "Large" : "Standard")}</strong>
                    </button>
                    </section>
                    {access.id !== "local-demo" && <><MyPin /><MyPassword /></>}
                    {(!suppliesOnly || access.developer) && <>
                    <h2 className="settings-pages-title">{msg("More pages", "Iba pang pahina")}</h2>
                    {access.developer && <Link href="/dev">Developer dashboard</Link>}
                    {nav.slice(vesselAccount ? 2 : 0).filter(([, , url]) => !["/", "/boats", "/menu"].includes(url)).map(([i, n, u]) => (
                      <Link key={u} href={u}>
                        <span className="menu-link-label"><ShellIcon name={i} /> {t(n)}</span><span>&#8250;</span>
                      </Link>
                    ))}
                    </>}
                    {allowed("/help") && <Link href="/help">
                      {t("Help")} <span>&#8250;</span>
                    </Link>}
                    <form action={signOut} className="signout-form"><button type="submit">{t("Sign out")}</button></form>
                  </div>
                </>
              )}
            </>
          )}
        </main>
        <footer>
          SEDAR <span>&#8250;</span> Tug Services, Batangas
        </footer>
      </div>
      {vesselAccount ? <nav className="bottom-nav captain-nav" aria-label={msg("Mobile navigation", "Nabigasyon sa mobile")}>
        <Link href={vesselUrl()} aria-current={captainView === "today" ? "page" : undefined}>{t("Today")}</Link>
        <Link href={`${vesselUrl()}?view=pages`} aria-current={captainView === "pages" ? "page" : undefined}>{msg("All pages", "Lahat ng pahina")}</Link>
      </nav> : <nav className="bottom-nav" aria-label={msg("Mobile navigation", "Nabigasyon sa mobile")}>
        {[
          ...(signing ? [["check", "To sign", "/sign"]] : []),
          ["overview", "Home", "/"],
          // Without the boats, a phone goes straight to this person's first tabs. The rest are under Settings.
          ...(allowed("/boats") ? [["fleet", "Boats", "/boats"], ["tasks", "To do", "/todo"]] : nav.filter(([, , url]) => !["/", "/menu"].includes(url)).slice(0, signing ? 2 : 3).map(([icon, name, url]) => [icon, name === "All documents" ? "Documents" : name, url])),
          ["settings", "Settings", "/menu"],
        ].filter(([, , url]) => allowed(url)).map(([i, n, u]) => (
          <Link
            className={navActive(u) || (u === "/boats" && boat) ? "active" : ""}
            aria-current={navActive(u) ? "page" : u === "/boats" && boat ? "location" : undefined}
            href={u}
            key={u}
          >
            <span>
              <ShellIcon name={i} />
              {n === "To do" && <b>{issues.length}</b>}
              {u === "/sign" && signRows.length > 0 && <b>{signRows.length}</b>}
              {linkCount(u) > 0 && <b>{linkCount(u)}</b>}
            </span>
            {u === "/sign" ? msg("To sign", "Pipirmahan") : t(n)}
          </Link>
        ))}
        <form action={signOut}><button type="submit">{t("Sign out")}</button></form>
      </nav>}
      {action && (
        <div className="modal-backdrop" onClick={() => setAction("")}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            className={vesselAccount ? "modal captain-modal" : "modal"}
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
                    "The new certificate is saved. The office can see it now.",
                    "Na-save na ang bagong sertipiko. Makikita na ito ng opisina.",
                  )}
                </p>
                <button className="primary" onClick={() => setAction("")}>
                  {section === "crew" ? msg("Back to Crew", "Bumalik sa mga tauhan") : msg("Back to Documents", "Bumalik sa mga dokumento")}
                </button>
                <button
                  onClick={() => {
                    setAction("");
                    router.push(vesselAccount ? vesselUrl() : "/todo");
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
                            setError("");
                            shrinkPhoto(f).then((photo) => {
                              setUpload(photo);
                              setFile(URL.createObjectURL(photo));
                            }).catch(() => setError(msg("This photo cannot be used. Take a new one or choose another.", "Hindi magamit ang larawang ito. Kumuha ng bago o pumili ng iba.")));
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
                        />
                      </label>
                      <label>
                        {msg("Valid until", "Balido hanggang")}
                        <input
                          type="date"
                          name="until"
                          required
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
                          key={action === "Enter hours" ? current?.id : action}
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
                        action === "Enter hours" ||
                        action === "Log a service") && (
                        <label>
                          {msg("Record", "Tala")}
                          <select
                            value={current?.id || ""}
                            onChange={(e) => {
                              const record = records.find((r) => r.id === e.target.value);
                              if (record && (section === "parts" || section === "consumables")) selectWorkspaceRecord(record);
                              else setSelected(record || null);
                            }}
                          >
                            {records
                              .filter(
                                (r) =>
                                  r.boat === boat &&
                                  r.section ===
                                    (action === "Log a service" || action === "Enter hours"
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
                  <p role="alert" className="error" key={error} ref={showError}>
                    {error}
                  </p>
                )}
                <div className="form-actions">
                  <button type="button" onClick={() => setAction("")}>
                    {t("Cancel")}
                  </button>
                  <button type="submit" className="primary" disabled={busy}>
                    {busy ? msg("Saving…", "Sine-save…") : t("Save")}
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
