import { inline, num, roleLabel } from '@/lib/format'
import type { MetricGap, TwinMatch, TwinPlayer } from './types'

/** What makes the target special, and what the twin does on the same statistics. */
export function sharedStrengths(match: TwinMatch, strengths: string[]): MetricGap[] {
  return strengths.flatMap((key) => match.breakdown.find((m) => m.key === key) ?? [])
}

/**
 * The statistics that cost the most points, largest first. Under two points, nobody would see it on the pitch;
 * and doing better where the target is strong is not something to check.
 */
export function differences(match: TwinMatch, strengths: string[], count = 2): MetricGap[] {
  return [...match.breakdown].filter((m) => m.lost >= 2 && !(strengths.includes(m.key) && m.twinValue >= m.targetValue)).sort((a, b) => b.lost - a.lost).slice(0, count)
}

/** What a role is judged on, for a target without a particular strength. */
function essentials(role = ''): string[] {
  if (/back|defender/i.test(role)) return ['progPassesP90', 'tacklesP90', 'interceptionsP90']
  if (/midfield/i.test(role) && !/attacking|left|right/i.test(role)) return ['progPassesP90', 'progCarriesP90', 'tacklesP90']
  return ['goalsP90', 'assistsP90', 'dribblesP90']
}

export function mainNumbers(target: TwinPlayer, match: TwinMatch): MetricGap[] {
  const keys = essentials(target.subPosition ?? target.position)
  return match.breakdown.filter((m) => keys.includes(m.key))
}

const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`)

export const metricNames = (metrics: { label: string }[]) => join(metrics.map((m) => inline(m.label)))

export function verdict(score: number): string {
  if (score >= 90) return 'Presque le même joueur'
  if (score >= 80) return 'Très proche'
  if (score >= 70) return 'Proche'
  return 'Le plus proche, avec de vraies différences'
}

/** "1,09 buts et 2,20 dribbles réussis par match, contre 0,96 et 2,57 pour Kylian Mbappé." */
export function why(target: TwinPlayer, match: TwinMatch, strengths: string[]): string {
  const shared = sharedStrengths(match, strengths).filter((m) => m.key !== 'xgP90' || strengths.length === 1)
  const list = shared.length > 0 ? shared.slice(0, 2) : mainNumbers(target, match).slice(0, 2)
  return `${join(list.map((m) => `${num(m.twinValue, 2)} ${inline(m.label)}`))} par match, contre ${join(list.map((m) => num(m.targetValue, 2)))} pour ${target.name}.`
}

export function sameRole(target: TwinPlayer, twin: TwinPlayer): boolean {
  return !!target.subPosition && target.subPosition === twin.subPosition
}

export const roleOf = (p: TwinPlayer) => inline(roleLabel(p.subPosition ?? p.position))
