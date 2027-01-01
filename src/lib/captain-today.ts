import type { Requisition } from "@/app/requisition-actions";
import { stockRecordItem } from "./inventory-alerts";
import { stockItems } from "./inventory-review";
import { boatItemUrl, openRequestFor, requestItemsUrl, requestUrl } from "./linked-pages";
import { checkedCount, deliveryNeedsBoat, onForm } from "./material-request";
import { alertDrill, buildDrillBook } from "./safety-drills";
import { daysLeft, engineForMeterRow, label, manilaDay, serviceHoursLeft, status, type RecordItem } from "./mock";
import { mayAccess, mayEdit, vesselPath, type Access } from "./permissions";

/** English first, Filipino second. */
export type Words = [string, string];
export type CaptainTask = { id: string; kind: "documents" | "crew" | "drills" | "oil" | "parts" | "consumables" | "requests"; name: Words; why: Words; action: Words; href: string; late: boolean };

const engineWords: Record<string, Words> = {
  "ME-PORT": ["Port main engine", "Makina sa kaliwa (port)"], "ME-STBD": ["Starboard main engine", "Makina sa kanan (starboard)"],
  "AUX-1": ["Generator 1", "Generator 1"], "AUX-2": ["Generator 2", "Generator 2"], "AUX-3": ["Generator 3", "Generator 3"],
};
export const engineName = (engineId: string): Words => engineWords[engineId] || ["Engine", "Makina"];
const same = (text: string): Words => [text, text];
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Why a record needs attention, in one plain line. */
export function recordReason(record: RecordItem, day = manilaDay()): Words {
  if (record.issues?.length && record.section === "oil") return ["The result needs action", "May kailangang gawin sa resulta"];
  if (record.issues?.length) return [`${record.issues.length} ${record.issues.length === 1 ? "problem" : "problems"} to fix`, `${record.issues.length} problemang aayusin`];
  const left = daysLeft(record, day);
  if (left !== undefined && (record.section === "drills" || record.section === "oil"))
    return left < 0 ? [`${days(-left)} late`, `${-left} araw nang huli`] : left === 0 ? ["Due today", "Gagawin ngayon"] : [`Due in ${days(left)}`, `Gagawin sa loob ng ${left} araw`];
  if (left !== undefined)
    return left < 0 ? [`Expired ${days(-left)} ago`, `${-left} araw nang paso`] : left === 0 ? ["Expires today", "Mapapaso ngayon"] : [`Expires in ${days(left)}`, `Mapapaso sa loob ng ${left} araw`];
  const hours = serviceHoursLeft(record);
  if (hours !== undefined)
    return hours < 0 ? [`Service is ${(-hours).toLocaleString()} hours late`, `Huli na ng ${(-hours).toLocaleString()} oras ang serbisyo`] : hours === 0 ? ["Service is due now", "Kailangan na ng serbisyo"] : [`Service due in ${hours.toLocaleString()} hours`, `Serbisyo sa loob ng ${hours.toLocaleString()} oras`];
  return same(label(record, day));
}

