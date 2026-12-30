import { DEFAULT_MIN_MINUTES, isGoalkeeper, METRICS, metricValues, MIN_PEERS, percentile, selectPeers, type MetricKey } from './stats'
import type { Player } from './api'

export interface Move {
  key: MetricKey
  label: string
  value: number
  /** Percentile among the players of his role in his league today; null when it cannot be told. */
  now: number | null
  /** The same in the league he would join. */
  then: number
  /** His rank there, himself included. */
  rank: number
}

export interface Transfer {
  moves: Move[]
  /** Players of his role in the league he would join, himself included. */
  field: number
  scope: string
  /** Mean change of rank over the figures both leagues can tell. */
  change: number | null
}

/**
 * His figures of the season, ranked among the players of another league. Nothing is corrected for the
 * level of that league: the page says so. Null when too few players can be compared there.
 */
export function transferTo(player: Player, players: Player[], league: string): Transfer | null {
  if (isGoalkeeper(player)) return null
  const there = selectPeers(player, players, DEFAULT_MIN_MINUTES, league)
  if (there.peers.length < MIN_PEERS) return null
  const here = player.league ? selectPeers(player, players, DEFAULT_MIN_MINUTES, player.league).peers : []
  const moves = METRICS.flatMap((m): Move[] => {
    const value = player[m.key]
    if (typeof value !== 'number' || !Number.isFinite(value)) return []
    const values = metricValues(there.peers, m.key)
    const then = percentile(value, values)
    if (then === null) return []
    return [{ key: m.key, label: m.label, value, now: percentile(value, metricValues(here, m.key)), then, rank: values.filter((v) => v > value).length + 1 }]
  })
  if (moves.length === 0) return null
  const both = moves.filter((m) => m.now !== null)
  return {
    moves,
    field: there.peers.length + 1,
    scope: there.scope,
    change: both.length ? both.reduce((sum, m) => sum + m.then - m.now!, 0) / both.length : null,
  }
}

/** Leagues with enough players of his role, without his own. */
export function destinations(player: Player, players: Player[]): string[] {
  const all = [...new Set(players.map((p) => p.league).filter((l): l is string => !!l && l !== player.league))]
  return all.filter((l) => transferTo(player, players, l) !== null).sort()
}

