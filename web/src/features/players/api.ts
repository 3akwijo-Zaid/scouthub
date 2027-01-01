import { api } from '@/lib/api'

export type ValueSignal = 'UNDERVALUED' | 'OVERVALUED' | 'FAIR'

/** Player as returned by GET /players and GET /players/{id}; null fields are omitted by the API. */
export interface Player {
  id: number
  name: string
  position?: string | null
  subPosition?: string | null
  clubId?: number | null
  club?: string | null
  league?: string | null
  nationality?: string | null
  birthDate?: string | null
  countryOfBirth?: string | null
  foot?: string | null
  heightCm?: number | null
  contractExpiration?: string | null
  age?: number | null
  marketValue?: number | null
  /** Estimate of FotMob, for those Transfermarkt's export does not have. */
  estimatedValue?: number | null
  shirtNumber?: number | null
  fairValue?: number | null
  signal?: ValueSignal | string | null
  minutes?: number | null
  goalsP90?: number | null
  assistsP90?: number | null
  xgP90?: number | null
  progPassesP90?: number | null
  progCarriesP90?: number | null
  tacklesP90?: number | null
  interceptionsP90?: number | null
  dribblesP90?: number | null
  /** Season described by the minutes and the per-90 figures. */
  statsSeason?: string | null
}

interface PlayerPage {
  content: Player[]
  totalItems: number
  page: number
  pageSize: number
}

const PAGE_SIZE = 100
const MAX_CONCURRENT_PAGES = 4

/** Fetch every player page (the API caps pages at 100) so the UI can filter and compare cohorts. */
export async function allPlayers(signal?: AbortSignal): Promise<Player[]> {
  const first = await api.get<PlayerPage>('/players', { params: { page: 0, size: PAGE_SIZE }, signal })
  const firstContent = Array.isArray(first.data.content) ? first.data.content : []
  const total = Number.isFinite(first.data.totalItems) ? first.data.totalItems : firstContent.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  if (firstContent.length === 0 || pageCount === 1 || firstContent.length < PAGE_SIZE) {
    return uniqueById(firstContent)
  }

  const pages = Array.from({ length: pageCount - 1 }, (_, index) => index + 1)
  const rest = await mapWithConcurrency(pages, MAX_CONCURRENT_PAGES, async (page) => {
    const { data } = await api.get<PlayerPage>('/players', { params: { page, size: PAGE_SIZE }, signal })
    return Array.isArray(data.content) ? data.content : []
  })
  return uniqueById([...firstContent, ...rest.flat()])
}

function uniqueById(players: Player[]): Player[] {
  const seen = new Set<number>()
  return players.filter((player) => {
    if (seen.has(player.id)) return false
    seen.add(player.id)
    return true
  })
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await worker(items[index])
    }
  })
  await Promise.all(workers)
  return results
}

/** Minimal player used by the search box. */
export type PlayerHit = Pick<Player, 'id' | 'name' | 'position' | 'subPosition' | 'club' | 'league' | 'age' | 'marketValue'>

export async function searchPlayers(q: string): Promise<PlayerHit[]> {
  const { data } = await api.get<PlayerPage>('/players', { params: { q, size: 8, sort: 'marketValue', direction: 'desc' } })
  return data.content
}

export async function getPlayer(id: number): Promise<Player> {
  const { data } = await api.get<Player>(`/players/${id}`)
  return data
}
