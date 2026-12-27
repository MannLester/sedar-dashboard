"use client";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { loadMaterialInbox, type Requisition } from "@/app/requisition-actions";
import { inventoryChangeEvent, inventoryStorageKey, requestsChangeEvent, stockAlerts, type StockAlert } from "@/lib/inventory-alerts";
import { initialInventory } from "@/lib/inventory-review";
import { materialRequestStatus } from "@/lib/material-request";
import { ShellIcon } from "./shell-icon";
import { StatusBadge } from "./status-badge";

const month = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }).slice(0, 7);

type NewRequests = { requests: Requisition[]; failed: boolean };
/** Boat requests the Inventory Manager has not received yet. Shared by the bell and the Requests link. */
export function useNewRequests(enabled: boolean): NewRequests {
  const [requests, setRequests] = useState<Requisition[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      loadMaterialInbox().then((rows) => { if (active) { setRequests(rows.filter((row) => materialRequestStatus(row) === "Submitted")); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    };
    check();
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    window.addEventListener(requestsChangeEvent, check);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", check); window.removeEventListener(requestsChangeEvent, check); };
  }, [enabled]);
  return { requests, failed };
}

/** The Inventory Manager's bell: requests waiting to be received and stock that reached its minimum. */
export function InventoryAlerts({ msg, requests, failed }: { msg: (en: string, fil: string) => string } & NewRequests) {
  const router = useRouter();
  const popoverId = useId();
  const titleId = useId();
  const [stock, setStock] = useState<StockAlert[]>([]);
  useEffect(() => {
    const read = () => {
      try { const raw = localStorage.getItem(inventoryStorageKey); setStock(stockAlerts(raw ? JSON.parse(raw) : initialInventory, month())); } catch { setStock([]); }
    };
    queueMicrotask(read);
    window.addEventListener("storage", read);
    window.addEventListener(inventoryChangeEvent, read);
    return () => { window.removeEventListener("storage", read); window.removeEventListener(inventoryChangeEvent, read); };
  }, []);
  const count = requests.length + stock.length;
  const close = () => document.getElementById(popoverId)?.hidePopover();
  const go = (url: string) => { close(); router.push(url); };
  return <>
    <button className="alert-link alert-icon" popoverTarget={popoverId} aria-label={`${msg("Alerts", "Mga abiso")} ${count}`} title={msg("Alerts", "Mga abiso")} type="button"><ShellIcon name="bell" />{count > 0 && <b aria-hidden="true">{count}</b>}</button>
    <section id={popoverId} className="alerts-popover" popover="auto" role="dialog" aria-labelledby={titleId}>
      <div className="alerts-heading"><div><h2 id={titleId}>{msg("Alerts", "Mga abiso")}</h2><p>{count ? msg(`${requests.length} new ${requests.length === 1 ? "request" : "requests"}, ${stock.length} low on stock`, `${requests.length} bagong kahilingan, ${stock.length} mababang suplay`) : failed ? msg("Requests could not be checked.", "Hindi masuri ang mga kahilingan.") : msg("Nothing needs your attention.", "Walang kailangang gawin.")}</p></div><button className="close" type="button" aria-label={msg("Close alerts", "Isara ang mga abiso")} onClick={close}>&#215;</button></div>
      <div className="alerts-list">
        {failed && count > 0 && <p role="status" style={{ padding: "12px 18px", fontSize: 13 }}>{msg("Requests could not be checked. Trying again shortly.", "Hindi masuri ang mga kahilingan. Susubukan muli.")}</p>}
        {requests.map((row) => <button type="button" className="alert-item" key={`request-${row.id}`} onClick={() => go("/inventory?tab=requests")}>
          <span className="alert-indicator amber" aria-hidden="true">!</span>
          <div><strong>{row.data.materialForm?.purpose || row.data.title}</strong><p>Sedar {row.boat} · SR-{row.id}</p><StatusBadge status="Submitted">{msg("New request", "Bagong kahilingan")}</StatusBadge></div><span aria-hidden="true">&#8250;</span>
        </button>)}
        {stock.map((alert) => <button type="button" className="alert-item" key={alert.id} onClick={() => go(`/inventory/items/${encodeURIComponent(alert.item)}`)}>
          <span className={`alert-indicator ${alert.status === "Out of stock" ? "red" : "amber"}`} aria-hidden="true">!</span>
          <div><strong>{alert.name}</strong><p>{alert.location} · {alert.balance} {alert.unit}</p><StatusBadge status={alert.status} /></div><span aria-hidden="true">&#8250;</span>
        </button>)}
        {!count && !failed && <div className="alerts-empty"><span aria-hidden="true">&#10003;</span><strong>{msg("All good", "Maayos lahat")}</strong><p>{msg("No new requests and no low stock.", "Walang bagong kahilingan at mababang suplay.")}</p></div>}
      </div>
    </section>
  </>;
}
