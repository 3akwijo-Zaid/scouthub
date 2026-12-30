import type { Zone } from './format'
import { METRICS, type GalaxyPlayer, type MetricKey } from './types'

export type FamilyId = 'finish' | 'create' | 'recover' | 'carry'

/** One quadrant of the strengths matrix: two statistics, and the corner it lives in. */
export interface MatrixFamily {
  id: FamilyId
  label: string
  x: MetricKey
  y: MetricKey
  /** -1 for left / top, +1 for right / bottom. Higher percentiles move outward from the centre. */
  sx: -1 | 1
  sy: -1 | 1
}

/** Top = attacking, bottom = defensive / carrying. Each quadrant pairs two related statistics. */
export const FAMILIES: MatrixFamily[] = [
  { id: 'finish', label: 'Finition', x: 'goalsP90', y: 'xgP90', sx: -1, sy: -1 },
  { id: 'create', label: 'Création', x: 'assistsP90', y: 'progPassesP90', sx: 1, sy: -1 },
  { id: 'recover', label: 'Récupération', x: 'tacklesP90', y: 'interceptionsP90', sx: -1, sy: 1 },
  { id: 'carry', label: 'Percussion', x: 'progCarriesP90', y: 'dribblesP90', sx: 1, sy: 1 },
]

export interface MatrixStar {
  player: GalaxyPlayer
  family: MatrixFamily
  /** World coordinates on the galaxy map. */
  x: number
  y: number
  pct: Partial<Record<MetricKey, number>>
  /** Best percentile in the whole zone, which decides the quadrant. */
  best: MetricKey
  bestPct: number
  /** Mean of the two percentiles of his quadrant, from 0 to 1. */
  quadrantPct: number
}

export interface MatrixLeader {
  player: GalaxyPlayer
  star: MatrixStar
  pct: number
}

export interface GalaxyMatrix {
  zoneId: number
  center: { x: number; y: number }
  /** Half width of the matrix, in world units. */
  side: number
  /** Half height; taller on phones so the group fills the map instead of floating in a square. */
  sideY: number
  stars: Map<number, MatrixStar>
  /** Best player of each family, placed close to the outer corner. */
  leaders: MatrixLeader[]
  leaderIds: Set<number>
}

export const MATRIX_SIDE = 1.68
/** Extra world space kept around the matrix so titles and leader names breathe. */
export const MATRIX_PAD = 0.72
const TALL = 1.42

const jitter = (id: number, salt: number): number => {
  let h = Math.imul(id ^ (salt * 0x9e3779b1), 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return ((h >>> 0) % 1000) / 999 - 0.5
}

/** Midrank percentile inside the zone, 0 for the lowest and 1 for the highest. */
function percentiles(players: GalaxyPlayer[], key: MetricKey): Map<number, number> {
  const entries = players
    .map((p) => ({ id: p.id, value: p[key] }))
    .filter((e): e is { id: number; value: number } => typeof e.value === 'number' && Number.isFinite(e.value))
    .sort((a, b) => a.value - b.value)
  const out = new Map<number, number>()
  const n = entries.length
  let start = 0
  while (start < n) {
    let end = start
    while (end + 1 < n && entries[end + 1].value === entries[start].value) end++
    const share = n > 1 ? (start + (end - start) / 2) / (n - 1) : 0.5
    for (let i = start; i <= end; i++) out.set(entries[i].id, share)
    start = end + 1
  }
  return out
}

/**
 * Rearranges the stars of one zone into a SWOT-like 2x2 matrix: each player sits in the
 * family of his best statistic, and within that family his two skills push him away from
 * the centre. Farther from the centre means better in that area.
 */
export function buildMatrix(zone: Zone, members: GalaxyPlayer[], tall = false): GalaxyMatrix {
  const sideY = MATRIX_SIDE * (tall ? TALL : 1)
  const pctByMetric = Object.fromEntries(METRICS.map(({ key }) => [key, percentiles(members, key)])) as Record<MetricKey, Map<number, number>>

  const stars = new Map<number, MatrixStar>()
  for (const player of members) {
    const pct: Partial<Record<MetricKey, number>> = {}
    for (const { key } of METRICS) {
      const value = pctByMetric[key].get(player.id)
      if (value !== undefined) pct[key] = value
    }
    // the player belongs to the family of his strongest area
    let best: MetricKey = METRICS[0].key
    let bestPct = -1
    for (const { key } of METRICS) {
      const value = pct[key]
      if (value !== undefined && value > bestPct) { best = key; bestPct = value }
    }
    if (bestPct < 0) bestPct = 0
    const family = FAMILIES.find((f) => f.x === best || f.y === best) ?? FAMILIES[0]
    const px = pct[family.x] ?? 0
    const py = pct[family.y] ?? 0
    const x = zone.x + family.sx * MATRIX_SIDE * (0.13 + 0.78 * px) + jitter(player.id, 1) * 0.055
    const y = zone.y + family.sy * sideY * (0.13 + 0.78 * py) + jitter(player.id, 2) * 0.055
    stars.set(player.id, {
      player, family, x, y, pct, best, bestPct, quadrantPct: (px + py) / 2,
    })
  }

  const leaders: MatrixLeader[] = []
  for (const family of FAMILIES) {
    const membersOfFamily = [...stars.values()]
      .filter((s) => s.family.id === family.id)
      .sort((a, b) => {
        const ap = a.pct[family.x] ?? 0
        const bp = b.pct[family.x] ?? 0
        return b.quadrantPct - a.quadrantPct || bp - ap || a.player.name.localeCompare(b.player.name, 'fr')
      })
    const top = membersOfFamily[0]
    if (top) leaders.push({ player: top.player, star: top, pct: top.quadrantPct })
  }
  const leaderIds = new Set(leaders.map((l) => l.player.id))

  return { zoneId: zone.id, center: { x: zone.x, y: zone.y }, side: MATRIX_SIDE, sideY, stars, leaders, leaderIds }
}

/** The frame and cross of the matrix, in world coordinates, for the deck.gl line layer. */
export function matrixGrid(matrix: GalaxyMatrix): { source: [number, number]; target: [number, number]; strong: boolean }[] {
  const { x: cx, y: cy } = matrix.center
  const sx = matrix.side
  const sy = matrix.sideY
  return [
    { source: [cx - sx, cy], target: [cx + sx, cy], strong: true },
    { source: [cx, cy - sy], target: [cx, cy + sy], strong: true },
    { source: [cx - sx, cy - sy], target: [cx + sx, cy - sy], strong: false },
    { source: [cx - sx, cy + sy], target: [cx + sx, cy + sy], strong: false },
    { source: [cx - sx, cy - sy], target: [cx - sx, cy + sy], strong: false },
    { source: [cx + sx, cy - sy], target: [cx + sx, cy + sy], strong: false },
  ]
}
