import { api, toApiError } from '@/lib/api'
import type { PlayerHit, ScoutedProfile, TwinFilters, TwinResponse } from './types'

const LIMIT = 12

function params(filters: TwinFilters) {
  return {
    position: filters.position || undefined,
    maxAge: filters.maxAge || undefined,
    maxValue: filters.maxValue || undefined,
    excludeOwnClub: filters.excludeOwnClub || undefined,
    limit: LIMIT,
  }
}

export async function twinsForPlayer(id: number, filters: TwinFilters): Promise<TwinResponse> {
  const { data } = await api.get<TwinResponse>(`/twins/players/${id}`, { params: params(filters) })
  return data
}

export async function twinsForProfile(profile: ScoutedProfile, filters: TwinFilters): Promise<TwinResponse> {
  const { data } = await api.post<TwinResponse>('/twins/search', profile, { params: params(filters) })
  return data
}

/** Player search from the players API, for the picker. */
export async function searchPlayers(q: string): Promise<PlayerHit[]> {
  const { data } = await api.get<{ content: PlayerHit[] }>('/players', {
    params: { q, size: 8, sort: 'marketValue', direction: 'desc' },
  })
  return data.content
}

export function errorMessage(error: unknown): string {
  return toApiError(error).message
}
