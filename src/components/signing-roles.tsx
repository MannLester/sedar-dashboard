"use client";
import { useState } from "react";
import { changeSigning, saveFullName } from "@/app/signing-actions";
import { anyOffice, anyOfficeName, boatNumbers, boxPeople, boxRole, boxSetting, personName, roleHolders, roleInUse, signingDocuments, signingWarnings, type People, type SigningChange, type SigningPerson, type SigningRole, type SigningSetup } from "@/lib/signing";
import styles from "./signing-roles.module.css";

export function SigningRoles({ initial, initialAccounts }: { initial: SigningSetup; initialAccounts: SigningPerson[] }) {
  const [setup, setSetup] = useState(initial), [accounts, setAccounts] = useState(initialAccounts);
  const [tab, setTab] = useState<"roles" | "documents">("roles"), [open, setOpen] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [saved, setSaved] = useState("");
  const people: People = Object.fromEntries(accounts.map((account) => [account.id, account])), warnings = signingWarnings(setup, people);
  const show = (id: string) => { setOpen(id); setProblem(""); setSaved(""); };
  async function save(change: SigningChange, message: string) {
    if (busy) return false;
    setBusy(true); setProblem(""); setSaved("");
    try {
      const result = await changeSigning(change);
      if (result.error !== undefined) { setProblem(result.error); return false; }
      setSetup(result.setup); setSaved(message); return true;
    } catch { setProblem("Not saved. Check the connection and try again."); return false; }
    finally { setBusy(false); }
  }
  async function add(role: SigningRole, place: string, account: SigningPerson, fullName: string) {
    if (busy) return;
    let name = account.name;
    if (!name) {
      setBusy(true); setProblem(""); setSaved("");
      let result; try { result = await saveFullName(account.id, fullName); } catch { result = { error: "Not saved. Check the connection and try again." }; }
      setBusy(false);
      if (result.error !== undefined) return setProblem(result.error);
      const given = result.name; name = given; setAccounts((all) => all.map((item) => item.id === account.id ? { ...item, name: given } : item));
    }
    if (await save({ type: "add-holder", role: role.id, place, account: account.id }, `${name} can now sign as ${role.name}.`)) setOpen("");
  }
  const feedback = <>{problem && <p role="alert" className={styles.problem}>{problem}</p>}</>;
  return <div className={styles.page}>
    <div className={styles.tabs} role="group" aria-label="Signing roles"><button type="button" aria-pressed={tab === "roles"} onClick={() => { setTab("roles"); show(""); }}>Who holds each role</button><button type="button" aria-pressed={tab === "documents"} onClick={() => { setTab("documents"); show(""); }}>Documents</button></div>
    {warnings.length > 0 && <div className={styles.warning} role="status">{warnings.map((text) => <p key={text}>{text}</p>)}</div>}
    <p role="status" className={saved ? styles.saved : "sr-only"}>{saved}</p>
    {!open && feedback}
    {tab === "roles" ? <>
      {setup.roles.map((role) => <section key={role.id} className={styles.card} aria-labelledby={`role-${role.id}`}>
        <div className={styles.about}><h2 id={`role-${role.id}`}>{role.name}</h2><p>{role.scope === "office" ? "Office role, covers all boats" : "Boat role, signs for their own boat only"}</p>
          {open === `name-${role.id}` ? <NameForm label="New name for this role" initial={role.name} button="Save name" busy={busy} onCancel={() => show("")} onSave={async (name) => { if (await save({ type: "rename-role", role: role.id, name }, "Role name saved.")) setOpen(""); }}>{feedback}</NameForm>
            : <div className={styles.links}><button type="button" aria-label={`Rename ${role.name}`} onClick={() => show(`name-${role.id}`)}>Rename</button>{!roleInUse(setup, role.id) && <button type="button" disabled={busy} aria-label={`Remove the role ${role.name}`} onClick={() => void save({ type: "remove-role", role: role.id }, `${role.name} was removed.`)}>Remove role</button>}</div>}
        </div>
        <div className={styles.places}>{role.scope === "office"
          ? <Place {...{ role, place: "all", label: "All boats", setup, people, accounts, busy, open, show, feedback, save, add }} />
          : boatNumbers.map((boat) => <Place key={boat} {...{ role, place: String(boat), label: `Sedar ${boat}`, setup, people, accounts, busy, open, show, feedback, save, add }} />)}</div>
      </section>)}
      {open === "new-role" ? <section className={styles.card}><NewRole busy={busy} onCancel={() => show("")} onSave={async (name, scope) => { if (await save({ type: "add-role", name, scope }, `${name.trim()} was added.`)) setOpen(""); }}>{feedback}</NewRole></section>
        : <button type="button" className={styles.button} onClick={() => show("new-role")}>Add a role</button>}
    </> : <>
      {signingDocuments.map((document) => <section key={document.id} className={styles.card} data-document><div className={styles.top}><h2>{document.name}</h2><p>{document.note}</p></div><ol className={styles.boxes}>
        <li><strong>1. {document.first}</strong><span>{document.firstWho}</span></li>
        {document.boxes.map((box, index) => { const any = boxSetting(setup, document.id, box.key) === anyOffice, role = boxRole(setup, document.id, box.key), held = any ? boxPeople(setup, document.id, box.key, 1, people).map(personName).join(", ") || "Nobody yet" : role?.scope === "office" ? roleHolders(setup, role, 1, people).map(personName).join(" or ") || "Nobody yet" : `The ${role?.name.toLowerCase()} of that boat`; return <li key={box.key}><label>{index + 2}. {box.label}<select value={any ? anyOffice : role?.id || ""} disabled={busy} onChange={(event) => void save({ type: "set-box", document: document.id, box: box.key, role: event.target.value }, `${box.label} was changed.`)}>{!role && !any && <option value="">Choose who signs</option>}<option value={anyOffice}>{anyOfficeName}</option>{setup.roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><span>{held}</span></li>; })}
      </ol><label className={styles.check}><input type="checkbox" checked={!!setup.onePerBox?.[document.id]} disabled={busy} onChange={(event) => void save({ type: "set-one-per-box", document: document.id, on: event.target.checked }, event.target.checked ? "Each box now needs a different person." : "One person can now sign more than one box.")} />Each box must be signed by a different person</label></section>)}
      <p>Any office account means an office account that is allowed to edit Inventory. For repair requests, accounts allowed to edit Maintenance count too. Checklists and daily engine logs are signed on the boat with the account’s PIN. A change here applies only to signatures not given yet.</p>
    </>}
  </div>;
}

type PlaceProps = { role: SigningRole; place: string; label: string; setup: SigningSetup; people: People; accounts: SigningPerson[]; busy: boolean; open: string; show: (id: string) => void; feedback: React.ReactNode; save: (change: SigningChange, message: string) => Promise<boolean>; add: (role: SigningRole, place: string, account: SigningPerson, fullName: string) => Promise<void> };
function Place({ role, place, label, setup, people, accounts, busy, open, show, feedback, save, add }: PlaceProps) {
  const [search, setSearch] = useState(""), [naming, setNaming] = useState<SigningPerson | null>(null);
  const key = `${role.id}:${place}`, held = (setup.holders[role.id]?.[place] || []).flatMap((id) => people[id] || []);
  const words = search.trim().toLowerCase(), found = accounts.filter((account) => !held.includes(account) && `${account.name} ${account.email}`.toLowerCase().includes(words));
  const toggle = () => { setSearch(""); setNaming(null); show(open === key ? "" : key); };
  return <div>
    <div className={styles.place}><strong>{label}</strong><div className={styles.people}>{held.map((account) => <span key={account.id}>{personName(account)}<button type="button" disabled={busy} aria-label={`Remove ${personName(account)} from ${role.name}, ${label}`} onClick={() => void save({ type: "remove-holder", role: role.id, place, account: account.id }, `${personName(account)} can no longer sign as ${role.name}.`)}>×</button></span>)}{!held.length && <em>Nobody yet</em>}</div>
      <button type="button" className={styles.button} aria-expanded={open === key} aria-label={`${open === key ? "Close" : "Add person"}: ${role.name}, ${label}`} onClick={toggle}>{open === key ? "Close" : "Add person"}</button></div>
    {open === key && <div className={styles.search}>{naming
      ? <NameForm label={`Full name of ${naming.email}, as printed on documents`} initial="" button="Save name and add" busy={busy} onCancel={() => { setNaming(null); show(key); }} onSave={(name) => add(role, place, naming, name)}>{feedback}</NameForm>
      : <><label>Search a name or email<input type="search" autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} /></label>{feedback}
        {found.slice(0, 5).map((account) => <button key={account.id} type="button" className={styles.result} disabled={busy} onClick={() => account.name ? void add(role, place, account, "") : setNaming(account)}><span><strong>{account.name || account.email}</strong><small>{account.name ? account.email : "No full name yet"}</small></span><b>Add</b></button>)}
        {found.length > 5 && <p>{found.length - 5} more. Type to narrow the list.</p>}
        {!found.length && <p>No other account matches. Create the account first in User permissions.</p>}</>}</div>}
  </div>;
}
function NameForm({ label, initial, button, busy, onSave, onCancel, children }: { label: string; initial: string; button: string; busy: boolean; onSave: (name: string) => Promise<void>; onCancel: () => void; children?: React.ReactNode }) {
  const [name, setName] = useState(initial);
  return <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void onSave(name); }}><label>{label}<input autoFocus autoComplete="off" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>{children}<div className={styles.links}><button type="submit" className={styles.primary} disabled={busy || !name.trim()}>{busy ? "Saving…" : button}</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div></form>;
}
function NewRole({ busy, onSave, onCancel, children }: { busy: boolean; onSave: (name: string, scope: SigningRole["scope"]) => Promise<void>; onCancel: () => void; children?: React.ReactNode }) {
  const [scope, setScope] = useState<SigningRole["scope"]>("office");
  return <div className={styles.newRole}><h2>Add a role</h2><fieldset><legend>Who does it cover?</legend><label><input type="radio" name="scope" checked={scope === "office"} onChange={() => setScope("office")} />All boats (office)</label><label><input type="radio" name="scope" checked={scope === "boat"} onChange={() => setScope("boat")} />One boat at a time</label></fieldset>
    <NameForm label="Role name" initial="" button="Add role" busy={busy} onCancel={onCancel} onSave={(name) => onSave(name, scope)}>{children}</NameForm></div>;
}
