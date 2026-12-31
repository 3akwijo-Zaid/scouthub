import { api, toApiError } from '@/lib/api'
import type { ScoutedProfile, TwinFilters, TwinResponse } from './types'

const LIMIT = 12

function params(filters: TwinFilters, limit = LIMIT) {
  return {
    position: filters.position || undefined,
    maxAge: filters.maxAge || undefined,
    maxValue: filters.maxValue || undefined,
    excludeOwnClub: filters.excludeOwnClub || undefined,
    unknownValue: filters.unknownValue || undefined,
    limit,
  }
}

export async function twinsForPlayer(id: number, filters: TwinFilters, limit?: number): Promise<TwinResponse> {
  const { data } = await api.get<TwinResponse>(`/twins/players/${id}`, { params: params(filters, limit) })
  return data
}

export async function twinsForProfile(profile: ScoutedProfile, filters: TwinFilters): Promise<TwinResponse> {
  const { data } = await api.post<TwinResponse>('/twins/search', profile, { params: params(filters) })
  return data
}

export function errorMessage(error: unknown): string {
  return toApiError(error).message
}
