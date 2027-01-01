"use client";
import { StatusBadge } from "./status-badge";

import Link from "next/link";
import { useId } from "react";
import { useAccess } from "./access-provider";
import { mayAccess } from "@/lib/permissions";
import Image from "next/image";
import { ShellIcon } from "@/components/shell-icon";
import { VesselNavigation } from "@/components/vessel-navigation";
import { daysLeft, getVesselOperation, label, status, type RecordItem } from "@/lib/mock";
import { boatDetails } from "@/lib/boats";
import styles from "./vessel-overview.module.css";

type VesselOverviewProps = {
  boat: number;
  section?: string;
  records: RecordItem[];
  lang: string;
  t: (text: string) => string;
};

export function VesselOverview({ boat, section = "", records, lang, t }: VesselOverviewProps) {
  const access = useAccess();
  const titleId = useId();
  const msg = (en: string, fil: string) => lang === "fil" ? fil : en;
  const operation = getVesselOperation(boat), particulars = boatDetails(boat);
  const vesselRecords = records.filter((record) => record.boat === boat);
  const fuel = vesselRecords.find((record) => record.section === "consumables" && record.name === "Diesel fuel")?.quantity;
  const engineHours = vesselRecords.find((record) => record.section === "parts" && record.name === "Port main engine")?.hours;
  const crew = vesselRecords.filter((record) => record.section === "crew").length;
  const crewReviews = vesselRecords.filter((record) => record.section === "crew" && status(record) !== "green").length;
  const documents = vesselRecords.filter((record) => record.section === "documents");
  const expired = documents.filter((record) => (daysLeft(record) ?? Infinity) < 0).length;
  const soon = documents.filter((record) => (daysLeft(record) ?? Infinity) >= 0 && (daysLeft(record) ?? Infinity) <= 30).length;
  const lowStock = vesselRecords.filter((record) => record.section === "consumables" && record.quantity !== undefined && record.threshold !== undefined && record.quantity < record.threshold).length;
  const dueService = vesselRecords.filter((record) => record.section === "parts" && record.hours !== undefined && record.next !== undefined && record.next - record.hours <= 50).length;
  const attention: { section: string; label: string; count: number; records: RecordItem[] }[] = [
    { section: "documents", label: msg("Documents", "Mga dokumento"), count: expired + soon, records: documents.filter((record) => (daysLeft(record) ?? Infinity) <= 30).sort((a, b) => (a.days ?? 999) - (b.days ?? 999)) },
    { section: "crew", label: msg("Crew", "Mga tauhan"), count: crewReviews, records: vesselRecords.filter((record) => record.section === "crew" && status(record) !== "green") },
    { section: "parts", label: msg("Maintenance", "Pagpapanatili"), count: dueService, records: vesselRecords.filter((record) => record.section === "parts" && record.hours !== undefined && record.next !== undefined && record.next - record.hours <= 50) },
    { section: "consumables", label: msg("Inventory", "Imbentaryo"), count: lowStock, records: vesselRecords.filter((record) => record.section === "consumables" && record.quantity !== undefined && record.threshold !== undefined && record.quantity < record.threshold) },
  ].filter((group) => mayAccess(access, `/boats/${boat}/${group.section}`));
  const attentionCount = attention.reduce((sum, group) => sum + group.count, 0);
  const topRecord = attention.flatMap((group) => group.records)
    .sort((a, b) => (status(a) === "red" ? 0 : 1) - (status(b) === "red" ? 0 : 1))[0];
  const format = (value: number | undefined) => value === undefined
    ? "—" : value.toLocaleString(lang === "fil" ? "fil-PH" : "en-US");
  const fields = [
    ["Official no.", particulars.officialNumber],
    ["Call sign", particulars.callSign],
    ["Year built", particulars.yearBuilt],
    ["Home port", particulars.homePort],
    ["Gross tonnage", particulars.grossTonnage],
    ["Length overall", particulars.lengthOverall],
    ["Main engines", particulars.mainEngines],
    ["Bollard pull", particulars.bollardPull],
  ];
  const details = (
    <dl className={styles.specifications}>
      {fields.map(([label, value]) => (
        <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
  const metrics = [
    { id: "fuel", label: t("Fuel on board"), value: fuel, unit: "L", caption: fuel === undefined ? msg("No quantity recorded", "Walang nakatalang dami") : msg("Current recorded quantity", "Kasalukuyang nakatalang dami"), icon: "fuel" },
    { id: "hours", label: t("Main engine hours"), value: engineHours, unit: "h", caption: engineHours === undefined ? msg("No hours recorded", "Walang nakatalang oras") : msg("Port main engine", "Pangunahing makina sa kaliwa"), icon: "clock" },
    { id: "crew", label: msg("Crew assigned", "Nakatakdang tauhan"), value: crew, unit: msg("crew", "tauhan"), caption: msg("Currently assigned to this vessel", "Kasalukuyang nakatalaga sa bangkang ito"), icon: "crew" },
  ];

  return (
    <section className={styles.overview} aria-labelledby={titleId} data-vessel-overview>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>{msg("FLEET OPERATIONS · VESSEL WORKSPACE", "OPERASYON NG MGA BANGKA · WORKSPACE")}</p>
        <div className={styles.titleRow}>
          <h1 id={titleId}>M/TUG Sedar {boat}</h1>
          <StatusBadge status={operation}>{t(operation)}</StatusBadge>
        </div>
        <p className={styles.subtitle}>
          {msg(boat === 6 ? "In dry dock until 15 Dec" : "Batangas Port", boat === 6 ? "Nasa dry dock hanggang 15 Dis" : "Daungan ng Batangas")}
          <span aria-hidden="true"> · </span>{msg(particulars.type, "Tugboat sa daungan")}
          <span aria-hidden="true"> · </span>Twin Z-drive
        </p>
      </div>

      <VesselNavigation boat={boat} section={section} records={records} lang={lang} t={t} />

      {!section && <>
      <section className={styles.attention} data-vessel-attention aria-labelledby={`${titleId}-attention`}>
        <div className={styles.attentionHeading}>
          <div>
            <h2 id={`${titleId}-attention`}>{attentionCount ? t("Needs attention") : t("All good")}</h2>
            <p>{attentionCount ? msg(`${attentionCount} record${attentionCount === 1 ? " needs" : "s need"} review`, `${attentionCount} talang kailangang suriin`) : msg("No outstanding tasks for this vessel.", "Walang natitirang gawain para sa bangkang ito.")}</p>
          </div>
          {topRecord && mayAccess(access, "/todo") && <Link href="/todo" className={styles.reviewAll}>{t("See everything")} <span aria-hidden="true">›</span></Link>}
        </div>
        <div className={styles.attentionGroups}>
          {attention.map((group) => <Link
            key={group.section}
            className={styles.attentionGroup}
            href={`/boats/${boat}/${group.section}`}
            data-count={group.count}
            data-severity={group.count ? (group.records.some((record) => status(record) === "red") ? "red" : "amber") : "green"}
          >
            <span className={styles.groupIcon}><ShellIcon name={group.section === "documents" ? "documents" : group.section === "crew" ? "crew" : group.section === "parts" ? "maintenance" : "inventory"} /></span>
            <span className={styles.groupCopy}><strong>{group.label}</strong><small>{group.count ? msg(`${group.count} ${group.count === 1 ? "item needs" : "items need"} attention`, `${group.count} talang kailangang suriin`) : msg("All clear", "Maayos lahat")}</small></span>
            <span className={styles.groupCount} aria-hidden="true">{group.count}</span>
            <span className={styles.groupArrow} aria-hidden="true">›</span>
          </Link>)}
        </div>
        {topRecord && <Link href={`/boats/${boat}/${topRecord.section}?record=${topRecord.id}`} className={styles.priorityAction}>
          <span className={styles.priorityDot} data-severity={status(topRecord)} aria-hidden="true" />
          <span><strong>{topRecord.name}</strong><small>
            {topRecord.role
              ? msg("Crew record review", "Suriin ang tala ng tauhan")
              : topRecord.section === "documents"
                ? label(topRecord)
                : topRecord.section === "parts"
                  ? msg(`${format(topRecord.next && topRecord.hours !== undefined ? topRecord.next - topRecord.hours : undefined)} h remaining until service`, `${format(topRecord.next && topRecord.hours !== undefined ? topRecord.next - topRecord.hours : undefined)} oras hanggang serbisyo`)
                  : msg(`Reorder at ${format(topRecord.threshold)} ${topRecord.detail}`, `Mag-order sa ${format(topRecord.threshold)} ${topRecord.detail}`)}
          </small></span>
          <span>{t("Review")} <span aria-hidden="true">→</span></span>
        </Link>}
      </section>

      <div className={styles.profile}>
        <div className={styles.photo}>
          <Image
            src={boat % 3 === 0 ? "/images/tug-dawn.png" : boat % 2 === 0 ? "/images/tug-sunset.png" : "/images/tug.png"}
            alt={msg(`Sedar ${boat} harbor tug`, `Tugboat na Sedar ${boat}`)}
            width={1536}
            height={1024}
            sizes="(max-width: 600px) calc(100vw - 32px), (max-width: 1200px) 40vw, 400px"
          />
        </div>
        <section className={styles.desktopParticulars} aria-label={msg("Vessel particulars", "Mga detalye ng bangka")}>
          <h2>{msg("Vessel particulars", "Mga detalye ng bangka")}</h2>
          {details}
        </section>
      </div>

      <dl className={styles.metrics} aria-label={msg("Vessel operational metrics", "Mga sukatan ng operasyon ng bangka")}>
        {metrics.filter(metric => mayAccess(access, `/boats/${boat}/${metric.id === "fuel" ? "consumables" : metric.id === "hours" ? "parts" : "crew"}`)).map((metric) => (
          <div className={styles.metric} data-vessel-metric={metric.id} key={metric.id}>
            <dt>{metric.label}</dt>
            <dd>
              <strong>{format(metric.value)}</strong> <span className={styles.unit}>{metric.unit}</span>
              <span className={styles.caption}>{metric.caption}</span>
            </dd>
            <ShellIcon name={metric.icon} />
          </div>
        ))}
      </dl>

      <details className={styles.mobileParticulars}>
        <summary>{msg("Vessel particulars", "Mga detalye ng bangka")}</summary>
        {details}
      </details>
      </>}
    </section>
  );
}
