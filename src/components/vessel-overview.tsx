"use client";

import { useId } from "react";
import { useAccess } from "./access-provider";
import { mayAccess } from "@/lib/permissions";
import Image from "next/image";
import { ShellIcon } from "@/components/shell-icon";
import { VesselNavigation } from "@/components/vessel-navigation";
import { getVesselOperation, sampleVesselParticulars as particulars, type RecordItem } from "@/lib/mock";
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
  const operation = getVesselOperation(boat);
  const vesselRecords = records.filter((record) => record.boat === boat);
  const fuel = vesselRecords.find((record) => record.section === "consumables" && record.name === "Diesel fuel")?.quantity;
  const engineHours = vesselRecords.find((record) => record.section === "parts" && record.name === "Port main engine")?.hours;
  const crew = vesselRecords.filter((record) => record.section === "crew").length;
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
          <span className={`badge ${styles.operation}`} data-operation={operation}>{t(operation)}</span>
        </div>
        <p className={styles.subtitle}>
          {msg(boat === 6 ? "In dry dock until 15 Dec" : "Batangas Port", boat === 6 ? "Nasa dry dock hanggang 15 Dis" : "Daungan ng Batangas")}
          <span aria-hidden="true"> · </span>{msg(particulars.type, "Tugboat sa daungan")}
          <span aria-hidden="true"> · </span>Twin Z-drive
        </p>
      </div>

      <VesselNavigation boat={boat} section={section} records={records} lang={lang} t={t} />

      {!section && <>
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
