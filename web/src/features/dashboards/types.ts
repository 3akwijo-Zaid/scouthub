/** Shapes of the /dashboards API (see docs/api/openapi.yaml). */

export interface PlayerRow {
  id: number
  name: string
  position?: string
  subPosition?: string
  clubId?: number
  club?: string
  age?: number
  marketValue?: number
  minutes?: number
  goalsP90?: number
  assistsP90?: number
  contractExpiration?: string
}

export interface LeagueKpi {
  code: string
  name: string
  country?: string
  clubs: number
  players: number
  averageAge?: number
  totalMarketValue?: number
  medianMarketValue?: number
  under23: number
  expiringContracts: number
  mostValuable?: PlayerRow
  topScorer?: PlayerRow
}

export interface LeaguesOverview {
  leagues: LeagueKpi[]
  expiringBefore: string
}

export interface ClubRow {
  id: number
  name: string
  players: number
  averageAge?: number
  squadValue?: number
  valueRank: number
  under23: number
  expiringContracts: number
}

export interface CountRow {
  label: string
  players: number
  marketValue?: number
}

export interface LeagueDashboard {
  league: LeagueKpi
  clubs: ClubRow[]
  positions: CountRow[]
  mostValuable: PlayerRow[]
  topScorers: PlayerRow[]
  topCreators: PlayerRow[]
  expiringBefore: string
}

export interface ClubKpi {
  id: number
  name: string
  league?: string
  leagueName?: string
  country?: string
  players: number
  averageAge?: number
  squadValue?: number
  valueRank?: number
  leagueClubs: number
  under23: number
  expiringContracts: number
}

export interface ClubDashboard {
  club: ClubKpi
  positions: CountRow[]
  ageBands: CountRow[]
  squad: PlayerRow[]
  expiringBefore: string
}

/** '' = every position */
export type PositionFilter = '' | 'Attack' | 'Midfield' | 'Defender' | 'Goalkeeper'
