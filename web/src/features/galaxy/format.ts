import { inline, positionsLabel } from '@/lib/format'
import { METRICS, type GalaxyCluster } from './types'

interface PositionMeta {
  label: string
  hex: string
  rgb: [number, number, number]
}

export const POSITION_ORDER = ['Attack', 'Midfield', 'Defender'] as const

/** Same colours as the cohort charts (src/features/datasets/chartStyle.ts). */
const COLORS: Record<string, string> = { Attack: '#cf8f22', Midfield: '#128a42', Defender: '#5a8af0' }
const OTHER = '#9cacd0'

export function positionMeta(position?: string | null): PositionMeta {
  const hex = COLORS[position ?? ''] ?? OTHER
  return {
    label: position ? positionsLabel(position) : 'Poste non renseigné',
    hex,
    rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number],
  }
}

export function clusterName(id: number): string {
  return id < 0 ? 'Style à part' : `Groupe ${id + 1}`
}

/** "Attaquants, fort en buts et xG" */
export function clusterSummary(cluster: GalaxyCluster): string {
  const strong = cluster.topFeatures.slice(0, 2).map((f) => inline(METRICS.find((m) => m.feature === f)?.label ?? f)).join(' et ')
  return [cluster.dominantPosition && positionsLabel(cluster.dominantPosition), strong].filter(Boolean).join(', surtout ') || 'Profils proches'
}
