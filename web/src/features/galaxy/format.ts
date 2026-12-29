import { METRICS, type GalaxyCluster, type GalaxyPlayer } from './types'

export interface PositionMeta {
  label: string
  hex: string
  rgb: [number, number, number]
}

export const POSITION_ORDER = ['Attack', 'Midfield', 'Defender'] as const

export const POSITION_META: Record<string, PositionMeta> = {
  Attack: { label: 'Attaque', hex: '#f5b342', rgb: [245, 179, 66] },
  Midfield: { label: 'Milieu', hex: '#3b6fd8', rgb: [59, 111, 216] },
  Defender: { label: 'Défenseur', hex: '#22c55e', rgb: [34, 197, 94] },
}

export const MUTED_META: PositionMeta = { label: 'Poste non renseigné', hex: '#8a9cc4', rgb: [138, 156, 196] }
export const NOISE_META: PositionMeta = { label: 'Profils atypiques', hex: '#9aa8c4', rgb: [154, 168, 196] }

const SUB_POSITION_LABELS: Record<string, string> = {
  'Centre-Back': 'Défenseur central',
  'Left-Back': 'Latéral gauche',
  'Right-Back': 'Latéral droit',
  'Defensive Midfield': 'Milieu défensif',
  'Central Midfield': 'Milieu central',
  'Attacking Midfield': 'Milieu offensif',
  'Left Midfield': 'Milieu gauche',
  'Right Midfield': 'Milieu droit',
  'Left Winger': 'Ailier gauche',
  'Right Winger': 'Ailier droit',
  'Centre-Forward': 'Avant-centre',
  'Second Striker': 'Second attaquant',
  Forward: 'Attaquant',
}

const LEAGUE_LABELS: Record<string, string> = {
  FR1: 'Ligue 1',
  ES1: 'LaLiga',
  GB1: 'Premier League',
  IT1: 'Serie A',
  L1: 'Bundesliga',
  PO1: 'Liga Portugal',
  NL1: 'Eredivisie',
  BE1: 'Pro League',
  TR1: 'Süper Lig',
}

const FEATURE_LABELS: Record<string, string> = Object.fromEntries(
  METRICS.map((metric) => [metric.feature, metric.shortLabel]),
)

export function positionMeta(position?: string | null): PositionMeta {
  if (!position) return MUTED_META
  return POSITION_META[position] ?? { label: position, hex: MUTED_META.hex, rgb: MUTED_META.rgb }
}

export function positionLabel(position?: string | null): string {
  return positionMeta(position).label
}

export function subPositionLabel(subPosition?: string | null): string | null {
  if (!subPosition) return null
  return SUB_POSITION_LABELS[subPosition] ?? subPosition
}

export function leagueLabel(code?: string | null): string {
  if (!code) return 'Championnat non renseigné'
  return LEAGUE_LABELS[code] ?? code
}

export function featureLabel(feature: string): string {
  return FEATURE_LABELS[feature] ?? feature
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('fr-FR').format(value)
}

export function formatMetric(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function formatMoney(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Non renseignée'
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value)
}

export function formatMoneyCompact(value?: number | null): string | null {
  if (value == null || !Number.isFinite(value)) return null
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatAge(age?: number | null): string {
  if (age == null || !Number.isFinite(age)) return 'Non renseigné'
  return `${age} ans`
}

export function formatMinutes(minutes?: number | null): string {
  if (minutes == null || !Number.isFinite(minutes)) return 'Non renseignées'
  return `${new Intl.NumberFormat('fr-FR').format(minutes)} min`
}

export function clusterName(clusterId: number): string {
  if (clusterId < 0) return NOISE_META.label
  return `Groupe ${clusterId + 1}`
}

export function clusterFor(player: GalaxyPlayer, clusters: GalaxyCluster[]): GalaxyCluster | undefined {
  if (player.cluster < 0) return undefined
  return clusters.find((cluster) => cluster.id === player.cluster)
}

export function clusterSummary(cluster: GalaxyCluster): string {
  const parts: string[] = []
  if (cluster.dominantPosition) parts.push(positionLabel(cluster.dominantPosition))
  const features = cluster.topFeatures.slice(0, 2).map(featureLabel)
  if (features.length) parts.push(features.join(' + '))
  return parts.join(' · ') || 'Zone dense de la carte'
}

export function clusterColor(cluster: GalaxyCluster): PositionMeta {
  if (cluster.dominantPosition && POSITION_META[cluster.dominantPosition]) {
    return POSITION_META[cluster.dominantPosition]
  }
  return MUTED_META
}
