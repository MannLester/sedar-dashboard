"use client";

import { useEffect, useRef, useState } from "react";
import { addAccount, resetPassword, saveUserLevels, switchAccount } from "@/app/access-actions";
import { captainLevels, levelOf, mayView, tabFeatures, tabsFor, type AccessKey, type AssignedVessel, type DeveloperUser, type Level, type Levels } from "@/lib/permissions";
import { asVessel, boats, vesselId, vesselNumber } from "@/lib/boats";
import { resetPin } from "@/app/pin-actions";
import { saveFullName } from "@/app/signing-actions";
import { DeveloperShell } from "./developer-shell";
import styles from "./developer-dashboard.module.css";

const words: Record<Level | "same", string> = { same: "Same as tab", off: "Off", view: "View", edit: "Edit" };
const tabNames = (user: DeveloperUser) => tabsFor(!!user.assignedVessel).filter((tab) => mayView(user, tab.key)).map((tab) => tab.label).join(", ") || "no tabs yet";
function LevelPicker<T extends Level | "same">({ name, value, options, disabled, onChange }: { name: string; value: T; options: T[]; disabled: boolean; onChange: (value: T) => void }) {
  return <div className={styles.levels} role="group" aria-label={name}>{options.map((option) => <button type="button" key={option} data-level={option} aria-pressed={value === option} disabled={disabled} onClick={() => { if (value !== option) onChange(option); }}>{words[option]}</button>)}</div>;
}

