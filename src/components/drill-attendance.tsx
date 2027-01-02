import { mayView } from "@/lib/permissions";
import { useAccess } from "./access-provider";
import type { Words } from "@/lib/captain-today";
import type { RecordItem } from "@/lib/mock";
import { crewDrills, drillTitle } from "@/lib/safety-drills";
import styles from "./drill-attendance.module.css";

type Say = (words: Words) => string;
const date = (say: Say, ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString(say(["en-GB", "fil-PH"]), { day: "numeric", month: "long", year: "numeric" });

/** The boat's crew, all ticked to start with, so only the people who were absent need a tap. */
export function DrillAttendance({ crew, absent, onChange, say, disabled }: { crew: RecordItem[]; absent: string[]; onChange: (absent: string[]) => void; say: Say; disabled?: boolean }) {
  return <fieldset className={styles.list} disabled={disabled}>
    <legend>{say(["Who joined?", "Sino ang sumali?"])}</legend>
    <p>{say(["Everyone is ticked. Untick anyone who was absent.", "May tsek na ang lahat. Alisin ang tsek ng wala."])} <strong role="status">{say([`${crew.length - absent.length} of ${crew.length} joined`, `${crew.length - absent.length} sa ${crew.length} ang sumali`])}</strong></p>
    {crew.map((person) => <label key={person.id}><input type="checkbox" checked={!absent.includes(person.id)} onChange={(event) => onChange(event.target.checked ? absent.filter((id) => id !== person.id) : [...absent, person.id])} /><span>{person.name}{person.role && <small>{person.role}</small>}</span></label>)}
  </fieldset>;
}

/** Which drills one person joined or missed, from the attendance ticked when each drill was recorded. */
export function CrewDrills({ person, records, say, heading: Heading = "h2" }: { person: RecordItem; records: RecordItem[]; say: Say; heading?: "h2" | "h3" }) {
  const access = useAccess(), drills = crewDrills(records, person);
  if (!mayView(access, "drills")) return null;
  return <section className={styles.person}>
    <Heading>{say(["Safety drills", "Mga safety drill"])}</Heading>
    {drills.length ? <ul>{drills.map((drill) => <li key={drill.def.id} data-missed={drill.missed || undefined}><strong>{drillTitle(drill.def)}</strong>
      {drill.missed && <span>{say([`Missed the last one, ${date(say, drill.missed)}`, `Wala sa huling drill, ${date(say, drill.missed)}`])}</span>}
      <span>{drill.joined ? say([`Joined ${date(say, drill.joined)}`, `Sumali noong ${date(say, drill.joined)}`]) : say(["Has not joined one yet", "Wala pang nasalihan"])}</span></li>)}</ul>
      : <p>{say(["No drill attendance recorded yet.", "Wala pang nakatalang pagsali sa drill."])}</p>}
  </section>;
}