/** One quiet reminder while some drills have never been recorded, instead of a line for each. */
export function drillsToStart(records: RecordItem[], boat: number, access: Access): CaptainTask[] {
  const left = mayEdit(access, "vessel-maintenance") ? buildDrillBook(records.filter((record) => record.boat === boat)).filter((entry) => !entry.logged).length : 0;
  return left ? [{ id: "drills-to-start", kind: "drills", late: false, name: ["Safety drills", "Mga safety drill"], why: [`${left} ${left === 1 ? "drill has" : "drills have"} no date recorded yet`, `${left} drill ang wala pang nakatalang petsa`], action: ["Record drills", "Itala ang mga drill"], href: `${vesselPath(access, boat, "parts")}/drills` }] : [];
}
/** Requests the captain has to act on: sent back by the office, or approved and waiting to be checked, for the Today page and the bell. */
export function captainDeliveries(requests: Requisition[], boat: number, access: Access): CaptainTask[] {
  if (!mayEdit(access, "vessel-requisitions")) return [];
  const back = requests.filter((row) => row.boat === boat && row.status === "Pending Approval" && onForm(row) && row.data.returned).map((row): CaptainTask => ({
    id: `request-${row.id}`, kind: "requests", late: false, name: same(row.data.materialForm?.purpose || row.data.title), why: [`Sent back: ${row.data.returned!.note}`, `Ibinalik: ${row.data.returned!.note}`],
    href: requestUrl(access, boat, row.kind, row.id), action: ["Fix request", "Itama ang hiling"],
  }));
  return [...back, ...requests.filter((row) => row.boat === boat && deliveryNeedsBoat(row)).map((row): CaptainTask => {
    const total = row.data.items?.length || 0, checked = checkedCount(row), answered = Object.values(row.data.delivery?.items || {}).some((item) => item.past?.length || item.reply);
    const why: Words = answered ? ["The office answered your problem.", "Sumagot na ang opisina sa problema."] : checked ? [`${checked} of ${total} items checked`, `${checked} sa ${total} item ang nasuri`] : ["Approved. Check the items when they arrive.", "Aprubado na. Suriin ang mga item pagdating."];
    return { id: `request-${row.id}`, kind: "requests", late: false, name: same(row.data.materialForm!.purpose), why, href: requestUrl(access, boat, "SR", row.id), action: ["Check delivery", "Suriin ang dumating"] };
  })];
}

/** What the captain has to do, one plain line and one button each. A button only offers what this account may do. */
export function captainTasks(records: RecordItem[], boat: number, access: Access, requests: Requisition[] = [], day = manilaDay()): CaptainTask[] {
  const look: Words = ["Look", "Tingnan"], page = (section: string) => vesselPath(access, boat, section);
  const deliveries = captainDeliveries(requests, boat, access);
  const order = { documents: 0, crew: 0, drills: 1, oil: 1, parts: 2, consumables: 3, requests: 4 };
  const tasks = records.filter((record) => record.boat === boat && record.section in order && status(record, day) !== "green").map((record) => {
    const kind = record.section as CaptainTask["kind"], late = status(record, day) === "red";
    const task = { id: record.id, kind, name: same(record.name), why: recordReason(record, day), late };
    if (kind === "documents" || kind === "crew") {
      const edits = mayEdit(access, kind === "crew" ? "vessel-crew" : "vessel-documents");
      const why: Words = record.renewal ? [`${task.why[0]}. Renewal started.`, `${task.why[1]}. Sinimulan na ang renewal.`] : task.why;
      const name: Words = kind === "crew" ? [`${record.name}: crew papers`, `${record.name}: papeles`] : task.name;
      return { ...task, name, why, action: !edits ? look : record.renewal ? ["Upload new copy", "I-upload ang bago"] as Words : ["Renew", "I-renew"] as Words, href: `${page(kind)}?record=${encodeURIComponent(record.id)}` };
    }
    const works = mayEdit(access, "vessel-maintenance");
    if (kind === "drills") return { ...task, action: works ? ["Record drill", "Itala ang drill"] as Words : look, href: `${page("parts")}/drills${works ? `?log=${encodeURIComponent(alertDrill(record.id))}` : ""}` };
    if (kind === "oil") return { ...task, action: works ? record.issues ? look : ["Record sample", "Itala ang sample"] as Words : look, href: `${page("parts")}/oil${works && !record.issues ? "?test=new" : ""}` };
    if (kind === "parts") {
      // A checklist opens only once its service is due; before that there is nothing to fill in.
      const engine = engineForMeterRow(record.id), due = works && (serviceHoursLeft(record) ?? 1) <= 0;
      return { ...task, name: engine ? engineName(engine) : task.name, action: due ? ["Do checklist", "Gawin ang checklist"] as Words : look, href: engine ? `${page("parts")}/pms?${new URLSearchParams({ engine, ...(due ? { start: "1" } : {}) })}` : page("parts") };
    }
    const id = stockRecordItem(record.id) || "", item = stockItems.find((entry) => entry.id === id), left = record.quantity || 0;
    const asked = item && openRequestFor(requests, item);
    const why: Words = left > 0 ? [`Only ${left.toLocaleString()} ${record.detail} left`, `${left.toLocaleString()} ${record.detail} na lang`] : ["None left onboard", "Ubos na"];
    if (asked) return { ...task, why: [`${why[0]}. Already asked for.`, `${why[1]}. Nahiling na.`] as Words, action: ["See request", "Tingnan ang hiling"] as Words, href: requestUrl(access, boat, "SR", asked.id) };
    return { ...task, why, ...(mayEdit(access, "vessel-requisitions") ? { action: ["Ask for it", "Humiling nito"] as Words, href: requestItemsUrl(access, boat, [id]) } : { action: look, href: boatItemUrl(access, boat, id) }) };
  }).map((task, index) => ({ task, index })).sort((a, b) => Number(b.task.late) - Number(a.task.late) || order[a.task.kind] - order[b.task.kind] ||
    urgency(records, a.task.id, day) - urgency(records, b.task.id, day) || a.index - b.index).map(({ task }) => task);
  return [...tasks.filter((task) => task.late), ...deliveries, ...tasks.filter((task) => !task.late)];
}
function urgency(records: RecordItem[], id: string, day: string) {
  const record = records.find((row) => row.id === id)!;
  return daysLeft(record, day) ?? serviceHoursLeft(record) ?? record.quantity ?? 0;
}

