import { api } from '@/lib/api'
import type { Verdict } from '@/features/observations/api'

export type RequestStatus = 'OPEN' | 'DONE' | 'DECLINED'

/** GET /observation-requests: a recruiter asks a scout to go and see a player. */
export interface ObservationRequest {
  id: number
  playerId: number
  playerName: string
  playerRole?: string
  club?: string
  matchLabel?: string
  /** yyyy-mm-dd */
  dueOn?: string
  question?: string
  status: RequestStatus
  reason?: string
  observationId?: number
  verdict?: Verdict
  note?: string
  requester: string
  scout: string
  /** True when the reader is the scout. */
  received: boolean
  createdAt: string
  closedAt?: string
}

export interface AvailableScout { id: string; name: string; open: number }
export interface NewRequest { playerId: number; scoutId: string; matchLabel?: string; dueOn?: string; question?: string }

const PATH = '/observation-requests'

export const getRequests = async () => (await api.get<ObservationRequest[]>(PATH)).data
export const getScouts = async () => (await api.get<AvailableScout[]>(`${PATH}/scouts`)).data
export const postRequest = async (body: NewRequest) => (await api.post<ObservationRequest>(PATH, body)).data
export const declineRequest = async (id: number, reason: string) => (await api.post<ObservationRequest>(`${PATH}/${id}/decline`, { reason })).data
export const cancelRequest = async (id: number) => { await api.delete(`${PATH}/${id}`) }

const DAY = 86_400_000

/** Whole days until the date, today is 0. The date has no time zone: it is read as the user's own day. */
export function daysLeft(dueOn: string, now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((new Date(`${dueOn}T00:00`).getTime() - today.getTime()) / DAY)
}

export function countdown(dueOn: string): string {
  const d = daysLeft(dueOn)
  return d < 0 ? 'En retard' : d === 0 ? 'Aujourd’hui' : d === 1 ? 'Demain' : `J-${d}`
}
