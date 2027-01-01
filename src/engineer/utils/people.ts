import { useEffect, useState } from 'react'
import { loadBoatCrew, type Person } from '@/app/pin-actions'

// "Capt. Ramon Mendoza" on the Crew page and "Ramon Mendoza" on the account are the same person.
const plain = (name: string) => name.trim().toLowerCase().replace(/^(capt|engr|ch\.? ?eng|mr|ms|mrs)\.?\s+/, '')

// Who can be named as having done the work: the boat's Crew page, plus the account holder.
// Boats without crew records yet still offer the general positions.
export function usePeople(vesselId: string, signerName: string) {
  const [crew, setCrew] = useState<Person[]>([])
  useEffect(() => {
    let active = true
    loadBoatCrew(Number(vesselId.replace('sedar-', ''))).then((list) => { if (active) setCrew(list) }).catch(() => { /* The general positions stay. */ })
    return () => { active = false }
  }, [vesselId])
  const listed = crew.length ? crew.map((person) => person.name) : ['Chief Engineer', 'Duty Engineer', 'Second Engineer']
  const names = [signerName, ...listed.filter((name) => plain(name) !== plain(signerName))].filter(Boolean)
  return { names, roleOf: (name: string) => crew.find((person) => plain(person.name) === plain(name))?.role || '' }
}
