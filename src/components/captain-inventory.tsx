"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { loadRequisitions, type Requisition } from "@/app/requisition-actions";
import { activityFilipino } from "@/lib/captain-today";
import { quantityProblem } from "@/lib/captain-requests";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { allocatedItems, describeStockEvent, minimumFor, reachedMinimum, stockBalance, stockHistory, stockItems, type InventoryReview, type StockItem } from "@/lib/inventory-review";
import { boatItemUrl, openRequestFor, requestItemsUrl, requestUrl } from "@/lib/linked-pages";
import { manilaDay } from "@/lib/mock";
import { mayAccess, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { Amount, BackLink, Problem, reveal, type Say } from "./captain-parts";
import { ShellIcon } from "./shell-icon";
import { useStock } from "./shared-inventory";
import { useWords } from "./use-language";
import today from "./captain-today.module.css";
import styles from "./captain-forms.module.css";

/** Onboard supplies for the tugboat's own account: what is left, record what was used, ask for more. */
export function CaptainInventory({ boat }: { boat: number }) {
  const access = useAccess();
  const say: Say = useWords();
  const shared = useStock();
  const opened = useSearchParams().get("item");
  const [search, setSearch] = useState("");
  const { use, request } = inventoryCapabilities(access, boat);
  const location = `Sedar ${boat}`, home = vesselPath(access, boat, "consumables");
  const mayAsk = request && mayAccess(access, vesselPath(access, boat, "requisitions"));
  const [requests, setRequests] = useState<Requisition[]>([]);
  useEffect(() => {
    if (!mayAsk) return;
    let active = true;
    loadRequisitions(boat).then((rows) => { if (active) setRequests(rows); }).catch(() => { /* Items simply stay requestable. */ });
    return () => { active = false; };
  }, [boat, mayAsk, opened]);

  const title = <h1>{say(["Inventory", "Imbentaryo"])}</h1>;
  if (!shared.data) return <div className={today.page}>{title}{shared.failed || shared.none
    ? <><Problem>{say(["The supplies could not be loaded.", "Hindi ma-load ang mga suplay."])}</Problem><button type="button" className={styles.secondary} onClick={() => void shared.retry()}>{say(["Try again", "Subukang muli"])}</button></>
    : <p role="status">{say(["Loading…", "Naglo-load…"])}</p>}</div>;
  const state = shared.data;
  const offline = shared.failed && <Problem>{say(["No connection. These numbers may be old.", "Walang koneksyon. Maaaring luma na ang mga bilang."])}</Problem>;
  const carried = new Set(allocatedItems(state, location));
  const mine = stockItems.filter((item) => carried.has(item.id) || minimumFor(state, item.id, location) !== undefined);

  if (opened) {
    const item = mine.find((entry) => entry.id === opened);
    return <div className={`${today.page} ${styles.narrow}`}>
      <BackLink href={home}>{say(["Back to Inventory", "Bumalik sa Imbentaryo"])}</BackLink>{offline}
      {item ? <ItemPage key={item.id} {...{ item, state, location, boat, use, say, requests, mayAsk }} actor={access.email} onUse={shared.run} />
        : <p className={styles.lead}>{say(["This item is not onboard.", "Wala sa bangka ang item na ito."])}</p>}
    </div>;
  }
  const words = search.trim().toLowerCase();
  const rows = mine.filter((item) => `${item.name} ${item.id}`.toLowerCase().includes(words)).map((item) => {
    const balance = stockBalance(state, item.id, location);
    return { item, balance, low: balance <= 0 || reachedMinimum(balance, minimumFor(state, item.id, location)), asked: openRequestFor(requests, item) };
  });
  const groups = [{ id: "low", rows: rows.filter((row) => row.low), title: say(["Running out", "Paubos na"]) }, { id: "fine", rows: rows.filter((row) => !row.low), title: say(["Onboard", "Nasa bangka"]) }];
  return <div className={today.page}>
    {title}{offline}
    {mine.length > 6 && <label className={styles.search}><span>{say(["Find an item", "Maghanap ng item"])}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
    {!rows.length && <p role="status" className={styles.lead}>{words ? say(["Nothing found. Try another word.", "Walang nahanap. Subukan ang ibang salita."]) : say(["No supplies recorded yet.", "Wala pang nakatalang suplay."])}</p>}
    {groups.map((group) => group.rows.length > 0 && <section key={group.id} className={today.tasks} data-late={group.id === "low" || undefined} data-fine={group.id === "fine" || undefined}><h2>{group.title} ({group.rows.length})</h2><ul>{group.rows.map(({ item, balance, low, asked }) => <li key={item.id}>
      <ShellIcon name="inventory" /><div><strong>{item.name}</strong><span>{balance > 0 ? say([`${balance.toLocaleString()} ${item.unit} left`, `${balance.toLocaleString()} ${item.unit} ang natitira`]) : say(["None left", "Ubos na"])}{asked && say([". Already asked for.", ". Nahiling na."])}</span></div>
      {low && mayAsk && !asked ? <Link href={requestItemsUrl(access, boat, [item.id])} aria-label={`${say(["Ask for it", "Humiling nito"])}: ${item.name}`}>{say(["Ask for it", "Humiling nito"])}</Link>
        : <Link href={boatItemUrl(access, boat, item.id)} data-quiet aria-label={`${say(use && balance > 0 ? ["Record use", "Itala ang nagamit"] : ["Look", "Tingnan"])}: ${item.name}`}>{say(use && balance > 0 ? ["Record use", "Itala ang nagamit"] : ["Look", "Tingnan"])}</Link>}
    </li>)}</ul></section>)}
  </div>;
}

function ItemPage({ item, state, location, boat, use, say, requests, mayAsk, actor, onUse }: { item: StockItem; state: InventoryReview; location: string; boat: number; use: boolean; say: Say; requests: Requisition[]; mayAsk: boolean; actor: string; onUse: ReturnType<typeof useStock>["run"] }) {
  const access = useAccess();
  const [amount, setAmount] = useState(""), [day, setDay] = useState(manilaDay()), [otherDay, setOtherDay] = useState(false), [note, setNote] = useState("");
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [saved, setSaved] = useState("");
  const balance = stockBalance(state, item.id, location), minimum = minimumFor(state, item.id, location);
  const low = balance <= 0 || reachedMinimum(balance, minimum), asked = openRequestFor(requests, item);
  const left = balance - (Number(amount) || 0);
  const history = stockHistory(state, item.id, location).slice(0, 5);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const wrong = quantityProblem(amount, item.unit);
    setSaved("");
    if (wrong) return setProblem(say(wrong));
    if (left < 0) return setProblem(say([`Only ${balance.toLocaleString()} ${item.unit} left onboard.`, `${balance.toLocaleString()} ${item.unit} na lang ang nasa bangka.`]));
    setBusy(true); setProblem("");
    try {
      await onUse({ type: "entry", item: item.id, location, details: location, incoming: 0, outgoing: Number(amount), date: day, remarks: note.trim() || "For vessel use", reference: "" });
      setSaved(say([`Saved. ${left.toLocaleString()} ${item.unit} left.`, `Na-save na. ${left.toLocaleString()} ${item.unit} ang natitira.`]));
      setAmount(""); setNote(""); setDay(manilaDay()); setOtherDay(false);
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "";
      setProblem(/stock|negative/i.test(text) ? say(["There was not enough stock on that day. Check the number and the date.", "Kulang ang stock sa araw na iyon. Tingnan ang bilang at petsa."]) : say([text || "Not saved. Try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."]));
    } finally { setBusy(false); }
  }
  const card = `${boatItemUrl(access, boat, item.id)}&card=1`;
  return <>
    <h1>{item.name}</h1>
    {saved && <p role="status" ref={reveal} className={styles.saved}>{saved}<small>{say(["The office can see it now.", "Makikita na ito ng opisina."])}</small></p>}
    <section className={styles.card}>
      <p className={styles.count} data-low={low || undefined}><strong>{balance.toLocaleString()}</strong> {item.unit} {say(["onboard", "sa bangka"])}{minimum !== undefined && <small>{say([`The least we should have is ${minimum.toLocaleString()}.`, `Hindi dapat bababa sa ${minimum.toLocaleString()}.`])}</small>}</p>
      {asked ? <><p className={styles.lead}>{say(["Already asked for.", "Nahiling na ito."])}</p><Link className={styles.secondary} href={requestUrl(access, boat, "SR", asked.id)}>{say(["See the request", "Tingnan ang hiling"])}</Link></>
        : mayAsk && <Link className={low ? styles.primary : styles.secondary} href={requestItemsUrl(access, boat, [item.id])}>{say(["Ask for more", "Humiling pa"])}</Link>}
    </section>
    {use && balance > 0 && <form className={styles.form} onSubmit={save} noValidate><section>
      <h2>{say(["Record what was used", "Itala ang nagamit"])}</h2>
      <Amount id="used" label={say([`How many ${item.unit} were used?`, `Ilang ${item.unit} ang nagamit?`])} value={amount} max={balance} say={say} onChange={(value) => { setAmount(value); setProblem(""); }} />
      <div className={styles.field}><label htmlFor="used-for">{say(["What was it for? (optional)", "Para saan? (hindi kailangan)"])}</label><input id="used-for" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} /></div>
      {otherDay ? <div className={styles.field}><label htmlFor="used-day">{say(["Which day?", "Anong araw?"])}</label><input id="used-day" type="date" max={manilaDay()} value={day} onChange={(event) => setDay(event.target.value || manilaDay())} /></div>
        : <button type="button" className={styles.link} onClick={() => setOtherDay(true)}>{say(["Used on another day?", "Ibang araw ginamit?"])}</button>}
      {Number(amount) > 0 && left >= 0 && <p className={styles.after} aria-live="polite">{say([`After this: ${left.toLocaleString()} ${item.unit} left`, `Pagkatapos nito: ${left.toLocaleString()} ${item.unit} ang matitira`])}</p>}
      <Problem>{problem}</Problem>
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save", "I-save"])}</button>
    </section></form>}
    <section><h2>{say(["Latest changes", "Mga huling pagbabago"])}</h2>
      {history.length ? <ul className={today.box}>{history.map((event) => { const { title } = describeStockEvent(event, location, item.unit); return <li key={event.id} className={today.plain}><strong>{say([title, activityFilipino(title)])}</strong><span>{event.after.remarks && event.kind !== "minimum" ? `${event.after.remarks} · ` : ""}{new Date(`${event.date}T12:00:00+08:00`).toLocaleDateString(say(["en-GB", "fil-PH"]), { day: "numeric", month: "long", year: "numeric" })}</span><small>{event.actor === actor ? say(["This boat", "Bangkang ito"]) : event.actor}</small></li>; })}</ul>
        : <p className={styles.lead}>{say(["No changes recorded yet.", "Wala pang nakatalang pagbabago."])}</p>}
    </section>
    <p className={styles.hint}>{say(["Is the count wrong? Tell the office. Only they can correct it.", "Mali ba ang bilang? Sabihin sa opisina. Sila lang ang makakapagtama."])}</p>
    <Link className={styles.link} href={card}>{say(["Open the official stock card", "Buksan ang opisyal na stock card"])}</Link>
  </>;
}
