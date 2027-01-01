"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { changePin, loadSigner, setUpSigner, type Signer } from "@/app/pin-actions";
import type { PinCheck } from "@/lib/pin-store";
import { useWords } from "./use-language";
import styles from "./pin-form.module.css";

type Words = [string, string];
/** What to tell someone whose PIN was not accepted. */
export const pinProblem = (check: Extract<PinCheck, { ok: false }>): Words => check.reason === "locked" ? ["Too many wrong tries. Wait 5 minutes, then try again.", "Masyadong maraming maling subok. Maghintay ng 5 minuto at subukang muli."]
  : check.reason === "none" ? ["This account has no PIN yet. Reload the page to make one.", "Wala pang PIN ang account na ito. I-reload ang pahina para gumawa."] : ["Wrong PIN. Try again.", "Mali ang PIN. Subukang muli."];
export const pinOffline: Words = ["The PIN could not be checked. Check the connection and try again.", "Hindi masuri ang PIN. Tingnan ang koneksyon at subukang muli."];

/** The signed-in account's printed name and whether it has a PIN. */
export function useSigner() {
  const [signer, setSigner] = useState<Signer | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadSigner().then((value) => { if (active) setSigner(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return { signer, failed, setSigner };
}
function PinInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label>{label}<input className={styles.pin} type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={value} onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 4))} /></label>;
}
/** Makes the first PIN (and the printed name, if it is missing), or changes the PIN of an account that has one. */
export function PinForm({ signer, change, onSaved, children }: { signer: Signer; change?: boolean; onSaved: (signer: Signer) => void; children?: ReactNode }) {
  const say = useWords();
  const [name, setName] = useState(""), [current, setCurrent] = useState(""), [pin, setPin] = useState(""), [again, setAgain] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const asksPin = change || !signer.hasPin, asksName = !signer.name && !change;
  const save = async (event: FormEvent) => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    const fail = (words: Words) => setProblem(say(words));
    if (asksName && !name.trim()) return fail(["Enter your full name.", "Ilagay ang buong pangalan mo."]);
    if (change && current.length !== 4) return fail(["Enter your current 4-number PIN.", "Ilagay ang kasalukuyang 4 na numerong PIN."]);
    if (asksPin && pin.length !== 4) return fail(["Choose 4 numbers for your PIN.", "Pumili ng 4 na numero para sa PIN mo."]);
    if (asksPin && pin !== again) { setAgain(""); return fail(["The two PINs are not the same. Type it again.", "Hindi magkapareho ang dalawang PIN. I-type muli."]); }
    setBusy(true); setProblem("");
    try {
      const result = change ? await changePin(current, pin) : await setUpSigner(name, pin);
      if (result === "saved") onSaved({ name: signer.name || name.trim(), hasPin: true });
      else if (result === "wrong" || result === "locked") { setCurrent(""); fail(pinProblem({ ok: false, reason: result })); }
      else fail(["Not saved. Reload the page and try again.", "Hindi na-save. I-reload ang pahina at subukang muli."]);
    } catch { fail(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."]); }
    finally { setBusy(false); }
  };
  return <form className={styles.form} onSubmit={(event) => void save(event)} noValidate>
    {asksName && <label>{say(["Your full name, as printed on documents", "Buong pangalan mo, gaya ng ipi-print sa mga dokumento"])}<input autoComplete="name" maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setProblem(""); }} /></label>}
    {change && <PinInput label={say(["Current PIN", "Kasalukuyang PIN"])} value={current} onChange={(value) => { setCurrent(value); setProblem(""); }} />}
    {asksPin && <><PinInput label={change ? say(["New PIN, 4 numbers", "Bagong PIN, 4 na numero"]) : say(["Choose a PIN, 4 numbers", "Pumili ng PIN, 4 na numero"])} value={pin} onChange={(value) => { setPin(value); setProblem(""); }} />
      <PinInput label={say(["Type it again", "I-type muli"])} value={again} onChange={(value) => { setAgain(value); setProblem(""); }} /></>}
    {problem && <p role="alert" className={styles.problem}>{problem}</p>}
    <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save", "I-save"])}</button>{children}</div>
  </form>;
}
/** In Settings: makes or changes the PIN used to sign checklists and engine logs. */
export function MyPin() {
  const say = useWords(), { signer, setSigner } = useSigner(), [open, setOpen] = useState(false), [saved, setSaved] = useState(false);
  if (!signer) return null;
  return <section className={styles.mine} aria-labelledby="my-pin-title">
    <h2 id="my-pin-title">{say(["My signing PIN", "Ang PIN ko sa pagpirma"])}</h2>
    <p>{say(["Used to sign checklists and daily engine logs.", "Ginagamit sa pagpirma ng mga checklist at daily engine log."])}</p>
    {saved && <p role="status" className={styles.saved}>{say(["PIN saved.", "Na-save ang PIN."])}</p>}
    {open ? <PinForm signer={signer} change={signer.hasPin} onSaved={(value) => { setSigner(value); setOpen(false); setSaved(true); }}><button type="button" className={styles.link} onClick={() => setOpen(false)}>{say(["Cancel", "Kanselahin"])}</button></PinForm>
      : <button type="button" className={styles.button} onClick={() => { setOpen(true); setSaved(false); }}>{signer.hasPin ? say(["Change my PIN", "Palitan ang PIN ko"]) : say(["Make my PIN", "Gumawa ng PIN"])}</button>}
  </section>;
}
