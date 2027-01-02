import { create } from 'zustand'
import type { MatchInfo } from '@/features/shortlist/api'
import { api, toApiError } from '@/lib/api'
import { clubLabel } from '@/lib/format'
import { showToast } from '@/ui'

export interface MatchEvent {
  kind: 'GOAL' | 'YELLOW' | 'RED'
  playerId: number
  playerName: string
  age?: number
  clubId: number
  minute: number
  /** The reader follows him. */
  mine: boolean
}

export interface MatchLive { state: string; displayClock?: string; clock?: number; homeGoals: number; awayGoals: number }
export interface Match extends Omit<MatchInfo, 'atHome' | 'minute'> {
  season: string
  league: string
  matchday?: number
  /** A team or a player the reader follows is in it. */
  mine: boolean
  events: MatchEvent[]
  /** Score and clock while the match is being played. */
  live?: MatchLive
}

export interface FollowedClub { id: number; name: string; league?: string; lastMatch?: MatchInfo; nextMatch?: MatchInfo }
export interface PlayerMatch { season: string; match: MatchInfo; minutes: number; goals: number; assists: number; xg?: number }
export interface FirstTime {
  kind: 'DEBUT' | 'FULL' | 'GOAL'
  playerId: number
  playerName: string
  position?: string
  age?: number
  followed: boolean
  minutes: number
  match: MatchInfo
}

export interface LineupPlayer { id?: number; internalId?: number; name: string; number?: number; pos?: string; grid?: string | null; minutes?: number; goals?: number; assists?: number }
export interface MatchLineup {
  team: { id?: number; name: string; logo?: string }
  formation?: string
  homeAway?: string
  startXI: { player: LineupPlayer }[]
  substitutes: { player: LineupPlayer }[]
  coach?: { id?: number; name?: string }
}
export interface MatchStat { key: string; name: string; home: string; away: string }
export interface MatchTimelineEvent { clock: string; kind: string; side: 'home' | 'away' | ''; text?: string; scoringPlay?: boolean; yellowCard?: boolean; redCard?: boolean; ownGoal?: boolean; substitution?: boolean; player?: string; playerId?: number; playerIn?: string; playerInId?: number; playerOut?: string; playerOutId?: number; homeScore?: number; awayScore?: number }
export interface MatchSummaryPayload { source?: string; lineups: MatchLineup[]; stats?: MatchStat[]; events?: MatchTimelineEvent[]; venue?: { name: string; city?: string }; attendance?: number; live?: MatchLive }

export const getMatches = async (from: string, to: string) => (await api.get<Match[]>('/matches', { params: { from, to } })).data
export const getMatch = async (id: number) => (await api.get<Match>(`/matches/${id}`)).data
export const getMatchSummary = async (id: number) => {
  const { data } = await api.get<MatchSummaryPayload | MatchLineup[]>(`/matches/${id}/lineups`)
  return Array.isArray(data) ? { lineups: data } : data
}
export const getPlayerMatches = async (id: number) => (await api.get<PlayerMatch[]>(`/matches/players/${id}`)).data
export const getFirstTimes = async (days = 30, limit = 24) => (await api.get<FirstTime[]>('/matches/first-times', { params: { days, limit } })).data

/** The teams the user follows. */
export const useClubs = create<{ clubs: FollowedClub[]; ready: boolean; load: () => Promise<void>; toggle: (club: { id: number; name: string }) => Promise<void> }>((set, get) => ({
  clubs: [],
  ready: false,
  load: async () => {
    try { set({ clubs: (await api.get<FollowedClub[]>('/followed-clubs')).data, ready: true }) } catch { set({ ready: true }) }
  },
  toggle: async ({ id, name }) => {
    const before = get().clubs, on = before.some((c) => c.id === id)
    set({ clubs: on ? before.filter((c) => c.id !== id) : [...before, { id, name }] })
    try {
      if (on) await api.delete(`/followed-clubs/${id}`)
      else await api.put(`/followed-clubs/${id}`)
      showToast(on ? `Vous ne suivez plus ${clubLabel(name)}.` : `Vous suivez ${clubLabel(name)}. Ses matchs et ses résultats arrivent dans vos alertes.`)
      await get().load()
    } catch (e) {
      set({ clubs: before })
      showToast(toApiError(e).message)
    }
  },
}))
