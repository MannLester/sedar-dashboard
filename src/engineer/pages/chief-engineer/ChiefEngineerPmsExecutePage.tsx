import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Camera, Check, TriangleAlert } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { TaskSupplies } from '@/components/task-supplies'
import { useWords } from '@/components/use-language'
import { attachmentUrl, saveAttachment, shrinkPhoto } from '@/lib/attachments'
import { engineName } from '@/lib/captain-today'
import { nextToAnswer } from '@/lib/checklist'
import { MACHINERY_TABS, PMS_INTERVALS, PMS_INTERVAL_HOURS } from '../../data/chiefEngineerMockData'
import type { PMSTask } from '../../types/pmsChecklist'
import { isRoutineDue, nextDueHours, pmsOdometer } from '../../utils/engineLog'
import { useChiefEngineer } from './chiefEngineerOutlet'
import styles from './checklist.module.css'

const pad = (value: number) => String(value).padStart(2, '0')
const localStamp = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
const nowStamp = () => localStamp(new Date())

/** Keeps what is being typed on screen and saves it after a short pause, or as soon as the field is left. */
function NoteField({ id, value, invalid, placeholder, onSave }: { id: string; value: string; invalid?: boolean; placeholder?: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const [synced, setSynced] = useState(value)
  if (value !== synced) {
    setSynced(value)
    // Someone else's change shows only when nothing is being typed here.
    if (draft === synced) setDraft(value)
  }
  const save = useRef(onSave)
  useEffect(() => { save.current = onSave })
  useEffect(() => {
    if (draft === value) return
    const timer = setTimeout(() => save.current(draft), 800)
    return () => clearTimeout(timer)
  }, [draft, value])
  return <textarea id={id} rows={2} maxLength={1000} value={draft} placeholder={placeholder} aria-invalid={invalid || undefined} aria-required={invalid === undefined ? undefined : true}
    onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onSave(draft) }} />
}

