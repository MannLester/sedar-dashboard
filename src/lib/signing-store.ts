import "server-only";
import type { Requisition } from "@/app/requisition-actions";
import { accountsRequest } from "./auth";
import { dataset, supabase } from "./fleet-store";
import { nextSignature } from "./material-request";
import { applySigningChange, defaultSetup, signTurn, type People, type SigningChange, type SigningPerson, type SigningSetup } from "./signing";

type AccountRow = { id: string; email: string; full_name: string | null };
const person = (account: AccountRow): SigningPerson => ({ id: account.id, email: account.email, name: account.full_name || "" });
async function accounts(query: string): Promise<AccountRow[]> {
  const response = await accountsRequest(query);
  if (!response.ok) throw new Error("Unable to load accounts.");
  return response.json();
}
/** The saved setup, or the sample one with the existing Inventory Manager in place until an administrator changes it. */
export async function loadSigningSetup(): Promise<{ setup: SigningSetup; revision: number }> {
  const [saved] = await (await supabase(`/rest/v1/signing_setup?dataset=eq.${encodeURIComponent(dataset())}&select=data,revision`)).json() as { data: SigningSetup; revision: number }[];
  if (saved) return { setup: saved.data, revision: saved.revision };
  return { setup: defaultSetup((await accounts("?inventory_profile=eq.inventory-manager&select=id,email,full_name")).map((account) => account.id)), revision: 0 };
}
export async function loadSigning(): Promise<{ setup: SigningSetup; people: People }> {
  const { setup } = await loadSigningSetup();
  const ids = [...new Set(Object.values(setup.holders).flatMap((places) => Object.values(places).flat()))];
  const found = ids.length ? await accounts(`?id=in.(${ids.join(",")})&select=id,email,full_name`) : [];
  return { setup, people: Object.fromEntries(found.map((account) => [account.id, person(account)])) };
}
/** Saves one change on top of the latest setup, so two administrators never overwrite each other. */
export async function saveSigningChange(change: SigningChange, actor: string): Promise<SigningSetup> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { setup, revision } = await loadSigningSetup(), next = applySigningChange(setup, change);
    const saved = await (await supabase("/rest/v1/rpc/save_signing_setup", { method: "POST", body: JSON.stringify({ p_dataset: dataset(), p_revision: revision, p_data: next, p_actor: actor, p_operation: change }) })).json();
    if (saved) return next;
  }
  throw new Error("Someone else is changing the roles. Try again.");
}
/** Adds whose turn it is to each request. If the roles cannot be read the requests still open, without that line. */
export async function withTurns(rows: Requisition[], email: string): Promise<Requisition[]> {
  if (!rows.some(nextSignature)) return rows;
  try {
    const { setup, people } = await loadSigning();
    return rows.map((row) => ({ ...row, turn: signTurn(row, setup, people, email) }));
  } catch { return rows; }
}
