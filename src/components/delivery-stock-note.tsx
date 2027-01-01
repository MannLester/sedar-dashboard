import type { Requisition } from "@/app/requisition-actions";
import { stockItemFor } from "@/lib/delivery-stock";
import styles from "./unified-inventory.module.css";

/** What a finished request did to the stock, and a way to update it when that did not happen by itself. */
export function DeliveryStockNote({ row, busy, onUpdate }: { row: Requisition; busy?: boolean; onUpdate?: () => Promise<void> }) {
  const stock = row.data.stock, items = row.data.items || [];
  if (row.status !== "Completed" || !stock) return null;
  return <section className={styles.delivery} aria-label="Stock update"><h3>Stock</h3>{stock.state === "done"
    ? stock.lines?.length ? <ul>{stock.lines.map((line) => {
      const item = items[line.index], listed = stockItemFor(item), total = line.supply + line.direct;
      return <li key={line.index} data-problem={line.direct > 0 || !!line.skipped || undefined}><div><strong>{item.name}</strong>
        {line.skipped ? <p className={styles.deliveryNote}>Not counted. {line.skipped === "not-listed" ? "This item is not in the inventory list." : line.skipped === "unit" ? `The request says ${item.unit}, but stock is counted in ${listed?.unit}. Record it by hand.` : "The amount does not fit how this item is counted. Record it by hand."}</p>
          : <p>{total.toLocaleString()} {item.unit} added to Sedar {row.boat}{line.supply > 0 && `, ${line.supply.toLocaleString()} taken from the Supply room`}</p>}
        {line.direct > 0 && <p className={styles.deliveryNote}>{line.supply ? `The Supply room showed only ${line.supply.toLocaleString()}.` : "The Supply room showed none."} Count it to check.</p>}
      </div></li>;
    })}</ul> : <p>Nothing arrived, so the stock did not change.</p>
    : <><p>{stock.state === "off" ? "Not updated, because automatic stock updates were off." : "Not updated yet."}</p>{onUpdate && <div className={styles.actions}><button type="button" disabled={busy} onClick={() => void onUpdate()}>{busy ? "Updating…" : "Update stock now"}</button></div>}</>}
  </section>;
}
