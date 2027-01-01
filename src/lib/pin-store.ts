import "server-only";
import { accountsRequest } from "./auth";
import { hashPassword, verifyPassword } from "./auth-crypto";

export type PinCheck = { ok: true; name: string } | { ok: false; reason: "none" | "wrong" | "locked" };
type Row = { email: string; full_name: string | null; pin_hash: string | null; pin_failures: number; pin_locked_until: string | null };
const TRIES = 8, WAIT = 5 * 60000;

export const validPin = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4}$/.test(pin);
export const hashPin = hashPassword;
export async function pinRow(account: string): Promise<Row> {
  const response = await accountsRequest(`?id=eq.${account}&select=email,full_name,pin_hash,pin_failures,pin_locked_until`);
  const [row] = response.ok ? await response.json() : [];
  if (!row) throw new Error("Unable to load the account.");
  return row;
}
export async function updateAccount(query: string, change: object): Promise<boolean> {
  const response = await accountsRequest(`?${query}&select=id`, { method: "PATCH", body: JSON.stringify(change) });
  if (!response.ok) throw new Error("Unable to save the account.");
  return (await response.json()).length > 0;
}
/** Checks an account's own PIN. After several wrong tries it waits a few minutes, so a PIN cannot simply be guessed. */
export async function verifyPin(account: string, pin: unknown): Promise<PinCheck> {
  const row = await pinRow(account);
  if (!row.pin_hash) return { ok: false, reason: "none" };
  if (row.pin_locked_until && Date.parse(row.pin_locked_until) > Date.now()) return { ok: false, reason: "locked" };
  if (validPin(pin) && await verifyPassword(pin, row.pin_hash)) {
    if (row.pin_failures) await updateAccount(`id=eq.${account}`, { pin_failures: 0, pin_locked_until: null });
    return { ok: true, name: row.full_name || row.email };
  }
  const failures = row.pin_failures + 1, locked = failures >= TRIES;
  await updateAccount(`id=eq.${account}`, { pin_failures: locked ? 0 : failures, pin_locked_until: locked ? new Date(Date.now() + WAIT).toISOString() : null });
  return { ok: false, reason: locked ? "locked" : "wrong" };
}
