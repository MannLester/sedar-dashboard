"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { signOut } from "@/app/auth-actions";
import { saveUserPermissions } from "@/app/access-actions";
import { mayEdit, permissionGroups, type TabKey, type Permission, type DeveloperUser } from "@/lib/permissions";
import styles from "./developer-dashboard.module.css";

export function DeveloperDashboard({ initialUsers }: { initialUsers: DeveloperUser[] }) {
  const [users, setUsers] = useState(initialUsers);
  const [selectedId, setSelectedId] = useState(initialUsers.find(user => !user.developer)?.id || initialUsers[0].id);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const mounted = useRef(true);
  const saving = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const selected = users.find(user => user.id === selectedId)!;
  const visible = users.filter(user => user.email.toLowerCase().includes(query.trim().toLowerCase()));
  const effectiveEdits = (key: TabKey) =>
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

  return <div className={styles.shell}>
    <aside className={styles.sidebar}>
      <Link href="/boats" className={styles.brand}><Image src="/images/sedar-logo.png" width={40} height={40} alt="" /><strong>SEDAR</strong></Link>
      <p>DEVELOPER WORKSPACE</p>
      <Link href="/dev" aria-current="page" className={styles.active}>User permissions</Link>
      <Link href="/boats">Back to fleet <span aria-hidden="true">↗</span></Link>
      <div className={styles.account}><strong>Developer</strong><small>devgods@admin.com</small><form action={signOut}><button>Sign out</button></form></div>
    </aside>
    <main className={styles.main}>
      <div className={styles.heading}><div><p>WORKSPACE ADMINISTRATION</p><h1>User permissions</h1><span>Choose who can view and make changes in your workspace.</span></div><span className={styles.badge}>Developer access</span></div>
      <div className={styles.layout}>
        <section className={styles.users} aria-labelledby="users-title">
          <div className={styles.listHeading}><h2 id="users-title">Registered users <span>{users.length}</span></h2><label className="sr-only" htmlFor="user-search">Search users</label><input id="user-search" type="search" placeholder="Search by email" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className={styles.userList}>
            {visible.length ? visible.map(user => <button key={user.id} className={styles.user} aria-pressed={selectedId === user.id} disabled={pending} onClick={() => { setSelectedId(user.id); setNotice(""); setError(""); }}>
              <span className={styles.avatar}>{user.email.slice(0, 1).toUpperCase()}</span><span><strong>{user.email}</strong><small>{user.developer ? "Developer" : "Member"} · Joined {user.joined}</small></span>
            </button>) : <div className={styles.empty}><strong>No users found</strong><p>Try a different email address.</p><button onClick={() => setQuery("")}>Clear search</button></div>}
          </div>
          <p className={styles.listFooter}>New members start with read-only access.</p>
        </section>
        <section className={styles.permissions} aria-labelledby="permissions-title" aria-busy={pending}>
          <div className={styles.detailHeading}><div><p>PERMISSIONS FOR</p><h2 id="permissions-title">{selected.email}</h2><span>{selected.developer ? "Developer · Full access" : "Member"}</span></div><div className={styles.feedback}><span role="status">{notice}</span></div></div>
          {error && <div role="alert" className={styles.error}>{error}</div>}
           <p className={styles.explanation}>{selected.developer ? "Developer access is always enabled and cannot be changed here. Your vessel edit switches show effective access, not separate settings." : "Allow Access makes a tab visible. Vessel edit access is inherited from the matching Sidebar destination: Maintenance for SJR, Inventory for SR. Turning access off also turns edits off."}</p>
          {permissionGroups.map(group => <section className={styles.group} key={group.name} aria-label={group.name}>
            <h3>{group.name}</h3>
            <div className={styles.columns}><span>Tab</span><span>Allow Access</span><span>Allow Edits</span></div>
            {group.tabs.map(([key, label]) => <div className={styles.row} key={key}>
               <span><strong>{label}</strong><small>{!selected.developer && !selected.permissions[key].allowAccess ? "Hidden" : key === "vessel-requisitions" ? `${mayEdit(selected, "vessel-maintenance") ? "SJR editing" : "SJR read-only"} · ${mayEdit(selected, "vessel-inventory") ? "SR editing" : "SR read-only"}` : effectiveEdits(key) ? key.startsWith("vessel-") ? "Can view and edit · inherited" : "Can view and edit" : "Read-only"}</small></span>
               {(["allowAccess", "allowEdits"] as const).map(field => <button key={field} type="button" role="switch" aria-checked={field === "allowEdits" ? effectiveEdits(key) : selected.developer || selected.permissions[key].allowAccess} aria-label={`${group.name}: ${label} — ${field === "allowAccess" ? "Allow Access" : "Allow Edits"}`} title={field === "allowEdits" && key.startsWith("vessel-") ? key === "vessel-requisitions" ? "Inherited from Maintenance (SJR) and Inventory (SR) edit permissions" : "Inherited from the matching Sidebar destination edit permission" : selected.developer ? "Developer permissions are always enabled" : undefined} disabled={selected.developer || pending || (field === "allowEdits" && key.startsWith("vessel-")) || (field === "allowEdits" && !selected.permissions[key].allowAccess)} className={styles.toggle} onClick={() => toggle(key, field)}><span /></button>)}
            </div>)}
          </section>)}
           <p className={styles.note}>Vessel permissions apply to every boat and require Fleet access. Vessel edit switches are indicators: change the matching Sidebar destination above to grant member edits. Developer permissions are fixed. Sign-out is always available.</p>
        </section>
      </div>
    </main>
  </div>;
}
