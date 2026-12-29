import { create } from 'zustand'
import { toApiError } from '@/lib/api'
import { allPlayers, type Player } from './api'

interface PlayersState {
  players: Player[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string
  /** Ids of the last result list, in order: lets a dossier offer previous and next. */
  results: number[]
  /** The search those results came from, to go back to it. */
  resultsPath: string
  load: (force?: boolean) => void
  setResults: (ids: number[], path: string) => void
}

/** Every player, loaded once and shared by the search, the dossiers and the home page. */
export const usePlayers = create<PlayersState>((set, get) => ({
  players: [],
  status: 'idle',
  error: '',
  results: [],
  resultsPath: '/players',
  load: (force = false) => {
    const { status } = get()
    if (status === 'loading' || (status === 'ready' && !force)) return
    set({ status: 'loading', error: '' })
    allPlayers()
      .then((players) => set({ players, status: 'ready' }))
      .catch((e: unknown) => {
        const { status: code, message } = toApiError(e)
        set({ status: 'error', error: code === null ? 'Les joueurs n’ont pas pu être chargés : le serveur est injoignable.' : `Les joueurs n’ont pas pu être chargés. ${message}` })
      })
  },
  setResults: (results, resultsPath) => set({ results, resultsPath }),
}))
