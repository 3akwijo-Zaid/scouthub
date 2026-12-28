import { api, toApiError } from '@/lib/api'
import type { ClubDashboard, LeagueDashboard, LeaguesOverview, PositionFilter } from './types'

export async function getLeagues(position: PositionFilter): Promise<LeaguesOverview> {
  const { data } = await api.get<LeaguesOverview>('/dashboards/leagues', { params: { position: position || undefined } })
  return data
}

export async function getLeague(code: string, position: PositionFilter): Promise<LeagueDashboard> {
  const { data } = await api.get<LeagueDashboard>(`/dashboards/leagues/${encodeURIComponent(code)}`, {
    params: { position: position || undefined },
  })
  return data
}

export async function getClub(id: number): Promise<ClubDashboard> {
  const { data } = await api.get<ClubDashboard>(`/dashboards/clubs/${id}`)
  return data
}

export function errorMessage(error: unknown): string {
  return toApiError(error).message
}
