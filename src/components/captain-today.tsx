"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Requisition } from "@/app/requisition-actions";
import { activityFilipino, captainJobs, captainTasks, drillsToStart, engineName, type CaptainTask, type Words } from "@/lib/captain-today";
import { engineForMeterRow, type RecordItem } from "@/lib/mock";
import { requestsChanged } from "@/lib/inventory-alerts";
import { vesselPath } from "@/lib/permissions";
import { engineRows } from "@/lib/vessel-activity";
import { useAccess } from "./access-provider";
import type { FleetRow } from "@/app/fleet-actions";
import { BoatJobs } from "./boat-jobs";
import { MyPin } from "./pin-form";
import { FoldList } from "./fold-list";
import { ShellIcon } from "./shell-icon";
import { activityLink, activityTime, useVesselActivity } from "./vessel-activity";
import styles from "./captain-today.module.css";

type Language = { lang: string; setLang: (lang: string) => void };
const icons = { documents: "documents", crew: "crew", drills: "shield", oil: "maintenance", parts: "maintenance", consumables: "inventory", requests: "tasks" };

export function LanguageChoice({ lang, setLang }: Language) {
  return <div className={styles.language} role="group" aria-label="Language / Wika">
    <button type="button" aria-pressed={lang !== "fil"} onClick={() => setLang("en")}>English</button>
    <button type="button" aria-pressed={lang === "fil"} onClick={() => setLang("fil")}>Filipino</button>
  </div>;
}

/** The first page a tugboat's own account sees: what is late, what is next, and the everyday jobs. */
export function CaptainToday({ boat, records, requests, date, lang, setLang, onRows }: Language & { boat: number; records: RecordItem[]; requests: Requisition[]; date: string; onRows: (rows: FleetRow[]) => void }) {
  const access = useAccess();
  const say = ([en, fil]: Words) => lang === "fil" ? fil : en;
  // Coming back to this page should show a request that was just sent.
  useEffect(() => { requestsChanged(); }, []);
  const tasks = useMemo(() => [...captainTasks(records, boat, access, requests), ...drillsToStart(records, boat, access)], [records, boat, access, requests]);
  const late = tasks.filter((task) => task.late), deliveries = tasks.filter((task) => task.kind === "requests"), soon = tasks.filter((task) => !task.late && task.kind !== "requests");
  const jobs = captainJobs(access, boat);
  const engines = engineRows(records, boat);
  const { events, problem } = useVesselActivity(boat);
  return <div className={styles.page}>
    <div className={styles.header}>
      <div><p>M/TUG Sedar {boat} · {date}</p><h1>{say(["What do I need to do today?", "Ano ang gagawin ko ngayon?"])}</h1></div>
      <LanguageChoice lang={lang} setLang={setLang} />
    </div>
    <div className={styles.columns}>
      <div className={styles.main}>
        <BoatJobs boat={boat} records={records} onRows={onRows} say={say} />
        {!tasks.length && <p className={styles.clear}><ShellIcon name="check" />{say(["Nothing to do right now. All records are up to date.", "Wala kang kailangang gawin ngayon. Maayos ang lahat ng tala."])}</p>}
        {late.length > 0 && <TaskList title={say(late.some((task) => task.kind === "consumables") ? [`Do these first (${late.length})`, `Unahin ang mga ito (${late.length})`] : [`Late: do these first (${late.length})`, `Huli na: unahin ang mga ito (${late.length})`])} tasks={late} say={say} late />}
        {deliveries.length > 0 && <TaskList title={say([`Requests to act on (${deliveries.length})`, `Mga hiling na may gagawin ka (${deliveries.length})`])} tasks={deliveries} say={say} />}
        {soon.length > 0 && <FoldList title={say([`Coming up (${soon.length})`, `Malapit na (${soon.length})`])} fold={late.length > 0}>{soon.map((task) => <TaskRow key={task.id} task={task} say={say} />)}</FoldList>}
      </div>
      <aside className={styles.side}>
        {jobs.length > 0 && <section><h2>{say(["I want to…", "Gusto kong…"])}</h2><div className={styles.jobs}>{jobs.map((job) => <Link key={job.id} href={job.href}><ShellIcon name={job.icon} /><span>{say(job.label)}</span></Link>)}</div></section>}
        {engines.length > 0 && <section><h2>{say(["Engine hours", "Oras ng makina"])}</h2><dl className={styles.box}>{engines.map((engine) => <div key={engine.id}><dt>{say(engineName(engineForMeterRow(engine.id)!))}</dt><dd>{engine.hours === undefined ? say(["Not recorded", "Hindi nakatala"]) : engine.hours.toLocaleString()}</dd></div>)}</dl></section>}
        <section><h2>{say(["Already done", "Tapos na"])}</h2>
          {problem && <p role="status">{say([problem, "Hindi ma-load ang lahat ng tapos na."])}</p>}
          {!events ? !problem && <p role="status">{say(["Loading…", "Naglo-load…"])}</p> : events.length ? <ul className={styles.box}>{events.slice(0, 4).map((event) => <li key={event.id}><Link href={activityLink(access, boat, event)}><strong>{say([event.text, activityFilipino(event.text)])}</strong><span>{event.subject}</span><small>{activityTime(event.at, lang)}</small></Link></li>)}</ul> : !problem && <p>{say(["Nothing recorded yet.", "Wala pang naitala."])}</p>}
        </section>
        <Link className={styles.about} href={`${vesselPath(access, boat)}?view=about`}>{say(["About this boat", "Tungkol sa bangkang ito"])}</Link>
      </aside>
    </div>
  </div>;
}

