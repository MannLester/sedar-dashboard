"use client";
import Link from "next/link";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { boatItemUrl, requestItemsUrl, suppliesOnboard, taskSupplies } from "@/lib/linked-pages";
import { mayAccess, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { useStock } from "./shared-inventory";
import styles from "./task-supplies.module.css";

/** Under a checklist task that uses filters or oil: how many are onboard, and where to record or request them. */
export function TaskSupplies({ task, boat }: { task: string; boat: number }) {
  const access = useAccess();
  const supplies = taskSupplies(task);
  const visible = !!supplies && mayAccess(access, vesselPath(access, boat, "consumables"));
  const { data } = useStock(visible);
  if (!visible || !data) return null;
  const { use, request } = inventoryCapabilities(access, boat);
  const onboard = suppliesOnboard(data, task, boat);
  return <div className={styles.supplies}>
    <strong>{onboard.length ? "In onboard inventory" : `No ${supplies.label} in onboard inventory`}</strong>
    {onboard.map(({ item, balance, low }) => <p key={item.id}>
      <span>{item.name}: <b data-low={low || undefined}>{balance > 0 ? `${balance.toLocaleString()} ${item.unit}${low ? " left (low)" : ""}` : "none left"}</b></span>
      {balance > 0 && <Link href={boatItemUrl(access, boat, item.id)}>{use ? "Record use" : "View stock"}</Link>}
      {request && low && <Link href={requestItemsUrl(access, boat, [item.id])}>Request</Link>}
    </p>)}
    {onboard.length > 0 && <small>Check that the part number fits this engine.</small>}
  </div>;
}
