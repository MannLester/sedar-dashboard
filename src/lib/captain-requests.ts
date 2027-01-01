import type { Requisition } from "@/app/requisition-actions";
import type { Words } from "./captain-today";
import { deliveryNeedsBoat, givenSignatures, onForm } from "./material-request";

export type RequestStep = "fix" | "draft" | "waiting" | "open" | "done";
/** Where a request stands, in the captain's words, and the one thing the captain can do about it. */
export function requestStep(row: Requisition): { step: RequestStep; words: Words; confirm?: Words } {
  const repair = row.kind === "SJR";
  if (row.status === "Draft") return { step: "draft", words: ["Not sent yet", "Hindi pa naipapadala"] };
  if (row.status === "Completed") return { step: "done", words: repair ? ["Repair finished", "Tapos na ang pagkumpuni"] : ["Items arrived", "Dumating na ang mga hiniling"] };
  // Supplies on the official form are checked item by item when they arrive; the rest is confirmed with one button.
  const material = !!row.data.materialForm;
  if (material && row.status === "Approved" && !deliveryNeedsBoat(row)) return { step: "waiting", words: ["Problem sent. Waiting for the office to answer.", "Naipadala ang problema. Hinihintay ang sagot ng opisina."] };
  if (row.status === "Approved") return {
    step: "open", words: material ? ["Approved. Check the items when they arrive.", "Aprubado na. Suriin ang mga item pagdating."] : ["Approved by the office", "Inaprubahan na ng opisina"],
    confirm: material ? undefined : repair ? ["The repair is finished", "Tapos na ang pagkumpuni"] : ["All items have arrived", "Dumating na ang lahat"],
  };
  if (onForm(row) && row.data.returned) return { step: "fix", words: ["Sent back. Fix it and send it again.", "Ibinalik. Itama at ipadala muli."] };
  if (material && row.data.materialReceipt) return { step: "waiting", words: row.data.materialVerification ? ["Verified. Waiting for approval.", "Na-verify na. Hinihintay ang pag-apruba."] : ["Received by the office. Waiting for the other signatures.", "Natanggap ng opisina. Hinihintay ang ibang pirma."] };
  if (row.data.jobForm && givenSignatures(row).length) return { step: "waiting", words: ["With the office. Waiting for the other signatures.", "Nasa opisina na. Hinihintay ang ibang pirma."] };
  return { step: "waiting", words: ["Sent. Waiting for the office.", "Naipadala na. Hinihintay ang opisina."] };
}
export const requestTitle = (row: Requisition) => row.data.materialForm?.purpose || row.data.title;
/** Nobody types a stock count the boat already keeps, and counted goods are asked for in whole numbers. */
export const countedInWholes = (unit: string) => ["pcs", "pairs", "reams", "drums", "units"].includes(unit.trim().toLowerCase());
export function quantityProblem(value: string, unit: string): Words | null {
  const amount = Number(value);
  if (!value.trim() || !Number.isFinite(amount) || amount <= 0) return ["Enter how many.", "Ilagay kung ilan."];
  if (countedInWholes(unit) && !Number.isInteger(amount)) return ["Use a whole number.", "Buong numero lang."];
  return null;
}
