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

export interface Match extends Omit<MatchInfo, 'atHome' | 'minute'> {
  season: string
  league: string
  matchday?: number
  /** A team or a player the reader follows is in it. */
  mine: boolean
  events: MatchEvent[]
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

export const getMatches = async (from: string, to: string) => (await api.get<Match[]>('/matches', { params: { from, to } })).data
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
