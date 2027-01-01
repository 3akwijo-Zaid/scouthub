import { inline, positionsLabel, roleLabel } from '@/lib/format'
import { METRICS, type GalaxyCluster, type GalaxyPlayer, type MetricKey } from './types'

interface PositionMeta {
  label: string
  hex: string
  rgb: [number, number, number]
}

export const POSITION_ORDER = ['Attack', 'Midfield', 'Defender'] as const

/** Lights on a dark map: brighter than the chart colours, and told apart by lightness as well as hue. */
const COLORS: Record<string, string> = { Attack: '#ffb84d', Midfield: '#35e07f', Defender: '#6f9dff' }
const OTHER = '#9cacd0'

export function positionMeta(position?: string | null): PositionMeta {
  const hex = COLORS[position ?? ''] ?? OTHER
  return {
    label: position ? positionsLabel(position) : 'Poste non renseigné',
    hex,
    rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number],
  }
}

/** A named area of the map. */
export interface Zone {
  id: number
  name: string
  text: string
  x: number
  y: number
  size: number
  position?: string | null
  /** The statistic that most defines the archetype, used as the vertical axis of its matrix. */
  signature?: MetricKey
}

type Means = Record<MetricKey, number>

/** What a group is known for on the pitch, from its averages in standard deviations. First match wins. */
const STYLES: { name: string; when: (m: Means, position?: string | null) => boolean }[] = [
  { name: 'Finisseurs', when: (m) => m.goalsP90 >= 1.2 && m.xgP90 >= 1.2 },
  { name: 'Créateurs dribbleurs', when: (m) => m.assistsP90 >= 1.5 && m.dribblesP90 >= 1 && m.progCarriesP90 >= 1 },
  { name: 'Sentinelles', when: (m) => m.tacklesP90 >= 0.6 && m.interceptionsP90 >= 0.5 && m.progPassesP90 >= 0.75 },
  { name: 'Meneurs de jeu', when: (m) => m.assistsP90 >= 1 && m.progPassesP90 >= 0.75 },
  { name: 'Récupérateurs', when: (m) => m.tacklesP90 >= 1 },
  { name: 'Stoppeurs', when: (m) => m.tacklesP90 >= 0.5 && m.interceptionsP90 >= 0.5 },
  { name: 'Relanceurs', when: (m) => m.progPassesP90 >= 0.75 },
  { name: 'Porteurs de balle', when: (m) => m.progCarriesP90 >= 1 },
  { name: 'Attaquants mobiles', when: (m) => m.xgP90 >= 0.5 && m.interceptionsP90 <= -0.8 },
  { name: 'Défenseurs de surface', when: (m) => m.progPassesP90 <= -0.6 && m.progCarriesP90 <= -0.8 },
  { name: 'Défenseurs posés', when: (m) => m.tacklesP90 <= -0.3 && m.dribblesP90 <= -0.6 },
  {
    name: 'Verrous',
    when: (m, position) => position === 'Defender' && m.tacklesP90 <= 0.2 && m.interceptionsP90 <= 0 && m.progPassesP90 <= -0.3,
  },
  {
    name: 'Équilibristes',
    when: (m, position) => position === 'Midfield' && Object.values(m).every((z) => Math.abs(z) < 0.8),
  },
]

/** Names the groups from the players in them, so a retrained map keeps meaningful names. */
export function buildZones(clusters: GalaxyCluster[], players: GalaxyPlayer[]): Zone[] {
  const stats = Object.fromEntries(METRICS.map(({ key }) => {
    const values = players.map((p) => p[key]).filter((v): v is number => v != null)
    const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1)
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length || 1)) || 1
    return [key, { mean, sd }]
  })) as Record<MetricKey, { mean: number; sd: number }>
  const used = new Map<string, number>()

  return clusters.flatMap((c) => {
    const members = players.filter((p) => p.cluster === c.id)
    if (members.length === 0) return []
    const means = Object.fromEntries(METRICS.map(({ key }) => [key, members.reduce((sum, p) => sum + ((p[key] ?? stats[key].mean) - stats[key].mean) / stats[key].sd, 0) / members.length])) as Means
    const ranked = [...METRICS].sort((a, b) => means[b.key] - means[a.key]).map((m) => m.key)
    const strong = ranked.slice(0, 2).map((k) => inline(METRICS.find((m) => m.key === k)!.label)).join(' et ')
    // the signature is what makes the archetype: progression feeds the horizontal axis already
    const signature = ranked.find((k) => k !== 'progPassesP90' && k !== 'progCarriesP90') ?? ranked[0]

    const byMetric: Record<MetricKey, string> = {
      goalsP90: 'Buteurs',
      assistsP90: 'Créateurs',
      xgP90: 'Renards des surfaces',
      progPassesP90: 'Relanceurs',
      progCarriesP90: 'Porteurs de balle',
      tacklesP90: 'Récupérateurs',
      interceptionsP90: 'Intercepteurs',
      dribblesP90: 'Dribbleurs',
    }
    const byMetricDef: Record<MetricKey, string> = {
      goalsP90: 'Défenseurs buteurs',
      assistsP90: 'Défenseurs créateurs',
      xgP90: 'Défenseurs offensifs',
      progPassesP90: 'Relanceurs défensifs',
      progCarriesP90: 'Porteurs défensifs',
      tacklesP90: 'Stoppeurs',
      interceptionsP90: 'Gardiens de ligne',
      dribblesP90: 'Défenseurs dribbleurs',
    }

    const styleName = STYLES.find((s) => s.when(means, c.dominantPosition))?.name
    const candidates = [
      styleName,
      c.dominantPosition === 'Defender' ? byMetricDef[signature] : byMetric[signature],
      c.dominantPosition === 'Defender' ? byMetricDef[ranked[0]] : byMetric[ranked[0]],
      c.dominantPosition === 'Defender' ? byMetricDef[ranked[1]] : byMetric[ranked[1]],
      byMetric[signature],
      ...ranked.map((k) => byMetric[k]),
    ].filter((v): v is string => Boolean(v))

    let name = `Groupe ${c.id + 1}`
    for (const cand of candidates) {
      if (!used.has(cand)) { name = cand; break; }
    }
    if (used.has(name)) {
      // last resort: pick first unused metric label combo
      for (const k of ranked) {
        const cand = c.dominantPosition === 'Defender' ? byMetricDef[k] : byMetric[k]
        if (!used.has(cand)) { name = cand; break; }
      }
    }
    // absolute fallback (should be rare): append role context, not number
    if (used.has(name)) {
      const role = mostCommon(members.map((p) => p.subPosition ?? p.position))
      const roleName = inline(roleLabel(role))
      const cand = roleName ? `${name} ${roleName}` : name
      if (!used.has(cand)) name = cand
    }
    used.set(name, (used.get(name) ?? 0) + 1)
    const role = mostCommon(members.map((p) => p.subPosition ?? p.position))
    return [{
      id: c.id,
      name,
      text: `Surtout au poste « ${inline(roleLabel(role))} ». Au-dessus des autres en ${strong}.`,
      signature,
      x: median(members.map((p) => p.x)),
      y: median(members.map((p) => p.y)),
      size: members.length,
      position: c.dominantPosition,
    }]
  })
}

function mostCommon(values: (string | null | undefined)[]): string {
  const counts = new Map<string, number>()
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
