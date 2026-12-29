"use client";
import Link from "next/link";
import { inventoryCapabilities } from "@/lib/inventory-access";
import { boatItemUrl, requestItemsUrl, suppliesOnboard, taskSupplies } from "@/lib/linked-pages";
import { mayAccess, vesselPath } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import { useStock } from "./shared-inventory";
import { useWords } from "./use-language";
import styles from "./task-supplies.module.css";

/** Under a checklist task that uses filters or oil: how many are onboard, and where to record or request them. */
export function TaskSupplies({ task, boat }: { task: string; boat: number }) {
  const access = useAccess();
  const say = useWords();
  const supplies = taskSupplies(task);
  const visible = !!supplies && mayAccess(access, vesselPath(access, boat, "consumables"));
  const { data } = useStock(visible);
  if (!visible || !data) return null;
  const { use, request } = inventoryCapabilities(access, boat);
  const onboard = suppliesOnboard(data, task, boat);
  return <div className={styles.supplies}>
    <strong>{say(onboard.length ? ["Onboard now", "Nasa bangka ngayon"] : [`No ${supplies.label} in the onboard list`, `Walang ${supplies.labelFilipino} sa listahan ng bangka`])}</strong>
    {onboard.map(({ item, balance, low }) => <p key={item.id}>
      <span>{item.name}: <b data-low={low || undefined}>{balance > 0 ? `${balance.toLocaleString()} ${item.unit}${low ? say([" left (low)", " na lang"]) : ""}` : say(["none left", "ubos na"])}</b></span>
      {balance > 0 && <Link href={boatItemUrl(access, boat, item.id)}>{say(use ? ["Record use", "Itala ang nagamit"] : ["View stock", "Tingnan ang stock"])}</Link>}
      {request && low && <Link href={requestItemsUrl(access, boat, [item.id])}>{say(["Ask for it", "Humiling nito"])}</Link>}
    </p>)}
    {onboard.length > 0 && <small>{say(["Check that the part number fits this engine.", "Tiyaking tugma ang part number sa makinang ito."])}</small>}
  </div>;
}
