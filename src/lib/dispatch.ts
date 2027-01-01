import { manilaDay, type RecordItem } from "./mock";

/** One job a boat was sent to. Times are Philippine time, as typed. A planned job has no `started`, and a running one no `finished`. */
export type Dispatch = { destination: string; customer?: string; planned?: string; started?: string; finished?: string; cancelled?: string; endedAt?: string; loggedBy: string };
export type DispatchRecord = RecordItem & { dispatch: Dispatch };
export type DispatchInput = { job: string; destination: string; customer: string; notes: string; when: string; now: boolean };
export type DispatchState = "planned" | "running" | "finished" | "cancelled";

export const manilaNow = (now = new Date()) => `${manilaDay(now)}T${now.toLocaleTimeString("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" })}`;
const isTime = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && !Number.isNaN(Date.parse(`${value}:00Z`));
export const dispatchState = ({ dispatch }: DispatchRecord): DispatchState => dispatch.cancelled ? "cancelled" : dispatch.finished ? "finished" : dispatch.started ? "running" : "planned";
const time = ({ dispatch }: DispatchRecord) => dispatch.finished || dispatch.started || dispatch.planned || "";
/** A boat's jobs: the one it is on, what is planned next, and the finished ones, newest first. */
export function boatJobs(records: RecordItem[], boat: number) {
  const mine = records.filter((record): record is DispatchRecord => record.boat === boat && record.section === "dispatch" && !!record.dispatch), of = (state: DispatchState) => mine.filter((record) => dispatchState(record) === state);
  return { running: of("running").sort((a, b) => time(b).localeCompare(time(a)))[0] as DispatchRecord | undefined, planned: of("planned").sort((a, b) => time(a).localeCompare(time(b))), finished: of("finished").sort((a, b) => time(b).localeCompare(time(a))) };
}
/** Checks a new job and returns it ready to save, or throws the words to show. */
export function newDispatch(input: DispatchInput, boat: number, id: string, by: string, now = manilaNow()): DispatchRecord {
  const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
  const job = text(input?.job, 200), destination = text(input?.destination, 120);
  if (!job) throw new Error("Write what the job is.");
  if (!destination) throw new Error("Write where the boat is going.");
  if (!isTime(input.when)) throw new Error(input.now ? "Enter when the job started." : "Enter when the job is planned to start.");
  if (input.now && input.when > now) throw new Error("A job that already started cannot start later than now. Choose “Planned for later” instead.");
  if (!input.now && input.when <= now) throw new Error("A planned job must start later than now. Choose “Started already” instead.");
  return { id, boat, section: "dispatch", name: job, detail: text(input.notes, 1000), history: [], dispatch: { destination, customer: text(input.customer, 120) || undefined, ...(input.now ? { started: input.when } : { planned: input.when }), loggedBy: by } };
}
/** Moves a job one step on, or throws when someone else already did. */
export function moveDispatch(record: DispatchRecord, step: "start" | "finish" | "cancel", place = "", now = manilaNow()): DispatchRecord {
  const state = dispatchState(record);
  if (step === "finish" ? state !== "running" : state !== "planned") throw new Error("This job has changed. Look at it again.");
  const change: Partial<Dispatch> = step === "start" ? { started: now } : step === "cancel" ? { cancelled: now } : { finished: now, endedAt: place.trim().slice(0, 120) || record.dispatch.destination };
  return { ...record, sample: undefined, dispatch: { ...record.dispatch, ...change } };
}
