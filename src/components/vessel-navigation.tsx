"use client";

import { useAccess } from "./access-provider";
import { mayAccess } from "@/lib/permissions";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { ShellIcon } from "@/components/shell-icon";
import { status, type RecordItem } from "@/lib/mock";
import styles from "./vessel-navigation.module.css";

const destinations = [
  { section: "", label: "Overview", icon: "overview" },
  { section: "documents", label: "Documents", icon: "documents" },
  { section: "crew", label: "Crew", icon: "crew" },
  { section: "parts", label: "Maintenance", icon: "maintenance" },
  { section: "consumables", label: "Inventory", icon: "inventory" },
];

export function VesselNavigation({
  boat, section, records, lang, t,
}: {
  boat: number;
  section: string;
  records: RecordItem[];
  lang: string;
  t: (text: string) => string;
}) {
  const access = useAccess();
  const msg = (en: string, fil: string) => lang === "fil" ? fil : en;
  const navigationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const navigation = navigationRef.current;
    const active = navigation?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!navigation || !active) return;
    const viewport = navigation.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    if (tab.left < viewport.left) navigation.scrollLeft -= viewport.left - tab.left;
    else if (tab.right > viewport.right) navigation.scrollLeft += tab.right - viewport.right;
  }, [section]);
  return (
    <nav ref={navigationRef} className={styles.navigation} aria-label={msg("Vessel sections", "Mga seksyon ng bangka")} data-vessel-navigation>
      {destinations.filter(item => mayAccess(access, `/boats/${boat}${item.section ? `/${item.section}` : ""}`)).map((item) => {
        const entries = records.filter((record) => record.boat === boat && record.section === item.section);
        const issues = entries.filter((record) => status(record) !== "green");
        const severity = issues.some((record) => status(record) === "red") ? "red" : issues.length ? "amber" : "green";
        const description = item.section === "parts"
          ? msg("Equipment and servicing", "Mga kagamitan at serbisyo")
          : item.section === "consumables"
            ? msg("Consumables and spare parts", "Mga suplay at ekstrang piyesa")
            : undefined;
        const attentionLabel = item.section
          ? issues.length
            ? msg(`${issues.length} ${issues.length === 1 ? "needs" : "need"} attention`, `${issues.length} kailangan ng pansin`)
            : msg("All clear", "Maayos lahat")
          : msg("Vessel summary", "Buod ng bangka");
        return (
          <Link
            className={styles.link}
            href={`/boats/${boat}${item.section ? `/${item.section}` : ""}`}
            aria-current={section === item.section ? "page" : undefined}
            title={[description, attentionLabel].filter(Boolean).join(" · ")}
            key={item.label}
          >
            <span className={styles.label}>
              <ShellIcon name={item.icon} />
              <span>{item.section ? t(item.label) : msg("Overview", "Pangkalahatan")}</span>
              {item.section && <span className={styles.count}>{entries.length}</span>}
              {issues.length > 0 && <span className={styles.dot} data-severity={severity} aria-hidden="true" />}
            </span>
            <span className="sr-only"> · {attentionLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
