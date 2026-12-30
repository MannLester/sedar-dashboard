"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Words } from "@/lib/captain-today";
import styles from "./captain-forms.module.css";

export type Say = (words: Words) => string;
/** Brings a message into view when it appears; on a phone it can start off screen. */
export const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: "center" });

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className={styles.back} href={href}><span aria-hidden="true">←</span> {children}</Link>;
}
export function Problem({ children }: { children: string }) {
  return children ? <p role="alert" key={children} ref={reveal} className={styles.error}>{children}</p> : null;
}
/** A number with large − and + buttons, so nobody has to type on a small keyboard. */
export function Amount({ id, value, onChange, label, max, say }: { id: string; value: string; onChange: (value: string) => void; label: string; max?: number; say: Say }) {
  const change = (by: number) => onChange(String(Math.max(0, Math.min(max ?? Infinity, Math.floor(Number(value) || 0) + by)) || ""));
  return <div className={styles.field}><label htmlFor={id}>{label}</label><div className={styles.amount}>
    <button type="button" onClick={() => change(-1)} aria-label={say(["One less", "Bawasan ng isa"])}>−</button>
    <input id={id} type="number" inputMode="decimal" min="0" max={max} step="any" value={value} onChange={(event) => onChange(event.target.value)} />
    <button type="button" onClick={() => change(1)} aria-label={say(["One more", "Dagdagan ng isa"])}>+</button>
  </div></div>;
}
export function Choices({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return <div className={styles.field} role="group" aria-label={label}><span>{label}</span><div className={styles.choices}>{options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}</div></div>;
}
