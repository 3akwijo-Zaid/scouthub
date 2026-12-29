import type { Player } from '@/features/players/api'
import type { TwinMatch } from '@/features/twins/types'
import { day, inline, money, num, roleLabel } from '@/lib/format'

/** What the club cares about, 0 to 100 each. Only their proportions matter. */
export interface Weights {
  style: number
  price: number
  age: number
}

export const DEFAULT_WEIGHTS: Weights = { style: 60, price: 25, age: 15 }

export interface Candidate {
  match: TwinMatch
  /** From the player list: fair value, contract, nationality. */
  player?: Player
  /** 0–100 for the mission as weighted now. */
  total: number
  parts: Weights
}

/** Best of the list = 100, worst = 0; all equal = 100. */
function scale(values: number[], higherIsBetter: boolean): (v: number) => number {
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (max === min) return () => 100
  return (v) => ((higherIsBetter ? v - min : max - v) / (max - min)) * 100
}

/**
 * Orders the candidates. Each criterion is scaled within the list, so a weight of 0 really ignores it.
 * An unknown price or age counts as the worst of the list rather than as a bargain.
 */
export function rank(matches: TwinMatch[], byId: Map<number, Player>, w: Weights): Candidate[] {
  if (matches.length === 0) return []
  const prices = matches.map((m) => m.player.marketValue).filter((v): v is number => v != null)
  const ages = matches.map((m) => m.player.age).filter((v): v is number => v != null)
  const style = scale(matches.map((m) => m.score), true)
  const price = prices.length ? scale(prices, false) : () => 0
  const age = ages.length ? scale(ages, false) : () => 0
  const sum = w.style + w.price + w.age || 1
  return matches
    .map((match) => {
      const parts = {
        style: style(match.score),
        price: match.player.marketValue == null ? 0 : price(match.player.marketValue),
        age: match.player.age == null ? 0 : age(match.player.age),
      }
      const total = (parts.style * w.style + parts.price * w.price + parts.age * w.age) / sum
      return { match, parts, total, player: match.player.id == null ? undefined : byId.get(match.player.id) }
    })
    .sort((a, b) => b.total - a.total || b.match.score - a.match.score)
}

/** The largest differences between the two profiles, in words, for the "to check" part of the note. */
export function gaps(match: TwinMatch, count = 2): string[] {
  return [...match.breakdown]
    .map((b) => ({ ...b, gap: b.twinPercentile - b.targetPercentile }))
    .filter((b) => Math.abs(b.gap) >= 10)
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    .slice(0, count)
    .map((b) => `${inline(b.label)} : ${num(b.twinValue, 2)} par 90 min contre ${num(b.targetValue, 2)}`)
}

/** The decision note as plain text, to paste in an e-mail. Facts only: no wording the data does not support. */
export function noteText(leaving: { name: string; club?: string; marketValue?: number }, list: Candidate[], budget: number): string {
  const [first, ...others] = list
  const p = first.match.player
  const saved = leaving.marketValue != null && p.marketValue != null ? leaving.marketValue - p.marketValue : null
  const check = gaps(first.match)
  return [
    `NOTE DE DÉCISION : remplacer ${leaving.name}${leaving.club ? ` (${leaving.club})` : ''}`,
    '',
    `Budget : ${budget ? `${money(budget)} maximum` : 'sans limite'}. Valeur du joueur qui part : ${money(leaving.marketValue)}.`,
    '',
    `Premier choix : ${p.name}, ${[inline(roleLabel(p.subPosition ?? p.position)), p.club, p.age != null && `${p.age} ans`].filter(Boolean).join(', ')}.`,
    `- Profil commun : ${num(first.match.score, 1)} %`,
    `- Valeur : ${money(p.marketValue)}${saved && saved > 0 ? `, soit ${money(saved)} de moins` : ''}`,
    first.player?.fairValue != null && `- Juste valeur estimée : ${money(first.player.fairValue)}`,
    first.player?.contractExpiration && `- Fin de contrat : ${day(first.player.contractExpiration)}`,
    check.length > 0 && `- À vérifier en vidéo : ${check.join(' ; ')}`,
    '',
    others.length > 0 && 'Autres pistes :',
    ...others.slice(0, 2).map((c) => `- ${c.match.player.name} (${c.match.player.club ?? 'club inconnu'}), ${money(c.match.player.marketValue)}, ${num(c.match.score, 1)} % de profil commun`),
    '',
    'Statistiques par 90 minutes, saison 2024–25. Salaire, indemnités et état de santé non compris.',
  ].filter((l): l is string => typeof l === 'string').join('\n')
}
