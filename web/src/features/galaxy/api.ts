import { AxiosError } from 'axios'
import { api, toApiError } from '@/lib/api'
import type { GalaxyCluster, GalaxyPlayer, GalaxyResponse } from './types'

/** GET /galaxy: deterministic UMAP + HDBSCAN projection joined with player context. */
export async function getGalaxy(signal?: AbortSignal): Promise<GalaxyResponse> {
  const { data } = await api.get<GalaxyResponse>('/galaxy', { signal })
  if (!data || !Array.isArray(data.players)) {
    throw new Error('Le service Galaxy a renvoyé une réponse invalide.')
  }

  const players = data.players.filter(isPlayer)
  const clusters = (Array.isArray(data.clusters) ? data.clusters : []).filter(isCluster)
  const noiseCount = players.filter((player) => player.cluster === -1).length

  return {
    modelVersion: typeof data.modelVersion === 'string' ? data.modelVersion : 'galaxy-v1',
    method: typeof data.method === 'string' ? data.method : 'umap+hdbscan',
    minMinutes: Number.isFinite(data.minMinutes) ? data.minMinutes : 450,
    features: Array.isArray(data.features) ? data.features.filter((feature) => typeof feature === 'string') : [],
    noiseCount,
    clusters,
    players,
  }
}

function isPlayer(player: GalaxyPlayer | null | undefined): player is GalaxyPlayer {
  return player != null
    && typeof player.id === 'number'
    && typeof player.name === 'string'
    && Number.isFinite(player.x)
    && Number.isFinite(player.y)
    && typeof player.cluster === 'number'
}

function isCluster(cluster: GalaxyCluster | null | undefined): cluster is GalaxyCluster {
  return cluster != null
    && typeof cluster.id === 'number'
    && Number.isFinite(cluster.size)
    && Array.isArray(cluster.topFeatures)
}

export function galaxyErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) return toApiError(error).message
  if (error instanceof Error) return error.message
  return 'Une erreur inattendue est survenue.'
}
