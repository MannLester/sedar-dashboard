import Link from "next/link";
import type { ReactNode } from "react";
import type { RecordItem } from "@/lib/mock";
import { ShellIcon } from "./shell-icon";
import styles from "./home-cards.module.css";

type Card = { icon: string; name: string; url: string; count?: number };
/** The first page of someone who does not work with the boats: one card for each tab that is switched on, and what is most urgent in them. */
export function HomeCards({ cards, name, date, issues, onOpen, badge, msg }: {
  cards: Card[]; name?: string; date: string; issues: RecordItem[]; onOpen: (record: RecordItem) => void; badge: (record: RecordItem) => ReactNode; msg: (en: string, fil: string) => string;
}) {
  return <div className={styles.home}>
    <div className="page-heading"><div><h1>{name ? msg(`Hello, ${name}`, `Kumusta, ${name}`) : msg("Dashboard", "Dashboard")}</h1><p>{date}</p></div></div>
    <ul className={styles.cards}>{cards.map((card) => <li key={card.url}><Link href={card.url} data-open={card.count ? true : undefined}>
      <ShellIcon name={card.icon} /><strong>{card.name}</strong>
      <span>{card.count === undefined ? msg("Open", "Buksan") : card.count ? msg(`${card.count} ${card.count === 1 ? "needs" : "need"} attention`, `${card.count} kailangan ng pansin`) : msg("All good", "Maayos lahat")}</span>
    </Link></li>)}</ul>
    {issues.length > 0 && <div className="panel urgent"><div className="panel-title"><h2>&#9888; {msg("Most urgent", "Pinakakailangan")}</h2><Link href="/todo">{msg("See everything", "Tingnan lahat")}</Link></div>
      {issues.map((record) => <button type="button" className="task" key={record.id} onClick={() => onOpen(record)}>{badge(record)}<div><strong>Sedar {record.boat} · {record.name}</strong><p>{record.role || record.detail}</p></div><span className="button">{msg("Open", "Buksan")}</span></button>)}
    </div>}
  </div>;
}
