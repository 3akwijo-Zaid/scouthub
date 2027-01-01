import type { Player } from '@/features/players/api'
import { ageOf, percentile, selectPeers } from '@/features/players/stats'
import { monthYear } from '@/lib/format'
import { FORMATIONS, lineUp, type Candidate } from './formations'

export interface ClubOption { key: string; id: number | null; name: string; league: string }

const MIN_SQUAD = 14
const YEAR = 365 * 86_400_000

export const clubKey = (p: Pick<Player, 'club' | 'league'>) => `${p.league}|${p.club}`

/** Clubs of the known leagues with a squad large enough to make a team, by league then name. */
export function clubsOf(players: Player[]): ClubOption[] {
  const sizes = new Map<string, number>()
  for (const p of players) if (p.club && p.league) sizes.set(clubKey(p), (sizes.get(clubKey(p)) ?? 0) + 1)
  const ids = new Map<string, number>()
  for (const p of players) if (p.club && p.league && p.clubId) ids.set(clubKey(p), p.clubId)
  return [...sizes].filter(([, n]) => n >= MIN_SQUAD)
    .map(([key]) => ({ key, id: ids.get(key) ?? null, league: key.slice(0, key.indexOf('|')), name: key.slice(key.indexOf('|') + 1) }))
    .sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name, 'fr'))
}

/** The squad, the most used first: that order decides who starts. Minutes of a past season do not make a starter today. */
export function squadOf(players: Player[], club: string): Candidate<Player>[] {
  const squad = players.filter((p) => clubKey(p) === club)
  const latest = squad.reduce((max, p) => ((p.statsSeason ?? '') > max ? p.statsSeason! : max), '')
  return squad.map((p) => ((p.statsSeason ?? '') === latest ? p : { ...p, minutes: 0 }))
    .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))
    .map((item) => ({ item, role: item.subPosition ?? item.position ?? '' }))
}

/** The formation that puts the most used players on the pitch: a guess, shown as one. */
export function usualFormation(squad: Candidate<Player>[]): string {
  let best = { key: Object.keys(FORMATIONS)[0], minutes: -1 }
  for (const [key, places] of Object.entries(FORMATIONS)) {
    const minutes = lineUp(places, squad).reduce((sum, p) => sum + (p ? 1 + (p.minutes ?? 0) : 0), 0)
    if (minutes > best.minutes) best = { key, minutes }
  }
  return best.key
}

export interface Level {
  /** Rank of his market value among the players of his role in his league, from 1 to 99. */
  rank: number | null
  /** Why the club should look for somebody else. */
  reasons: string[]
}

export function levelOf(player: Player, players: Player[], now = Date.now()): Level {
  const peers = selectPeers(player, players, 0, player.league ?? '', true).peers.map((p) => p.marketValue).filter((v): v is number => v != null)
  const rank = player.marketValue == null ? null : percentile(player.marketValue, peers)
  const reasons: string[] = []
  if (rank !== null && rank <= 30) reasons.push('parmi les moins cotés du championnat à ce poste')
  const left = player.contractExpiration ? new Date(player.contractExpiration).getTime() - now : NaN
  // a date already gone only means that the base is late
  if (left > 0 && left < YEAR) reasons.push(`contrat jusqu’en ${monthYear(player.contractExpiration)}`)
  const age = ageOf(player)
  if (age !== null && age >= 33) reasons.push(`${age} ans`)
  return { rank, reasons }
}
