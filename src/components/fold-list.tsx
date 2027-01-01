"use client";
import { useId, useState, type ReactNode } from "react";
import styles from "./captain-today.module.css";

/** A list that stays closed on phones until it is tapped. On a computer there is room, so it is always open. */
export function FoldList({ title, fold = true, forceOpen = false, children }: { title: string; fold?: boolean; forceOpen?: boolean; children: ReactNode }) {
  const id = useId(), [opened, setOpened] = useState(false), open = opened || forceOpen;
  if (!fold) return <section className={styles.tasks} data-fine><h2>{title}</h2><ul>{children}</ul></section>;
  return <section className={styles.tasks} data-fine data-closed={!open || undefined}>
    <h2 className={styles.wide}>{title}</h2>
    <h2 className={styles.phone}><button type="button" className={styles.fold} aria-expanded={open} aria-controls={id} onClick={() => setOpened(!open)}><span>{title}</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></button></h2>
    <ul id={id}>{children}</ul>
  </section>;
}