/** Phones show the first three late tasks and say how many more there are; a hidden late task must never look like none. */
function TaskList({ title, tasks, say, late }: { title: string; tasks: CaptainTask[]; say: (words: Words) => string; late?: boolean }) {
  const [all, setAll] = useState(false), long = !!late && tasks.length > 4;
  return <section className={styles.tasks} data-late={late || undefined} data-short={long && !all || undefined}><h2>{title}</h2><ul>{tasks.map((task) => <TaskRow key={task.id} task={task} say={say} />)}</ul>
    {long && <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll(!all)}>{say(all ? ["Show fewer", "Bawasan ang nakikita"] : [`Show all ${tasks.length}`, `Ipakita ang lahat ng ${tasks.length}`])}</button>}
  </section>;
}
function TaskRow({ task, say }: { task: CaptainTask; say: (words: Words) => string }) {
  return <li><ShellIcon name={icons[task.kind]} /><div><strong>{say(task.name)}</strong><span>{say(task.why)}</span></div>
    <Link href={task.href} aria-label={`${say(task.action)}: ${say(task.name)}`}>{say(task.action)}</Link></li>;
}

/** Phones show two large buttons instead of a crowded bar, so every page is listed here. */
export function CaptainPages({ pages, lang, setLang, aboutHref, children }: Language & { pages: { icon: string; name: string; href: string }[]; aboutHref: string; children: ReactNode }) {
  const say = ([en, fil]: Words) => lang === "fil" ? fil : en;
  return <div className={`${styles.page} ${styles.pages}`}>
    <h1>{say(["All pages", "Lahat ng pahina"])}</h1>
    <nav aria-label={say(["All pages", "Lahat ng pahina"])}>{pages.map((page) => <Link key={page.href} href={page.href}><ShellIcon name={page.icon} /><span>{page.name}</span></Link>)}<Link href={aboutHref}><ShellIcon name="fleet" /><span>{say(["About this boat", "Tungkol sa bangkang ito"])}</span></Link></nav>
    <h2>{say(["Language", "Wika"])}</h2>
    <LanguageChoice lang={lang} setLang={setLang} />
    <MyPin />
    {children}
  </div>;
}
