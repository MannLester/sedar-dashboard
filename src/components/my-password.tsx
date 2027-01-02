"use client";
import { useState, type FormEvent } from "react";
import { changePassword } from "@/app/auth-actions";
import { useWords } from "./use-language";
import styles from "./pin-form.module.css";

const blank = { current: "", next: "", again: "" };
/** In Settings: someone changes their own password. */
export function MyPassword() {
  const say = useWords(), [open, setOpen] = useState(false), [saved, setSaved] = useState(false), [value, setValue] = useState(blank), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const close = () => { setOpen(false); setValue(blank); setProblem(""); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const fail = (words: [string, string]) => setProblem(say(words));
    if (!value.current) return fail(["Enter your current password.", "Ilagay ang kasalukuyang password mo."]);
    if (value.next.length < 8) return fail(["Use at least 8 characters for the new password.", "Gumamit ng hindi bababa sa 8 karakter para sa bagong password."]);
    if (value.next !== value.again) return fail(["The two new passwords are not the same. Type it again.", "Hindi magkapareho ang dalawang bagong password. I-type muli."]);
    setBusy(true); setProblem("");
    try {
      const result = await changePassword(value.current, value.next);
      if (result === "saved") { close(); setSaved(true); }
      else fail(result === "wrong" ? ["The current password is wrong. Try again.", "Mali ang kasalukuyang password. Subukang muli."] : ["Not saved. Reload the page and try again.", "Hindi na-save. I-reload ang pahina at subukang muli."]);
    } catch { fail(["Not saved. Check the connection and try again.", "Hindi na-save. Tingnan ang koneksyon at subukang muli."]); }
    finally { setBusy(false); }
  };
  const field = (key: keyof typeof blank, label: [string, string], complete: string) => <label>{say(label)}<input type="password" autoComplete={complete} maxLength={128} value={value[key]} onChange={(event) => { setValue({ ...value, [key]: event.target.value }); setProblem(""); }} /></label>;
  return <section className={styles.mine} aria-labelledby="my-password-title">
    <h2 id="my-password-title">{say(["My password", "Ang password ko"])}</h2>
    <p>{say(["Used to sign in.", "Ginagamit sa pag-sign in."])}</p>
    {saved && <p role="status" className={styles.saved}>{say(["Password changed. Other devices will ask you to sign in again.", "Napalitan ang password. Hihilingin ng ibang device na mag-sign in ka muli."])}</p>}
    {open ? <form className={styles.form} onSubmit={(event) => void save(event)} noValidate>
      {field("current", ["Current password", "Kasalukuyang password"], "current-password")}
      {field("next", ["New password, at least 8 characters", "Bagong password, hindi bababa sa 8 karakter"], "new-password")}
      {field("again", ["Type the new password again", "I-type muli ang bagong password"], "new-password")}
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      <div className={styles.buttons}><button type="submit" className={styles.primary} disabled={busy}>{busy ? say(["Saving…", "Sine-save…"]) : say(["Save", "I-save"])}</button><button type="button" className={styles.link} onClick={close}>{say(["Cancel", "Kanselahin"])}</button></div>
    </form> : <button type="button" className={styles.button} onClick={() => { setOpen(true); setSaved(false); }}>{say(["Change my password", "Palitan ang password ko"])}</button>}
  </section>;
}
