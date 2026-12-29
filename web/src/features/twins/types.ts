/** Shapes of the /twins API (see docs/api/openapi.yaml). */

export interface TwinPlayer {
  id?: number
  name: string
  position?: string
  subPosition?: string
  club?: string
  clubId?: number
  league?: string
  age?: number
  marketValue?: number
  minutes?: number
}

export interface MetricValue {
  key: MetricKey
  label: string
  value?: number
  percentile?: number
}

export interface MetricGap {
  key: MetricKey
  label: string
  targetValue: number
  twinValue: number
  targetPercentile: number
  twinPercentile: number
}

export interface TwinMatch {
  player: TwinPlayer
  /** 0–100: 100 = same percentile on every compared metric */
  score: number
  /** twin market value / target market value */
  valueRatio?: number
  breakdown: MetricGap[]
}

export interface TwinResponse {
  target: TwinPlayer
  targetProfile: MetricValue[]
  comparedOn: MetricKey[]
  poolSize: number
  candidates: number
  twins: TwinMatch[]
}

export type MetricKey =
  | 'goalsP90'
  | 'assistsP90'
  | 'xgP90'
  | 'progPassesP90'
  | 'progCarriesP90'
  | 'tacklesP90'
  | 'interceptionsP90'
  | 'dribblesP90'

export const METRICS: { key: MetricKey; label: string; hint: string }[] = [
  { key: 'goalsP90', label: 'Buts', hint: 'ex. 0,35' },
  { key: 'assistsP90', label: 'Passes décisives', hint: 'ex. 0,15' },
  { key: 'xgP90', label: 'xG', hint: 'ex. 0,30' },
  { key: 'progPassesP90', label: 'Passes progressives', hint: 'ex. 5' },
  { key: 'progCarriesP90', label: 'Conduites progressives', hint: 'ex. 2,5' },
  { key: 'tacklesP90', label: 'Tacles', hint: 'ex. 2' },
  { key: 'interceptionsP90', label: 'Interceptions', hint: 'ex. 1,4' },
  { key: 'dribblesP90', label: 'Dribbles réussis', hint: 'ex. 1,5' },
]

export type ScoutedProfile = { name?: string; position?: string; club?: string } & Partial<Record<MetricKey, number>>

export interface TwinFilters {
  /** undefined = same position as the target, 'any' = every position */
  position?: string
  maxAge?: number
  maxValue?: number
  /** replacement mode: leave out the target's own club */
  excludeOwnClub: boolean
}
