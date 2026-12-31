import type { Zone } from './format'
import { METRICS, type GalaxyPlayer, type MetricKey } from './types'

/** Horizontal axis of every matrix: how far up the pitch the player takes the ball. */
export const PROGRESSION: MetricKey[] = ['progPassesP90', 'progCarriesP90']

export interface MatrixStar {
  player: GalaxyPlayer
  /** World coordinates on the galaxy map. */
  x: number
  y: number
  pct: Partial<Record<MetricKey, number>>
  /** Ball progression percentile inside the zone, 0 = stays back, 1 = drives the ball forward. */
  progPct: number
  /** Percentile of the zone's signature statistic inside the zone. */
  sigPct: number
  sigKey: MetricKey
  /** Mean of the two axis percentiles: decides the leaders. */
  score: number
}

export interface MatrixLeader {
  player: GalaxyPlayer
  star: MatrixStar
  pct: number
  /** World position of the name pill, de-collided against the other leaders. */
  x: number
  y: number
}

export interface GalaxyMatrix {
  zoneId: number
  center: { x: number; y: number }
  /** Half width of the matrix, in world units. */
  side: number
  /** Half height; taller on phones so the group fills the map instead of floating in a square. */
  sideY: number
  xLabel: string
  yLabel: string
  stars: Map<number, MatrixStar>
  /** Best players of the zone, placed close to the outer edge. */
  leaders: MatrixLeader[]
  leaderIds: Set<number>
}

export const MATRIX_SIDE = 1.68
/** Extra world space kept around the matrix so titles and leader names breathe. */
export const MATRIX_PAD = 0.72
const TALL = 1.42
const LEADERS = 3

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
 * Rearranges the stars of one zone into a strengths matrix that reads like a pitch:
 * left to right is ball progression (progressive passes and carries combined), bottom
 * to top is the statistic that defines the archetype. Both axes are percentiles inside
 * the zone, so the shape stays readable whatever the cluster.
 */
export function buildMatrix(zone: Zone, members: GalaxyPlayer[], tall = false): GalaxyMatrix {
  const sideY = MATRIX_SIDE * (tall ? TALL : 1)
  const pctByMetric = Object.fromEntries(METRICS.map(({ key }) => [key, percentiles(members, key)])) as Record<MetricKey, Map<number, number>>
  const sigKey = zone.signature ?? 'xgP90'
  const yLabel = METRICS.find((m) => m.key === sigKey)?.label ?? sigKey

  const stars = new Map<number, MatrixStar>()
  for (const player of members) {
    const pct: Partial<Record<MetricKey, number>> = {}
    for (const { key } of METRICS) {
      const value = pctByMetric[key].get(player.id)
      if (value !== undefined) pct[key] = value
    }
    const known = PROGRESSION.map((key) => pct[key]).filter((v): v is number => v !== undefined)
    const progPct = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0.5
    const sigPct = pct[sigKey] ?? 0.5
    // percentiles 0..1 become offsets -0.82..+0.82 of the half side, so stars keep a margin
    const x = zone.x + (progPct * 1.64 - 0.82) * MATRIX_SIDE + jitter(player.id, 1) * 0.05
    const y = zone.y - (sigPct * 1.64 - 0.82) * sideY + jitter(player.id, 2) * 0.05
    stars.set(player.id, {
      player, x, y, pct, progPct, sigPct, sigKey, score: (progPct + sigPct) / 2,
    })
  }

  const top = [...stars.values()]
    .sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name, 'fr'))
    .slice(0, LEADERS)
  const leaders: MatrixLeader[] = []
  const placed: { x: number; y: number }[] = []
  for (const star of top) {
    const anchor = leaderAnchor(star, placed, zone, sideY)
    placed.push(anchor)
    leaders.push({ player: star.player, star, pct: star.score, x: anchor.x, y: anchor.y })
  }
  const leaderIds = new Set(leaders.map((l) => l.player.id))

  return {
    zoneId: zone.id, center: { x: zone.x, y: zone.y }, side: MATRIX_SIDE, sideY,
    xLabel: 'Progression du ballon', yLabel, stars, leaders, leaderIds,
  }
}

/** Approximate pill footprint in world units: ~140px wide, ~24px tall at the framed zoom. */
const LABEL_W = 0.85
const LABEL_H = 0.24
/** Candidate offsets tried in order: stay on the star, then hop away vertically, then sideways. */
const ANCHOR_STEPS: [number, number][] = [
  [0, 0], [0, -0.34], [0, 0.34], [-0.6, 0], [0.6, 0],
  [0, -0.68], [0, 0.68], [-1.1, 0], [1.1, 0], [0, -1.05], [0, 1.05],
]

function leaderAnchor(
  star: MatrixStar, placed: { x: number; y: number }[], zone: Zone, sideY: number,
): { x: number; y: number } {
  const minX = zone.x - MATRIX_SIDE + 0.15
  const maxX = zone.x + MATRIX_SIDE - 0.15
  const minY = zone.y - sideY + 0.15
  const maxY = zone.y + sideY - 0.15
  for (const [dx, dy] of ANCHOR_STEPS) {
    const x = Math.min(maxX, Math.max(minX, star.x + dx))
    const y = Math.min(maxY, Math.max(minY, star.y + dy))
    const free = placed.every((p) => Math.abs(p.x - x) >= LABEL_W || Math.abs(p.y - y) >= LABEL_H)
    if (free) return { x, y }
  }
  return { x: star.x, y: star.y }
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