export function DeveloperDashboard({ initialUsers }: { initialUsers: DeveloperUser[] }) {
  const [users, setUsers] = useState(initialUsers);
  const [selectedId, setSelectedId] = useState(initialUsers.find(user => !user.developer)?.id || initialUsers[0].id);
  const [query, setQuery] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newAssignment, setNewAssignment] = useState<AssignedVessel>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [addError, setAddError] = useState(""), [asking, setAsking] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const saving = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const selected = users.find(user => user.id === selectedId)!;
  const visible = users.filter(user => `${user.name || ""} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  async function save(levels: Levels, done: string, assignedVessel?: AssignedVessel) {
    if (selected.developer || saving.current) return;
    const { id, levels: previous } = selected;
    const put = (next: Partial<DeveloperUser>) => setUsers((current) => current.map((user) => user.id === id ? { ...user, ...next } : user));
    saving.current = true;
    setPending(true); setNotice("Saving…"); setError(""); put({ levels });
    try { const saved = await saveUserLevels(id, levels, assignedVessel); if (mounted.current) { put(saved); setNotice(done); } }
    catch { if (mounted.current) { put({ levels: previous }); setNotice(""); setError("Not saved. The previous settings are back. Please try again."); } }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  /** "same" makes a feature follow its tab again. */
  function choose(key: AccessKey, level: Level | "same") {
    const next = { ...selected.levels };
    if (level === "same") delete next[key]; else next[key] = level;
    void save(next, "Saved");
  }
  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const id = selected.id, typed = String(new FormData(event.currentTarget).get("name") || "");
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await saveFullName(id, typed);
      if (!mounted.current) return;
      if (result.error !== undefined) setError(result.error);
      else { const name = result.name; setUsers((current) => current.map((user) => user.id === id ? { ...user, name } : user)); setNotice("Full name saved."); }
    } catch { if (mounted.current) setError("Unable to save the full name."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function savePin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget, id = selected.id, pin = String(new FormData(form).get("pin") || "");
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await resetPin(id, pin);
      if (!mounted.current) return;
      if (result !== "saved") setError("The PIN was not saved. Use exactly 4 numbers.");
      else { form.reset(); setUsers((current) => current.map((user) => user.id === id ? { ...user, hasPin: true } : user)); setNotice("PIN saved. Tell it to the account holder."); }
    } catch { if (mounted.current) setError("Unable to save the PIN."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget, id = selected.id, password = String(new FormData(form).get("password") || "");
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      const saved = await resetPassword(id, password);
      if (!mounted.current) return;
      if (saved) { form.reset(); setNotice("New password saved. Give it to them."); } else setError("Use a password of at least 8 characters.");
    } catch { if (mounted.current) setError("The password was not saved. Please try again."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function turn(off: boolean) {
    if (saving.current) return;
    const id = selected.id;
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      const saved = await switchAccount(id, off);
      if (mounted.current) { setUsers((current) => current.map((user) => user.id === id ? { ...user, ...saved } : user)); setAsking(""); setNotice(saved.off ? "This account is off. They can no longer sign in." : "This account is on again."); }
    } catch { if (mounted.current) setError("Not saved. Please try again."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await addAccount(newEmail, newPassword, newAssignment, newName);
      if (!mounted.current) return;
      if (result.error !== undefined) setAddError(result.error);
      else { const { account } = result; setAddError(""); setUsers((current) => [account, ...current]); setSelectedId(account.id); setQuery(""); setNewName(""); setNewEmail(""); setNewPassword(""); setNotice(account.assignedVessel ? "Account added with the usual captain settings." : "Account added. Choose its tabs below."); title.current?.scrollIntoView({ block: "center" }); }
    } catch { if (mounted.current) setAddError("The account was not added. Check the connection and try again."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }

  return <DeveloperShell page="users" title="User permissions" lead="Choose the tabs each person sees on their dashboard.">
      <div className={styles.layout}>
        <section className={styles.users} aria-labelledby="users-title">
          <div className={styles.listHeading}><h2 id="users-title">Registered users <span>{users.length}</span></h2><label className="sr-only" htmlFor="user-search">Search users</label><input id="user-search" type="search" placeholder="Search by name or email" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className={styles.userList}>
            {visible.length ? visible.map(user => <button key={user.id} className={styles.user} data-off={user.off || undefined} aria-pressed={selectedId === user.id} disabled={pending} onClick={() => { setSelectedId(user.id); setNotice(""); setError(""); }}>
              <span className={styles.avatar}>{user.email.slice(0, 1).toUpperCase()}</span><span><strong>{user.name || user.email}</strong><small>{user.name && `${user.email} · `}{user.off ? "Turned off" : user.developer ? "Developer · everything" : `${user.assignedVessel ? `Boat account, Sedar ${vesselNumber(user.assignedVessel)}` : "Office"} · ${tabNames(user)}`}</small></span>
            </button>) : <div className={styles.empty}><strong>No users found</strong><p>Try a different name or email address.</p><button onClick={() => setQuery("")}>Clear search</button></div>}
          </div>
           <p className={styles.listFooter}>A new person sees nothing until you choose their tabs.</p>
           <form className={styles.register} onSubmit={(event) => void register(event)}>
             <h3>Add an account</h3>
             <label>Full name<input value={newName} onChange={(event) => setNewName(event.target.value)} required maxLength={120} autoComplete="off" /></label>
             <label>Email<input type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required maxLength={254} placeholder="crew@sedar.com" /></label>
             <label>First password, at least 8 characters<input type="text" spellCheck={false} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={8} maxLength={128} autoComplete="off" /></label>
             <label>Who is this account for?<select value={newAssignment ?? "shore"} onChange={(event) => setNewAssignment(asVessel(event.target.value))}><option value="shore">A person in the office</option>{boats.map((boat) => <option key={boat} value={vesselId(boat)}>The boat Sedar {boat}</option>)}</select></label>
             {addError && <p role="alert" className={styles.formError}>{addError}</p>}
             <button type="submit" disabled={pending}>Add account</button>
             <small>Give them the email and password. Their dashboard is ready when they sign in.</small>
           </form>
        </section>
        <section className={styles.permissions} aria-labelledby="permissions-title" aria-busy={pending}>
          <div className={styles.detailHeading}><div><p>PERMISSIONS FOR</p><h2 ref={title} id="permissions-title">{selected.name || selected.email}</h2><span>{selected.name ? `${selected.email} · ` : ""}Joined {selected.joined}</span></div><div className={styles.feedback}><span role="status">{notice}</span></div></div>
          {error && <div role="alert" className={styles.error}>{error}</div>}
          {selected.off && <div className={styles.offNote}><p className={styles.offText}><strong>This account is turned off.</strong> They cannot sign in. Their tabs and everything they signed are kept.</p><button type="button" disabled={pending} onClick={() => void turn(false)}>Turn on again</button></div>}
           {!selected.developer && <div className={styles.scopeControls}>
             <label>Who is this account for?<select value={selected.assignedVessel ?? "shore"} disabled={pending} onChange={(event) => void save(selected.levels, "Saved", asVessel(event.target.value))}><option value="shore">A person in the office</option>{boats.map((boat) => <option key={boat} value={vesselId(boat)}>The boat Sedar {boat}</option>)}</select></label>
             {selected.assignedVessel && <button className={styles.preset} disabled={pending} onClick={() => void save(captainLevels(), "The usual captain settings are saved.")}>Use the usual captain settings</button>}
           </div>}
          <section className={styles.group} aria-labelledby="tabs-title">
            <h3 id="tabs-title">Tabs on this dashboard</h3>
            <p className={styles.intro}>{selected.developer ? "This account manages the system, so everything is always on." : selected.assignedVessel ? "This account only ever sees its own boat. Changes save right away." : "Off hides the tab. View means they can look. Edit means they can also make changes. Changes save right away."}</p>
            <ul className={styles.tabs}>{tabsFor(!!selected.assignedVessel).map((tab) => {
              const features = tabFeatures(tab.key), level = levelOf(selected, tab.key), changed = features.filter((feature) => selected.levels[feature.key]);
              return <li key={tab.key} data-off={level === "off" || undefined}>
                <div className={styles.row}><span><strong>{tab.label}</strong><small>{tab.help}</small></span>
                  <LevelPicker name={tab.label} value={level} options={tab.viewOnly ? ["off", "view"] : ["off", "view", "edit"]} disabled={selected.developer || pending} onChange={(next) => choose(tab.key, next)} /></div>
                {features.length > 0 && level !== "off" && !selected.developer && <details className={styles.features} key={selected.id}>
                  <summary>Inside {tab.label}: {changed.length ? changed.map((feature) => `${feature.label} ${words[selected.levels[feature.key]!].toLowerCase()}`).join(", ") : "everything the same"}</summary>
                  {features.map((feature) => <div className={styles.row} key={feature.key}><span><strong>{feature.label}</strong><small>{feature.help}</small></span>
                    <LevelPicker name={feature.label} value={selected.levels[feature.key] || "same"} options={["same", "off", "view", "edit"]} disabled={pending} onChange={(next) => choose(feature.key, next)} /></div>)}
                </details>}
              </li>;
            })}</ul>
          </section>
          <form key={selected.id} className={styles.scopeControls} onSubmit={(event) => void saveName(event)}><label>Full name, printed on signed documents<input name="name" defaultValue={selected.name || ""} maxLength={120} autoComplete="off" required /></label><button type="submit" disabled={pending}>Save name</button></form>
          <form key={`pin-${selected.id}-${selected.hasPin}`} className={styles.scopeControls} onSubmit={(event) => void savePin(event)}><label>Signing PIN, 4 numbers {selected.hasPin ? "(already set, type a new one to replace it)" : "(not set yet)"}<input name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="4 numbers" autoComplete="off" required /></label><button type="submit" disabled={pending}>Save PIN</button></form>
          {selected.developer ? <p className={styles.explanation}>To change this account’s password, sign in with it and open Settings.</p> : <>
            <form key={`password-${selected.id}`} className={styles.scopeControls} onSubmit={(event) => void savePassword(event)}><label>Set a new password, at least 8 characters<input name="password" type="text" spellCheck={false} minLength={8} maxLength={128} autoComplete="off" required /></label><small>For someone who forgot theirs. Their devices will ask them to sign in again.</small><button type="submit" disabled={pending}>Save password</button></form>
            {!selected.off && <div className={styles.scopeControls}><strong>When someone leaves</strong>
              {asking === selected.id ? <><p>{selected.name || selected.email} will be signed out and cannot sign in again until you turn the account on.</p><div className={styles.choices}><button type="button" className={styles.danger} disabled={pending} onClick={() => void turn(true)}>Yes, turn it off</button><button type="button" className={styles.plain} disabled={pending} onClick={() => setAsking("")}>Keep it on</button></div></>
                : <button type="button" className={styles.plain} disabled={pending} onClick={() => setAsking(selected.id)}>Turn off this account</button>}</div>}
          </>}
        </section>
      </div>
  </DeveloperShell>;
}
