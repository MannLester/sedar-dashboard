"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadVesselActivity } from "@/app/activity-actions";
import { requestUrl } from "@/lib/linked-pages";
import { vesselPath } from "@/lib/permissions";
import type { VesselActivity as Activity } from "@/lib/vessel-activity";
import { useAccess } from "./access-provider";
import styles from "./vessel-operational-workspace.module.css";

const when = (at: string) => {
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const date = new Date(at), time = date.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
  if (day(date) === day(new Date())) return `Today, ${time}`;
  if (day(date) === day(new Date(Date.now() - 86400000))) return `Yesterday, ${time}`;
  return date.toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" });
};

export function VesselActivity({ boat }: { boat: number }) {
  const access = useAccess();
  const [events, setEvents] = useState<Activity[] | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      loadVesselActivity(boat).then((result) => { if (active) { setEvents(result.events); setProblem(result.partial ? "Some activity could not be loaded." : ""); } })
        .catch(() => { if (active) setProblem("Recent activity could not be loaded."); });
    };
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [boat]);
  const link = (event: Activity) => {
    const request = event.section === "requisitions" && /^(SR|SJR)-(\d+)-/.exec(event.id);
    return request ? requestUrl(access, boat, request[1], request[2]) : page(event);
  };
  const page = (event: Activity) => event.section === "drills" ? `${vesselPath(access, boat, "parts")}/drills` : event.section === "parts" ? `${vesselPath(access, boat, "parts")}${boat === 1 ? "/pms" : ""}` : vesselPath(access, boat, event.section);
  return <section className={styles.card} aria-labelledby="vessel-activity"><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>VESSEL TIMELINE</p><h2 id="vessel-activity">Recent Vessel Activity</h2></div></div>
    {problem && <p role="status">{problem}</p>}
    {!events ? !problem && <p role="status">Loading activity…</p> : events.length ? <ul className={styles.feed}>{events.map((event) => <li key={event.id}>
      <span className={styles.feedDot} aria-hidden="true" /><Link href={link(event)} className={styles.feedText}><strong>{event.text}</strong><span>{event.subject}{event.by ? ` · ${event.by}` : ""}</span></Link><small>{when(event.at)}</small>
    </li>)}</ul> : !problem && <p>Nothing recorded yet. Signed checklists, drills, uploads, requests and stock used will appear here.</p>}
  </section>;
}
