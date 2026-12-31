import { clubLabel, num } from '@/lib/format'
import type { AlertItem, MatchInfo } from '@/features/shortlist/api'

const DAY = 86_400_000
const at = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** "aujourd’hui", "demain", "samedi 2 janvier". */
export function dayName(date: Date, now = new Date()): string {
  const days = Math.round((at(date) - at(now)) / DAY)
  if (days === 0) return 'aujourd’hui'
  if (days === 1) return 'demain'
  if (days === -1) return 'hier'
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** The day of a match, and the time once it is set. */
export function when(m: MatchInfo, now = new Date()): string {
  if (!m.kickoff) return `${dayName(new Date(`${m.day}T12:00`), now)}, heure à confirmer`
  const d = new Date(m.kickoff)
  return `${dayName(d, now)} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

export const opponent = (m: MatchInfo) => clubLabel(m.atHome ? m.away : m.home)
const nth = (minute: number) => (minute === 1 ? '1re' : `${num(minute)}e`)

/** What happened, without the name: "But à la 12e contre Hull City". */
export function sentence(a: AlertItem): string {
  const m = a.match
  if (!m) return a.message ?? ''
  if (a.kind === 'RESULT') {
    const [mine, theirs] = m.atHome ? [m.homeGoals ?? 0, m.awayGoals ?? 0] : [m.awayGoals ?? 0, m.homeGoals ?? 0]
    return `${mine > theirs ? 'Victoire' : mine < theirs ? 'Défaite' : 'Match nul'} ${num(mine)}–${num(theirs)} contre ${opponent(m)}, ${dayName(new Date(`${m.day}T12:00`))}`
  }
  if (a.kind === 'MATCH') return `${m.atHome ? 'Reçoit' : 'Se déplace chez'} ${opponent(m)} ${when(m)}`
  const what = a.kind === 'GOAL' ? 'But' : a.kind === 'YELLOW' ? 'Carton jaune' : 'Expulsé'
  return `${what} à la ${nth(m.minute ?? 0)} contre ${opponent(m)}`
}
