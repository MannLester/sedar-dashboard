"use client";

import { useEffect, useRef, useState } from "react";
import { registerVesselAccount, saveUserPermissions } from "@/app/access-actions";
import { mayEdit, permissionGroups, tugboatCrewPreset, type AssignedVessel, type TabKey, type Permission, type DeveloperUser } from "@/lib/permissions";
import { asVessel, boats, vesselId, vesselNumber } from "@/lib/boats";
import { resetPin } from "@/app/pin-actions";
import { saveFullName } from "@/app/signing-actions";
import { DeveloperShell } from "./developer-shell";
import styles from "./developer-dashboard.module.css";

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
  const mounted = useRef(true);
  const saving = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const selected = users.find(user => user.id === selectedId)!;
  const visible = users.filter(user => `${user.name || ""} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  const effectiveEdits = (key: TabKey) => selected.assignedVessel
    ? mayEdit(selected, key)
    :
    (selected.developer || !key.startsWith("vessel-") ||
      (selected.permissions.fleet.allowAccess && selected.permissions[key].allowAccess)) &&
    (key === "vessel-requisitions"
      ? mayEdit(selected, "vessel-maintenance") || mayEdit(selected, "vessel-inventory")
      : mayEdit(selected, key));

  async function toggle(tab: TabKey, field: keyof Permission) {
    if (selected.developer || saving.current) return;
    const id = selected.id;
    const previous = selected.permissions[tab];
    const next = { ...previous, [field]: !previous[field] };
    if (!next.allowAccess) next.allowEdits = false;
    const change = (permission: Permission) => setUsers(current => current.map(user => user.id === id
      ? { ...user, permissions: { ...user.permissions, [tab]: permission } } : user));
    saving.current = true;
    setPending(true); setNotice("Saving permissions…"); setError(""); change(next);
    try { await saveUserPermissions(id, { ...selected.permissions, [tab]: next }); if (mounted.current) setNotice("Permissions saved"); }
    catch { if (mounted.current) { change(previous); setNotice(""); setError("Unable to save permissions. Your previous settings have been restored. Please try again."); } }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function saveAssignment(assignedVessel: AssignedVessel) {
    if (selected.developer || saving.current) return;
    const previous = selected;
    saving.current = true; setPending(true); setError("");
    try {
      await saveUserPermissions(selected.id, selected.permissions, assignedVessel);
      if (mounted.current) { setUsers((current) => current.map((user) => user.id === previous.id ? { ...user, assignedVessel } : user)); setNotice("Account scope saved."); }
    } catch { if (mounted.current) setError("Unable to save account scope."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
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
  async function applyPreset() {
    if (selected.developer || saving.current || !selected.assignedVessel) return;
    const previous = selected.permissions;
    const preset = tugboatCrewPreset();
    saving.current = true; setPending(true); setError("");
    setUsers((current) => current.map((user) => user.id === selected.id ? { ...user, permissions: preset } : user));
    try { await saveUserPermissions(selected.id, preset, selected.assignedVessel); if (mounted.current) setNotice("Tugboat Crew preset saved."); }
    catch { if (mounted.current) { setUsers((current) => current.map((user) => user.id === selected.id ? { ...user, permissions: previous } : user)); setError("Unable to apply preset."); } }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }
  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true; setPending(true); setError("");
    try {
      const account = await registerVesselAccount(newEmail, newPassword, newAssignment, newName);
      if (mounted.current) { setUsers((current) => [account, ...current]); setSelectedId(account.id); setQuery(""); setNewName(""); setNewEmail(""); setNewPassword(""); setNotice("Account registered with database permissions."); }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Unable to register account."); }
    finally { saving.current = false; if (mounted.current) setPending(false); }
  }

  return <DeveloperShell page="users" title="User permissions" lead="Choose who can view and make changes in your workspace.">
      <div className={styles.layout}>
        <section className={styles.users} aria-labelledby="users-title">
          <div className={styles.listHeading}><h2 id="users-title">Registered users <span>{users.length}</span></h2><label className="sr-only" htmlFor="user-search">Search users</label><input id="user-search" type="search" placeholder="Search by name or email" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className={styles.userList}>
            {visible.length ? visible.map(user => <button key={user.id} className={styles.user} aria-pressed={selectedId === user.id} disabled={pending} onClick={() => { setSelectedId(user.id); setNotice(""); setError(""); }}>
              <span className={styles.avatar}>{user.email.slice(0, 1).toUpperCase()}</span><span><strong>{user.name || user.email}</strong><small>{user.name && `${user.email} · `}{user.developer ? "Developer" : user.assignedVessel ? `Vessel Account · M/TUG Sedar ${vesselNumber(user.assignedVessel)}` : "Shore / Fleet-Wide"} · Joined {user.joined}</small></span>
            </button>) : <div className={styles.empty}><strong>No users found</strong><p>Try a different name or email address.</p><button onClick={() => setQuery("")}>Clear search</button></div>}
          </div>
           <p className={styles.listFooter}>New members start with read-only access.</p>
           <form className={styles.register} onSubmit={(event) => void register(event)}>
             <h3>Register account</h3>
             <label>Full name<input value={newName} onChange={(event) => setNewName(event.target.value)} required maxLength={120} autoComplete="off" /></label>
             <label>Email<input type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required maxLength={254} placeholder="crew@sedar.com" /></label>
             <label>Initial password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" /></label>
             <label>Account Type / Assigned Vessel<select value={newAssignment ?? "shore"} onChange={(event) => setNewAssignment(asVessel(event.target.value))}><option value="shore">Shore / Fleet-Wide</option>{boats.map((boat) => <option key={boat} value={vesselId(boat)}>Vessel Account — M/TUG Sedar {boat}</option>)}</select></label>
             <button type="submit" disabled={pending}>Register Account</button>
           </form>
        </section>
        <section className={styles.permissions} aria-labelledby="permissions-title" aria-busy={pending}>
          <div className={styles.detailHeading}><div><p>PERMISSIONS FOR</p><h2 id="permissions-title">{selected.email}</h2><span>{selected.developer ? "Developer · Full access" : "Member"}</span></div><div className={styles.feedback}><span role="status">{notice}</span></div></div>
          {error && <div role="alert" className={styles.error}>{error}</div>}
          <form key={selected.id} className={styles.scopeControls} onSubmit={(event) => void saveName(event)}><label>Full name, printed on signed documents<input name="name" defaultValue={selected.name || ""} maxLength={120} autoComplete="off" required /></label><button type="submit" disabled={pending}>Save name</button></form>
          <form key={`pin-${selected.id}-${selected.hasPin}`} className={styles.scopeControls} onSubmit={(event) => void savePin(event)}><label>Signing PIN, 4 numbers {selected.hasPin ? "(already set, type a new one to replace it)" : "(not set yet)"}<input name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="4 numbers" autoComplete="off" required /></label><button type="submit" disabled={pending}>Save PIN</button></form>
           {!selected.developer && <div className={styles.scopeControls}>
             <label>Account Type / Assigned Vessel<select value={selected.assignedVessel ?? "shore"} disabled={pending} onChange={(event) => void saveAssignment(asVessel(event.target.value))}><option value="shore">Shore / Fleet-Wide</option>{boats.map((boat) => <option key={boat} value={vesselId(boat)}>Vessel Account — M/TUG Sedar {boat}</option>)}</select></label>
             {selected.assignedVessel && <button className={styles.preset} disabled={pending} onClick={() => void applyPreset()}>Apply Tugboat Crew Preset</button>}
           </div>}
           <p className={styles.explanation}>{selected.developer ? "Developer permissions are always enabled." : selected.assignedVessel ? "Vessel accounts can only access their assigned vessel. Each vessel module's edit switch is saved independently; turning access off also turns edits off." : "Allow Access makes a tab visible. Vessel edit access is inherited from matching fleet-wide permissions. Turning access off also turns edits off."}</p>
          {permissionGroups.map(group => <section className={styles.group} key={group.name} aria-label={group.name}>
            <h3>{group.name}</h3>
            <div className={styles.columns}><span>Tab</span><span>Allow Access</span><span>Allow Edits</span></div>
            {group.tabs.map(([key, label]) => <div className={styles.row} key={key}>
               <span><strong>{label}</strong><small>{!selected.developer && !selected.permissions[key].allowAccess ? "Hidden" : effectiveEdits(key) ? key.startsWith("vessel-") && !selected.assignedVessel ? "Can view and edit · inherited" : "Can view and edit" : "Read-only"}</small></span>
               {(["allowAccess", "allowEdits"] as const).map(field => <button key={field} type="button" role="switch" aria-checked={field === "allowEdits" ? effectiveEdits(key) : selected.developer || selected.permissions[key].allowAccess} aria-label={`${group.name}: ${label} — ${field === "allowAccess" ? "Allow Access" : "Allow Edits"}`} title={field === "allowEdits" && key.startsWith("vessel-") && !selected.assignedVessel ? "Inherited from matching fleet-wide edit permission" : selected.developer ? "Developer permissions are always enabled" : undefined} disabled={selected.developer || pending || (field === "allowEdits" && key.startsWith("vessel-") && !selected.assignedVessel) || (field === "allowEdits" && !selected.permissions[key].allowAccess)} className={styles.toggle} onClick={() => toggle(key, field)}><span /></button>)}
            </div>)}
          </section>)}
           <p className={styles.note}>Assigned vessel accounts are limited to their own boat, regardless of fleet-wide toggles. Fleet-wide members retain the existing inherited vessel edit controls.</p>
        </section>
      </div>
  </DeveloperShell>;
}
