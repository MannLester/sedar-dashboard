import type { RecordItem } from "./mock";
import type { Level } from "./permissions";

const papers = ["days", "attachments", "renewal", "issues"] as const;
const pick = (record: RecordItem, keys: readonly (keyof RecordItem)[]) => Object.fromEntries(keys.map((key) => [key, record[key]]));

/** A crew record for someone who may see the crew list but not their papers. */
export const withoutPapers = (record: RecordItem): RecordItem => record.section === "crew" ? { ...record, ...pick({} as RecordItem, papers), history: [], lastChange: undefined } : record;

/** What is saved when someone may change the person, the papers, or only one of the two. The rest stays as it was, so papers that were hidden on screen are never lost. */
export function mergeCrew(old: RecordItem | undefined, sent: RecordItem, crew: Level, paper: Level): RecordItem {
  if (crew !== "edit" && (paper !== "edit" || !old)) throw new Error("You have read-only access.");
  const person = crew === "edit" ? sent : { ...sent, ...pick(old!, ["boat", "name", "role", "detail", "section"]) };
  if (paper === "edit") return person as RecordItem;
  // Hidden history was never sent to the browser, so only the new lines come back.
  return { ...person, ...pick(old || ({} as RecordItem), papers), history: [...(paper === "off" ? sent.history : sent.history.slice(0, Math.max(0, sent.history.length - (old?.history.length || 0)))), ...(old?.history || [])] } as RecordItem;
}
