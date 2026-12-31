import { api } from '@/lib/api'

/** GET /watchlist: a player of the user's shortlist and what changed since he was added. */
export type PipelineStatus = 'TO_WATCH' | 'CONTACTED' | 'NEGOTIATING' | 'SIGNED' | 'DISMISSED'
export type PipelinePriority = 'LOW' | 'MEDIUM' | 'HIGH'

export interface WatchItem {
  playerId: number
  name: string
  position?: string
  club?: string
  league?: string
  age?: number
  marketValue?: number
  followedValue?: number
  valueChangePct?: number
  /** Goals + assists per 90. */
  form?: number
  followedForm?: number
  valueThresholdPct: number
  followedAt: string
  contractExpiration?: string | null
  status?: PipelineStatus
  priority?: PipelinePriority
  tags?: string[]
  note?: string | null
  statusChangedAt?: string
  nextMatch?: MatchInfo
}

export interface WatchPatch {
  valueThresholdPct?: number
  status?: PipelineStatus
  priority?: PipelinePriority
  tags?: string[]
  note?: string
}

export const patchWatch = async (playerId: number, patch: WatchPatch) => {
  await api.patch(`/watchlist/${playerId}`, patch)
}

export type AlertKind = 'VALUE_UP' | 'VALUE_DOWN' | 'FORM_UP' | 'FORM_DOWN' | 'GOAL' | 'YELLOW' | 'RED' | 'MATCH' | 'RESULT'

/** A match seen from one player. No goals: still to play. No kick-off: the league has not set the time. */
export interface MatchInfo {
  id: number
  homeClubId: number
  home: string
  awayClubId: number
  away: string
  homeGoals?: number
  awayGoals?: number
  day: string
  kickoff?: string
  atHome: boolean
  minute?: number
}

export interface AlertItem {
  id: number
  /** Absent for the news of a team: `club` names it. */
  playerId?: number
  playerName?: string
  club?: string
  kind: AlertKind
  message?: string
  oldValue?: number
  newValue?: number
  changePct?: number
  createdAt: string
  read: boolean
  match?: MatchInfo
}

export interface AlertPage {
  content: AlertItem[]
  totalItems: number
  unread: number
}

export const getWatchlist = async () => (await api.get<WatchItem[]>('/watchlist')).data

export const putWatch = async (playerId: number, valueThresholdPct?: number) => {
  await api.put(`/watchlist/${playerId}`, valueThresholdPct ? { valueThresholdPct } : {})
}

export const deleteWatch = async (playerId: number) => { await api.delete(`/watchlist/${playerId}`) }

export const getAlerts = async (size = 50) => (await api.get<AlertPage>('/alerts', { params: { page: 0, size } })).data

export const getUnread = async () => (await api.get<{ unread: number }>('/alerts/unread-count')).data.unread

export const postRead = async (id: number) => { await api.post(`/alerts/${id}/read`) }

export const postReadAll = async () => { await api.post('/alerts/read-all') }
