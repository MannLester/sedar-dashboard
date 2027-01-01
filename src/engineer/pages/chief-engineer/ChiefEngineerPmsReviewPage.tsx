import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, TriangleAlert } from 'lucide-react'
import { useWords } from '@/components/use-language'
import { engineName } from '@/lib/captain-today'
import { authorizeEngineer } from '../../persistence'
import { checkPin } from '@/app/pin-actions'
import { PinForm, pinOffline, pinProblem, useSigner } from '@/components/pin-form'
import { usePeople } from '../../utils/people'
import { MACHINERY_TABS, PMS_INTERVALS, PMS_INTERVAL_HOURS, PMS_INTERVAL_LABELS } from '../../data/chiefEngineerMockData'
import { isRoutineDue, pmsOdometer } from '../../utils/engineLog'
import { generatePmsReportPdf } from '../../utils/generatePmsReportPdf'
import { useEngineRoom } from '../../context/engineRoomStore'
import styles from './signoff.module.css'

export type SignedState = { engineId: string; hours: number; preparedBy: string; savesBefore: number }

// Last step of a checklist: who did the work, the PDF report, then the PIN of the signed-in account.
// The report must be saved before signing; whether it may come after is SEDAR's decision.
export function ChiefEngineerPmsReviewPage() {
  const { engineId: engineParam, interval: intervalParam } = useParams()
  const { activeVessel, logs, checklists, signoffChecklist, saving, savedCount } = useEngineRoom()
  const navigate = useNavigate()
  const say = useWords()
  const [preparedBy, setPreparedBy] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [signed, setSigned] = useState(false)
  const [checking, setChecking] = useState(false)
  const { signer, failed, setSigner } = useSigner()
  const people = usePeople(activeVessel.id, signer?.name || '')

  // Route validation mirrors the checklist screen's guard.
  const engineTab = MACHINERY_TABS.find((tab) => tab.id.toLowerCase() === (engineParam ?? '').toLowerCase())
  const interval = PMS_INTERVALS.find((item) => item.toLowerCase() === (intervalParam ?? '').toLowerCase())
  const log = engineTab ? logs.find((item) => item.engineId === engineTab.id) : undefined
  const checklist = engineTab && interval ? checklists.find((item) => item.engineId === engineTab.id && item.interval === interval) : undefined
  if (!engineTab || !interval || !log || !checklist) return <Navigate to="/chief-engineer/pms" replace />

  const executePath = `/chief-engineer/pms/execute/${engineTab.id}/${interval}`
  const odometer = pmsOdometer(log)
  const hours = PMS_INTERVAL_HOURS[interval]
  const unanswered = checklist.tasks.some((task) => task.condition === 'pending')
  // Signing completes the checklist, which must not send this page back while the "Saved" screen opens.
  if (signed) return null
  if (checklist.isDone || unanswered || !isRoutineDue(odometer, hours, checklist.completedOdometer)) return <Navigate to={executePath} replace />

  const total = checklist.tasks.length
  const problems = checklist.tasks.filter((task) => task.condition === 'issue')

  // The report names the person who did the work, so changing the name needs a new report.
  const choosePerson = (value: string) => { setPreparedBy(value); setDownloaded(false); setError('') }

  const savePdf = async () => {
    if (!preparedBy) { setError(say(['First choose who did the work.', 'Piliin muna kung sino ang gumawa.'])); return }
    setError(''); setDownloading(true)
    try {
      await generatePmsReportPdf({
        vesselName: activeVessel.name, engineName: engineTab.label, intervalLabel: PMS_INTERVAL_LABELS[interval], odometer,
        // Status and time only: findings and photos are never put in the report.
        tasks: checklist.tasks.map((task) => ({ label: task.label, condition: task.condition === 'issue' ? 'issue' : 'done', loggedAt: task.loggedAt })),
        preparedBy, preparedRole: people.roleOf(preparedBy), verifiedBy: signer?.name || '', verifiedRole: people.roleOf(signer?.name || ''),
      })
      setDownloaded(true)
    } catch { setError(say(['The PDF could not be saved. Try again.', 'Hindi na-save ang PDF. Subukang muli.'])) }
    finally { setDownloading(false) }
  }

  const sign = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || checking) return
    if (!preparedBy) return setError(say(['First choose who did the work.', 'Piliin muna kung sino ang gumawa.']))
    if (!downloaded) return setError(say(['First save the PDF report.', 'I-save muna ang PDF report.']))
    if (pin.length !== 4) return setError(say(['Enter the 4-number PIN.', 'Ilagay ang 4 na numerong PIN.']))
    setChecking(true); setError('')
    try {
      const check = await checkPin(pin)
      if (!check.ok) { setPin(''); setChecking(false); return setError(say(pinProblem(check))) }
    } catch { setChecking(false); return setError(say(pinOffline)) }
    authorizeEngineer(pin, { preparedBy })
    setSigned(true)
    signoffChecklist(checklist.id)
    const state: SignedState = { engineId: engineTab.id, hours, preparedBy, savesBefore: savedCount }
    navigate('/chief-engineer/pms/signed', { replace: true, state })
  }

  if (!signer) return <p role={failed ? 'alert' : 'status'}>{failed ? say(['This page could not load. Check the connection and reload.', 'Hindi ma-load ang pahina. Tingnan ang koneksyon at i-reload.']) : say(['Loading…', 'Naglo-load…'])}</p>
  if (!signer.hasPin || !signer.name) return <div className={styles.page}>
    <div className={styles.title}><h1>{say(['Before you sign', 'Bago ka pumirma'])}</h1><p>{say(['You only do this once. Use the same PIN every time you sign.', 'Isang beses lang ito. Gamitin ang parehong PIN tuwing pipirma.'])}</p></div>
    <PinForm signer={signer} onSaved={setSigner} />
  </div>

  return (
    <form className={styles.page} onSubmit={(event) => void sign(event)} noValidate>
      <div className={styles.title}>
        <h1>{say(['Sign the checklist', 'Pirmahan ang checklist'])}</h1>
        <p>{say(engineName(engineTab.id))}, {say([`${hours.toLocaleString()}-hour service`, `serbisyo kada ${hours.toLocaleString()} oras`])}</p>
      </div>

      <section className={styles.answers} data-problems={problems.length > 0 || undefined}>
        <strong>{problems.length
          ? say([`${problems.length} of ${total} tasks ${problems.length === 1 ? 'has a problem' : 'have problems'}`, `May problema ang ${problems.length} sa ${total} gawain`])
          : say([`All ${total} tasks are done`, `Tapos na ang lahat ng ${total} gawain`])}</strong>
        {problems.length ? <ul>{problems.map((task) => <li key={task.id}><TriangleAlert size={20} aria-hidden="true" /><span>{task.label}<small>{task.findings}</small></span></li>)}</ul> : <p>{say(['No problems found.', 'Walang nakitang problema.'])}</p>}
        <Link to={executePath}><ArrowLeft size={20} aria-hidden="true" />{say(['Look at the answers again', 'Tingnan muli ang mga sagot'])}</Link>
      </section>

      {interval === '12000H' && <p className={styles.warning}>{say([
        'Signing this drydock service sets the engine’s service hours back to 0. Every other service starts again from the beginning.',
        'Kapag pinirmahan ito, babalik sa 0 ang oras ng serbisyo ng makina. Magsisimula muli ang lahat ng iba pang serbisyo.'])}</p>}

      <ol className={styles.steps}>
        <li>
          <label htmlFor="signoff-person">{say(['Who did the work?', 'Sino ang gumawa?'])}</label>
          <select id="signoff-person" value={preparedBy} onChange={(event) => choosePerson(event.target.value)}>
            <option value="" disabled>{say(['Choose a name', 'Pumili ng pangalan'])}</option>
            {people.names.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </li>
        <li>
          <span>{say(['Save the PDF report', 'I-save ang PDF report'])}</span>
          <button type="button" className={styles.secondary} onClick={() => void savePdf()} disabled={downloading}>
            {downloaded ? <><Check size={22} aria-hidden="true" />{say(['PDF saved. Save again', 'Na-save na ang PDF. I-save muli'])}</> : downloading ? say(['Saving PDF…', 'Sine-save ang PDF…']) : say(['Save PDF', 'I-save ang PDF'])}
          </button>
        </li>
        <li>
          <label htmlFor="signoff-pin">{say([`Your 4-number PIN (${signer.name})`, `Ang 4 na numerong PIN mo (${signer.name})`])}</label>
          <input id="signoff-pin" className={styles.pin} type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={pin}
            onChange={(event) => { setPin(event.target.value.replace(/\D/g, '').slice(0, 4)); setError('') }} />
        </li>
      </ol>

      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button type="submit" className={styles.primary} disabled={saving || checking}>{checking ? say(['Checking the PIN…', 'Sinusuri ang PIN…']) : say(['Sign and save', 'Pirmahan at i-save'])}</button>
    </form>
  )
}
