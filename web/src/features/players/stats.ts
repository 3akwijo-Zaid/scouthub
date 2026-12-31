import { inline, leagueLabel, money, roleLabel } from '@/lib/format'
import type { Player } from './api'

export const MIN_PEERS = 8
export const DEFAULT_MIN_MINUTES = 450

export const METRICS = [
  { key: 'goalsP90', label: 'Buts' },
  { key: 'xgP90', label: 'xG' },
  { key: 'assistsP90', label: 'Passes décisives' },
  { key: 'progPassesP90', label: 'Passes progressives' },
  { key: 'progCarriesP90', label: 'Conduites progressives' },
  { key: 'dribblesP90', label: 'Dribbles réussis' },
  { key: 'tacklesP90', label: 'Tacles' },
  { key: 'interceptionsP90', label: 'Interceptions' },
] as const
export type MetricKey = (typeof METRICS)[number]['key']

/** Age today, as computed by the API; worked out from the birth date when it is missing. */
export function ageOf(p: Pick<Player, 'age' | 'birthDate'>): number | null {
  if (p.age != null) return p.age
  const birth = p.birthDate ? new Date(p.birthDate) : null
  if (!birth || Number.isNaN(birth.getTime())) return null
  const now = new Date()
  const hadBirthday = now.getMonth() > birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate())
  return now.getFullYear() - birth.getFullYear() - (hadBirthday ? 0 : 1)
}

export const isGoalkeeper = (p: Player) => /goalkeeper|gardien/i.test(`${p.position ?? ''} ${p.subPosition ?? ''}`)

/** The estimate is often wrong by a third: we show it as a range. Same margin as FAIR_VALUE_MARGIN in the API. */
const VALUE_MARGIN = 2
export function valueRange(fairValue: number | null | undefined): string {
  return fairValue ? `${money(fairValue / VALUE_MARGIN)} à ${money(fairValue * VALUE_MARGIN)}` : '–'
}

/** Fair value against market value, in percent of the market value. */
export function valueGap(p: Pick<Player, 'marketValue' | 'fairValue'>): number | null {
  return p.marketValue && p.fairValue ? ((p.fairValue - p.marketValue) / p.marketValue) * 100 : null
}

export function metricValues(players: Player[], key: MetricKey): number[] {
  return players.map((p) => p[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
}

/** Mid-rank percentile of `value` among `values`; null when there are too few peers to say anything. */
export function percentile(value: number, values: number[]): number | null {
  if (values.length < MIN_PEERS) return null
  const below = values.filter((v) => v < value).length
  const tied = values.filter((v) => v === value).length
  const rank = Math.round(((below + (tied + 1) / 2) / (values.length + 1)) * 100)
  return Math.min(99, Math.max(1, rank)) // nobody is ahead of 100 % of a group he belongs to
}

export interface PeerGroup {
  peers: Player[]
  /** "ailiers gauches, toutes ligues confondues" */
  scope: string
  /** True when the exact role had too few players and the whole position is used. */
  broadened: boolean
}

/** Half a season and a whole one do not compare: only players described by the same season do. */
export const sameSeason = (a: Player, b: Player) => (a.statsSeason ?? null) === (b.statsSeason ?? null)

/** Players of the same role with enough minutes; the whole position when the role is too rare. */
export function selectPeers(current: Player, players: Player[], minMinutes = DEFAULT_MIN_MINUTES, league = '', anySeason = false): PeerGroup {
  const base = players.filter((p) => p.id !== current.id && (anySeason || sameSeason(p, current)) && (p.minutes ?? 0) >= minMinutes && (!league || p.league === league))
  const where = league ? `en ${leagueLabel(league)}` : 'toutes ligues confondues'
  const role = current.subPosition
  const sameRole = role ? base.filter((p) => p.subPosition === role) : []
  if (sameRole.length >= MIN_PEERS || !current.position) {
    return { peers: sameRole, scope: `au poste « ${inline(roleLabel(role))} », ${where}`, broadened: false }
  }
  return {
    peers: base.filter((p) => p.position === current.position),
    scope: `au poste « ${inline(roleLabel(current.position))} », ${where}`,
    broadened: Boolean(role),
  }
}
