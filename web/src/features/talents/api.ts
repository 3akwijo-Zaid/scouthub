import { api } from '@/lib/api'

/** GET /talents: young players of the season, ranked (docs/api/openapi.yaml). */
export interface Talent {
  id: number
  name: string
  age: number
  nationality?: string
  position: string
  subPosition?: string
  club?: string
  clubId?: number
  league?: string
  marketValue?: number
  matches: number
  starts: number
  minutes: number
  goals: number
  assists: number
  /** 0 to 100. */
  score: number
  /** Rank of his figures among all the players of his line; absent for goalkeepers. */
  production?: number
  /** % of the minutes played by his club. */
  playingShare: number
  figures: { key: string; label: string; total: number; percentile: number }[]
  strengths: string[]
  playsLike?: { id: number; name: string; club?: string; clubId?: number; similarity: number }
}

export interface TalentPage {
  season: string | null
  talents: Talent[]
}

export interface SeasonFigures {
  season: string
  club?: string
  clubId?: number
  league?: string
  matches?: number
  starts?: number
  minutes: number
  goals?: number
  assists?: number
  shots?: number
  tacklesWon?: number
  interceptions?: number
  xg?: number
  /** Per 90 minutes, with his rank among the players of his role that season. Empty for goalkeepers. */
  stats?: { key: string; label: string; value: number; percentile?: number }[]
}

export interface PlayerSeasons {
  /** Season described by the per-90 profile. */
  statsSeason: string
  currentSeason: string | null
  seasons: SeasonFigures[]
}

/** Up to an age, or exactly that age. Very few play before 18: there, one minute is enough to be listed. */
export async function getTalents(maxAge: number, filters: { position?: string; league?: string; exact?: boolean } = {}): Promise<TalentPage> {
  const only = filters.exact ? { minAge: maxAge, minMinutes: maxAge < 18 ? 1 : 180 } : {}
  return (await api.get<TalentPage>('/talents', { params: { ...only, maxAge, limit: 40, position: filters.position || undefined, league: filters.league || undefined } })).data
}

export async function getSeasons(playerId: number): Promise<PlayerSeasons> {
  return (await api.get<PlayerSeasons>(`/players/${playerId}/seasons`)).data
}