/** The jobs a captain starts without being told to, limited to what this account may do. */
export function captainJobs(access: Access, boat: number): { id: string; icon: string; label: Words; href: string }[] {
  const page = (section: string) => vesselPath(access, boat, section), can = (section: string, key: Parameters<typeof mayEdit>[1]) => mayAccess(access, page(section)) && mayEdit(access, key);
  const requests = can("requisitions", "vessel-requisitions");
  return [
    ...(can("consumables", "vessel-inventory") ? [{ id: "use", icon: "inventory", label: ["Record supplies used", "Itala ang nagamit na suplay"] as Words, href: page("consumables") }] : []),
    ...(requests ? [{ id: "ask", icon: "tasks", label: ["Ask for supplies", "Humiling ng suplay"] as Words, href: `${page("requisitions")}/new?type=SR` },
      { id: "repair", icon: "maintenance", label: ["Ask for a repair", "Humiling ng pagkumpuni"] as Words, href: `${page("requisitions")}/new?type=SJR` }] : []),
    ...(can("parts", "vessel-maintenance") ? [{ id: "drill", icon: "shield", label: ["Record a drill", "Itala ang isang drill"] as Words, href: `${page("parts")}/drills` }] : []),
  ];
}

const activityWords: Record<string, string> = {
  "Maintenance checklist signed": "Napirmahan ang checklist", "Daily engine log signed": "Napirmahan ang araw-araw na engine log", "Safety drill recorded": "Naitala ang safety drill",
  "Job started": "Nagsimula ang trabaho", "Job finished": "Natapos ang trabaho", "Job planned": "Nagplano ng trabaho", "Job cancelled": "Kinansela ang trabaho",
  "Oil sample recorded": "Naitala ang sample ng langis", "Oil result recorded": "Naitala ang resulta ng langis", "Oil test updated": "Binago ang pagsusuri ng langis",
  "Document added": "Nagdagdag ng dokumento", "Crew member added": "Nagdagdag ng tauhan", "New copy uploaded": "Na-upload ang bagong kopya", "Renewal started": "Sinimulan ang renewal",
  "Material request sent": "Naipadala ang hiling na suplay", "Repair request sent": "Naipadala ang hiling na pagkumpuni", "Office received the request": "Natanggap ng opisina ang hiling",
  "Request sent back": "Ibinalik ang hiling", "Request corrected and sent again": "Itinama at ipinadala muli ang hiling", "Request verified": "Na-verify ang hiling", "Delivery problem reported": "Iniulat ang problema sa dumating", "Office answered a delivery problem": "Sumagot ang opisina sa problema", "Request approved": "Naaprubahan ang hiling", "Repair completed": "Tapos na ang pagkumpuni", "Items arrived onboard": "Dumating na ang mga suplay", "Count corrected": "Itinama ang bilang",
};
export const activityFilipino = (text: string) => activityWords[text] || text.replace(/^Used /, "Gumamit ng ").replace(/^Received /, "Natanggap ang ");