// One card per task: two big answers, then only the questions that answer needs.
export function ChiefEngineerPmsExecutePage() {
  const { engineId: engineParam, interval: intervalParam } = useParams()
  const { activeVessel, logs, checklists, setTaskCondition, setTaskRemarks, setTaskLoggedAt } = useChiefEngineer()
  const navigate = useNavigate()
  const say = useWords()
  const [missing, setMissing] = useState<string | null>(null)
  const [changing, setChanging] = useState<string | null>(null)
  const [noting, setNoting] = useState<string[]>([])
  const [uploading, setUploading] = useState<string | null>(null)
  const [problem, setProblem] = useState<{ task: string; text: string } | null>(null)
  // The server only serves a photo once the answer it belongs to is saved, so a new one is first shown from this device.
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const latest = useRef(checklists)
  useEffect(() => { latest.current = checklists }, [checklists])

  // Unknown engine or service, or one that is neither due nor signed, goes back to the list.
  const engineTab = MACHINERY_TABS.find((tab) => tab.id.toLowerCase() === (engineParam ?? '').toLowerCase())
  const interval = PMS_INTERVALS.find((item) => item.toLowerCase() === (intervalParam ?? '').toLowerCase())
  const log = engineTab ? logs.find((item) => item.engineId === engineTab.id) : undefined
  const checklist = engineTab && interval ? checklists.find((item) => item.engineId === engineTab.id && item.interval === interval) : undefined
  if (!engineTab || !interval || !log || !checklist) return <Navigate to="/chief-engineer/pms" replace />
  const odometer = pmsOdometer(log)
  const hours = PMS_INTERVAL_HOURS[interval]
  const readOnly = checklist.isDone
  if (!readOnly && !isRoutineDue(odometer, hours, checklist.completedOdometer)) return <Navigate to="/chief-engineer/pms" replace />

  const boat = Number(activeVessel.id.replace('sedar-', ''))
  const total = checklist.tasks.length
  const answered = checklist.tasks.filter((task) => task.condition !== 'pending').length
  const next = nextToAnswer(checklist.tasks)
  const nextNumber = next ? checklist.tasks.indexOf(next) + 1 : 0

  const finish = () => {
    if (!next) { navigate(`/chief-engineer/pms/execute/${engineTab.id}/${interval}/review`); return }
    setMissing(next.id)
    const card = document.getElementById(`task-${next.id}`)
    card?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
    card?.querySelector<HTMLElement>(next.condition === 'pending' ? 'button' : 'textarea')?.focus({ preventScroll: true })
  }
  const when = (iso?: string) => iso ? new Date(iso).toLocaleString(say(['en-GB', 'fil-PH']), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : ''
  const changeTime = (task: PMSTask, value: string) => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return
    if (value > nowStamp()) { setProblem({ task: task.id, text: say(['The time cannot be later than now.', 'Hindi puwedeng mas huli sa ngayon ang oras.']) }); return }
    setProblem(null)
    setTaskLoggedAt(checklist.id, task.id, date.toISOString())
  }
  const addPhoto = async (task: PMSTask, file?: File) => {
    if (!file) return
    setProblem(null); setUploading(task.id)
    try {
      const photo = await shrinkPhoto(file)
      const url = attachmentUrl(await saveAttachment(photo, boat, 'engineer'))
      setPreviews((all) => ({ ...all, [url]: URL.createObjectURL(photo) }))
      // The answer may have changed while the photo was uploading.
      const current = latest.current.find((item) => item.id === checklist.id)?.tasks.find((item) => item.id === task.id)
      if (current?.condition === 'issue') setTaskRemarks(checklist.id, task.id, current.findings ?? '', url)
    } catch { setProblem({ task: task.id, text: say(['The photo could not be saved. Try again.', 'Hindi na-save ang larawan. Subukang muli.']) }) }
    finally { setUploading(null) }
  }

  return (
    <div className={styles.page}>
      <Link className={styles.back} to={`/chief-engineer/pms?engine=${engineTab.id}`}><ArrowLeft size={22} aria-hidden="true" />{say(['Back to checklists', 'Bumalik sa mga checklist'])}</Link>
      <div>
        <h1>{say(engineName(engineTab.id))}</h1>
        <p className={styles.lead}>{say([`${hours.toLocaleString()}-hour service`, `Serbisyo kada ${hours.toLocaleString()} oras`])}</p>
      </div>
      {readOnly
        ? <p className={styles.signed}><StatusBadge status="Completed">{say(['Signed', 'Napirmahan na'])}</StatusBadge>{say([`Next service at ${nextDueHours(hours, checklist.completedOdometer).toLocaleString()} service hours.`, `Susunod na serbisyo sa ${nextDueHours(hours, checklist.completedOdometer).toLocaleString()} oras ng serbisyo.`])}</p>
        : <div className={styles.progress}><strong role="status">{say([`${answered} of ${total} answered`, `${answered} sa ${total} ang nasagutan`])}</strong><progress max={total} value={answered} aria-label={say(['Tasks answered', 'Mga nasagutang gawain'])} /><span>{say(['Your answers are saved as you go.', 'Kusang nase-save ang mga sagot mo.'])}</span></div>}

      <ol className={styles.tasks}>
        {checklist.tasks.map((task, index) => {
          const isProblem = task.condition === 'issue', done = task.condition === 'done'
          const flagged = missing === task.id && next?.id === task.id
          const describe = isProblem && !task.findings?.trim()
          return <li key={task.id} id={`task-${task.id}`} data-missing={flagged || undefined}>
            <h2><span>{index + 1}.</span> {task.label}</h2>
            {!readOnly && <TaskSupplies task={task.label} boat={boat} />}
            <div className={styles.answers} role="group" aria-label={say([`Answer for task ${index + 1}`, `Sagot sa gawain ${index + 1}`])}>
              <button type="button" data-answer="done" aria-pressed={done} disabled={readOnly} onClick={() => setTaskCondition(checklist.id, task.id, 'done')}><Check size={24} strokeWidth={2.6} aria-hidden="true" />{say(['Done', 'Tapos'])}</button>
              <button type="button" data-answer="problem" aria-pressed={isProblem} disabled={readOnly} onClick={() => setTaskCondition(checklist.id, task.id, 'issue')}><TriangleAlert size={23} aria-hidden="true" />{say(['Problem', 'Problema'])}</button>
            </div>
            {flagged && <p role="alert" className={styles.error}>{next?.condition === 'pending' ? say(['Choose Done or Problem.', 'Pumili: Tapos o Problema.']) : say(['Write what the problem is.', 'Isulat kung ano ang problema.'])}</p>}

            {readOnly ? <>
              {task.findings && <p className={styles.note}>{task.findings}</p>}
              {task.photoDataUrl && <a href={task.photoDataUrl} target="_blank" rel="noreferrer"><Image unoptimized className={styles.photo} src={previews[task.photoDataUrl] || task.photoDataUrl} width={160} height={120} alt={say(['Photo of the problem', 'Larawan ng problema'])} /></a>}
            </> : isProblem ? <div className={styles.extra}>
              <label htmlFor={`note-${task.id}`}>{say(['What is the problem?', 'Ano ang problema?'])}</label>
              <NoteField id={`note-${task.id}`} value={task.findings ?? ''} invalid={flagged && describe} onSave={(text) => setTaskRemarks(checklist.id, task.id, text, task.photoDataUrl)} />
              {task.photoDataUrl && <Image unoptimized className={styles.photo} src={previews[task.photoDataUrl] || task.photoDataUrl} width={160} height={120} alt={say(['Photo of the problem', 'Larawan ng problema'])} />}
              <div className={styles.row}>
                <label className={styles.upload} aria-busy={uploading === task.id}><Camera size={22} aria-hidden="true" />{uploading === task.id ? say(['Saving photo…', 'Sine-save ang larawan…']) : task.photoDataUrl ? say(['Change photo', 'Palitan ang larawan']) : say(['Add a photo', 'Magdagdag ng larawan'])}
                  <input type="file" accept="image/*" disabled={uploading !== null} onChange={(event) => { void addPhoto(task, event.target.files?.[0]); event.target.value = '' }} /></label>
                {task.photoDataUrl && <button type="button" className={styles.link} onClick={() => setTaskRemarks(checklist.id, task.id, task.findings ?? '')}>{say(['Remove photo', 'Alisin ang larawan'])}</button>}
              </div>
            </div> : done && (task.findings || noting.includes(task.id)) ? <div className={styles.extra}>
              <label htmlFor={`note-${task.id}`}>{say(['Note (optional)', 'Tala (hindi kailangan)'])}</label>
              <NoteField id={`note-${task.id}`} value={task.findings ?? ''} onSave={(text) => { setNoting((ids) => ids.includes(task.id) ? ids : [...ids, task.id]); setTaskRemarks(checklist.id, task.id, text, task.photoDataUrl) }} />
            </div> : null}

            {task.loggedAt && task.condition !== 'pending' && <div className={styles.row}>
              <span className={styles.time}>{say(['Checked', 'Sinuri noong'])} {when(task.loggedAt)}</span>
              {!readOnly && <button type="button" className={styles.link} aria-expanded={changing === task.id} onClick={() => { setProblem(null); setChanging(changing === task.id ? null : task.id) }}>{changing === task.id ? say(['Close', 'Isara']) : say(['Change time', 'Baguhin ang oras'])}</button>}
              {!readOnly && done && !task.findings && !noting.includes(task.id) && <button type="button" className={styles.link} onClick={() => setNoting([...noting, task.id])}>{say(['Add a note', 'Magdagdag ng tala'])}</button>}
            </div>}
            {!readOnly && changing === task.id && task.loggedAt && <div className={styles.extra}>
              <label htmlFor={`time-${task.id}`}>{say(['When was this checked?', 'Kailan ito sinuri?'])}</label>
              <input key={task.loggedAt} id={`time-${task.id}`} type="datetime-local" defaultValue={localStamp(new Date(task.loggedAt))} max={nowStamp()} onBlur={(event) => changeTime(task, event.target.value)} />
            </div>}
            {problem?.task === task.id && <p role="alert" className={styles.error}>{problem.text}</p>}
          </li>
        })}
      </ol>

      {!readOnly && <div className={styles.finish}>
        {missing && next && <p>{say([`Task ${nextNumber} still needs an answer.`, `Kailangan pang sagutan ang gawain ${nextNumber}.`])}</p>}
        <button type="button" onClick={finish}>{next ? say([`Finish and sign (${total - answered || 1} left)`, `Tapusin at pirmahan (${total - answered || 1} pa)`]) : say(['Finish and sign', 'Tapusin at pirmahan'])}</button>
      </div>}
    </div>
  )
}
