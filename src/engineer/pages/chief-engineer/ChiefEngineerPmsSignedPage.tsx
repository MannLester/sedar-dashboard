import NextLink from 'next/link'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useAccess } from '@/components/access-provider'
import { useWords } from '@/components/use-language'
import { engineName } from '@/lib/captain-today'
import { ownBoat, vesselPath } from '@/lib/permissions'
import { useEngineRoom } from '../../context/engineRoomStore'
import type { SignedState } from './ChiefEngineerPmsReviewPage'
import styles from './signoff.module.css'

// Says "Saved" only once the server has accepted the signature. A refused save replaces the whole console with its reason.
export function ChiefEngineerPmsSignedPage() {
  const access = useAccess()
  const { savedCount, checklists } = useEngineRoom()
  const say = useWords()
  const signed = useLocation().state as SignedState | null
  if (!signed) return <Navigate to="/chief-engineer/pms" replace />
  const [en, fil] = engineName(signed.engineId)
  if (savedCount <= signed.savesBefore) return <div className={styles.done} role="status"><h1>{say(['Saving…', 'Sine-save…'])}</h1><p>{say(['Please wait. Keep this page open.', 'Sandali lang. Huwag isara ang pahinang ito.'])}</p></div>
  const signedAt = checklists.find((item) => item.engineId === signed.engineId && Number(item.interval.replace('H', '')) === signed.hours)?.completedAt
  return (
    <div className={styles.done}>
      <div role="status">
        <span className={styles.tick}><Check size={64} strokeWidth={3} aria-hidden="true" /></span>
        <h1>{say(['Saved', 'Na-save na'])}</h1>
        <p>{say([`The ${signed.hours.toLocaleString()}-hour service of ${/^Gen/.test(en) ? en : `the ${en.toLowerCase()}`} is signed. The office can see it now.`, `Napirmahan na ang serbisyo kada ${signed.hours.toLocaleString()} oras ng ${fil}. Makikita na ito ng opisina.`])}</p>
        <small>{say([`Work done by ${signed.preparedBy}`, `Ginawa ni ${signed.preparedBy}`])}{signedAt && <><br />{new Date(signedAt).toLocaleString(say(['en-GB', 'fil-PH']), { timeZone: 'Asia/Manila', dateStyle: 'long', timeStyle: 'short' })}</>}</small>
      </div>
      {access.assignedVessel && <NextLink className={styles.primary} href={vesselPath(access, ownBoat(access))}>{say(['Back to Today', 'Bumalik sa Ngayon'])}</NextLink>}
      <Link className={access.assignedVessel ? styles.secondary : styles.primary} to={`/chief-engineer/pms?engine=${signed.engineId}`}>{say(['See other checklists', 'Tingnan ang ibang checklist'])}</Link>
    </div>
  )
}
