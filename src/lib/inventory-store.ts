import "server-only";
import { dataset, supabase } from "./fleet-store";

export type Kind = "stock" | "suppliers";
export type Row<T> = { data: T; revision: number };
export type Changed<T> = { ok: true; revision: number; data: T } | { ok: false; error: string };

const address = (kind: Kind, select: string) => `/rest/v1/inventory_state?dataset=eq.${encodeURIComponent(dataset())}&kind=eq.${kind}&select=${select}`;
async function save(kind: Kind, revision: number, data: unknown, actor: string, operation: unknown): Promise<number> {
  return (await supabase("/rest/v1/rpc/save_inventory_state", {
    method: "POST",
    body: JSON.stringify({ p_dataset: dataset(), p_kind: kind, p_revision: revision, p_data: data, p_actor: actor, p_operation: operation }),
  })).json();
}
export async function read<T>(kind: Kind, start: () => T): Promise<Row<T>> {
  const find = async () => (await (await supabase(address(kind, "data,revision"))).json() as Row<T>[])[0];
  const row = await find();
  if (row) return row;
  // First use: store the starting list once. If two people arrive together, one insert wins and both read it.
  await save(kind, 0, start(), "system", { type: "start" });
  return find();
}
export async function isCurrent(kind: Kind, known?: number) {
  if (!known) return false;
  const [row] = await (await supabase(address(kind, "revision"))).json() as { revision: number }[];
  return row?.revision === known;
}
/** `apply` may return the same object when there is nothing to change; then nothing is saved. */
export async function change<T>(kind: Kind, start: () => T, actor: string, operation: unknown, apply: (data: T) => T): Promise<Changed<T>> {
  if (JSON.stringify(operation).length > 20000) return { ok: false, error: "This change is too large." };
  // Someone may save between our read and write. Re-check the change against the newest copy each time.
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await read(kind, start);
    let data: T;
    try { data = apply(row.data); } catch (cause) { return { ok: false, error: cause instanceof Error ? cause.message : "Unable to save this change." }; }
    if (data === row.data) return { ok: true, revision: row.revision, data };
    const revision = await save(kind, row.revision, data, actor, operation);
    if (revision > 0) return { ok: true, revision, data };
  }
  return { ok: false, error: "Others are saving at the same time. Please try again." };
}
