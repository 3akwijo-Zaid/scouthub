/** Shapes of GET /galaxy (see docs/api/openapi.yaml). Optional fields are omitted by the API when unknown. */

export type MetricKey =
  | 'goalsP90'
  | 'assistsP90'
  | 'xgP90'
  | 'progPassesP90'
  | 'progCarriesP90'
  | 'tacklesP90'
  | 'interceptionsP90'
  | 'dribblesP90'

export const METRICS: { key: MetricKey; label: string; feature: string }[] = [
  { key: 'goalsP90', label: 'Buts', feature: 'goals_p90' },
  { key: 'assistsP90', label: 'Passes décisives', feature: 'assists_p90' },
  { key: 'xgP90', label: 'xG', feature: 'xg_p90' },
  { key: 'progPassesP90', label: 'Passes progressives', feature: 'prog_passes_p90' },
  { key: 'progCarriesP90', label: 'Conduites progressives', feature: 'prog_carries_p90' },
  { key: 'tacklesP90', label: 'Tacles', feature: 'tackles_p90' },
  { key: 'interceptionsP90', label: 'Interceptions', feature: 'interceptions_p90' },
  { key: 'dribblesP90', label: 'Dribbles réussis', feature: 'dribbles_p90' },
]

export interface GalaxyCluster {
  id: number
  size: number
  dominantPosition?: string | null
  topFeatures: string[]
}

export interface GalaxyPlayer {
  id: number
  name: string
  position?: string | null
  subPosition?: string | null
  club?: string | null
  league?: string | null
  age?: number | null
  marketValue?: number | null
  minutes?: number | null
  x: number
  y: number
  /** HDBSCAN group id, or -1 for density noise (atypical profile). */
  cluster: number
  goalsP90?: number | null
  assistsP90?: number | null
  xgP90?: number | null
  progPassesP90?: number | null
  progCarriesP90?: number | null
  tacklesP90?: number | null
  interceptionsP90?: number | null
  dribblesP90?: number | null
}

export interface GalaxyResponse {
  modelVersion: string
  method: string
  minMinutes: number
  features: string[]
  noiseCount: number
  clusters: GalaxyCluster[]
  players: GalaxyPlayer[]
}
