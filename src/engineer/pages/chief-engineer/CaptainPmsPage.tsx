import NextLink from 'next/link'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAccess } from '@/components/access-provider'
import { useWords } from '@/components/use-language'
import { engineName, type Words } from '@/lib/captain-today'
import { ownBoat, vesselPath } from '@/lib/permissions'
import { MACHINERY_TABS, PMS_INTERVALS, PMS_INTERVAL_HOURS } from '../../data/chiefEngineerMockData'
import { isRoutineDue, nextDueHours, pmsOdometer, remainingToDue } from '../../utils/engineLog'
import { useChiefEngineer } from './chiefEngineerOutlet'
import styles from './captain-pms.module.css'

/** One engine's services for the tugboat's own account: what is due, what is done, what comes next. */
export function CaptainPmsPage({ canEdit }: { canEdit: boolean }) {
  const access = useAccess()
  const { logs, checklists } = useChiefEngineer()
  const say = useWords()
  const search = new URLSearchParams(useLocation().search)
  const wanted = search.get('engine') ?? (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('engine'))
  const engineId = (MACHINERY_TABS.find((tab) => tab.id === wanted) ?? MACHINERY_TABS[0]).id
  const log = logs.find((item) => item.engineId === engineId)
  const odometer = log ? pmsOdometer(log) : 0
  const services = PMS_INTERVALS.map((interval) => {
    const hours = PMS_INTERVAL_HOURS[interval], checklist = checklists.find((item) => item.engineId === engineId && item.interval === interval)
    const due = !!checklist && isRoutineDue(odometer, hours, checklist.completedOdometer)
    const next = nextDueHours(hours, checklist?.completedOdometer)
    return { interval, hours, due, next, late: Math.max(0, Math.round((odometer - next) * 10) / 10), left: remainingToDue(odometer, hours, checklist?.completedOdometer), signed: !!checklist?.isDone,
      answered: checklist?.tasks.filter((task) => task.condition !== 'pending').length ?? 0, total: checklist?.tasks.length ?? 0 }
  })
  const url = (interval: string) => `/chief-engineer/pms/execute/${engineId.toLowerCase()}/${interval.toLowerCase()}`
  const mostUrgent = services.filter((service) => service.due).sort((a, b) => a.next - b.next)[0]
  if (search.has('start') && canEdit && mostUrgent) return <Navigate to={url(mostUrgent.interval)} replace />

  return (
    <div className={styles.page}>
      <NextLink className={styles.back} href={vesselPath(access, ownBoat(access), 'parts')}><span aria-hidden="true">←</span> {say(['Back to Maintenance', 'Bumalik sa Pagpapanatili'])}</NextLink>
      <h1>{say(['Engine checklists', 'Mga checklist ng makina'])}</h1>
      <div className={styles.engines} role="group" aria-label={say(['Choose an engine', 'Pumili ng makina'])}>
        {MACHINERY_TABS.map((tab) => <Link key={tab.id} to={`/chief-engineer/pms?engine=${tab.id}`} aria-current={tab.id === engineId ? 'true' : undefined}>{say(engineName(tab.id))}</Link>)}
      </div>
      <p className={styles.lead}>{say([`${odometer.toLocaleString()} hours since the last drydock service`, `${odometer.toLocaleString()} oras mula sa huling serbisyo sa drydock`])}</p>
      <ul className={styles.services}>{services.map((service) => {
        const name: Words = service.interval === '12000H' ? ['12,000-hour drydock service', 'Serbisyo sa drydock kada 12,000 oras'] : [`${service.hours.toLocaleString()}-hour service`, `Serbisyo kada ${service.hours.toLocaleString()} oras`]
        const state: Words = service.due
          ? service.late ? [`${service.late.toLocaleString()} hours late`, `Huli na ng ${service.late.toLocaleString()} oras`] : ['Due now', 'Kailangan na ngayon']
          : [`Due in ${service.left.toLocaleString()} hours`, `Gagawin pagkatapos ng ${service.left.toLocaleString()} oras`]
        const action: Words | null = service.due ? canEdit ? service.answered ? ['Continue', 'Ituloy'] : ['Do checklist', 'Gawin ang checklist'] : null : service.signed ? ['Look', 'Tingnan'] : null
        return <li key={service.interval} data-due={service.due || undefined}>
          <div><strong>{say(name)}</strong><span>{say(state)}</span>
            {service.due && service.answered > 0 && <small>{say([`${service.answered} of ${service.total} answered`, `${service.answered} sa ${service.total} ang nasagutan`])}</small>}
            {!service.due && service.signed && <small>{say(['Last one is signed', 'Napirmahan na ang huli'])}</small>}</div>
          {action && <Link to={url(service.interval)} aria-label={`${say(action)}: ${say(name)}`}>{say(action)}</Link>}
        </li>
      })}</ul>
    </div>
  )
}
