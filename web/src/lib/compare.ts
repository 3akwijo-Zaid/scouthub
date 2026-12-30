import { create } from 'zustand'
import { showToast } from '@/ui'

/** Up to four players kept side by side while browsing. Persisted in this browser. */
export interface ComparePlayer {
  id: number
  name: string
}

export const COMPARE_MAX = 4
const KEY = 'scouthub.compare.v1'

function read(): ComparePlayer[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((v): v is ComparePlayer => Number.isInteger(v?.id) && typeof v?.name === 'string').slice(0, COMPARE_MAX)
  } catch { return [] }
}

function persist(players: ComparePlayer[]) {
  try { localStorage.setItem(KEY, JSON.stringify(players)) } catch { /* private mode */ }
}

interface CompareState {
  players: ComparePlayer[]
  add: (player: ComparePlayer) => boolean
  remove: (id: number) => void
  toggle: (player: ComparePlayer) => void
  clear: () => void
  restore: (players: ComparePlayer[]) => void
}

export const useCompare = create<CompareState>((set, get) => ({
  players: read(),
  add: (player) => {
    const { players } = get()
    if (players.some((p) => p.id === player.id)) return true
    if (players.length >= COMPARE_MAX) {
      showToast(`Le comparateur garde ${COMPARE_MAX} joueurs au maximum. Retirez-en un pour ajouter ${player.name}.`)
      return false
    }
    const next = [...players, player]
    set({ players: next })
    persist(next)
    return true
  },
  remove: (id) => {
    const next = get().players.filter((p) => p.id !== id)
    set({ players: next })
    persist(next)
  },
  toggle: (player) => {
    const has = get().players.some((p) => p.id === player.id)
    if (has) get().remove(player.id)
    else get().add(player)
  },
  clear: () => {
    const before = get().players
    if (before.length === 0) return
    set({ players: [] })
    persist([])
    showToast('Comparateur vidé.', { label: 'Annuler', run: () => get().restore(before) })
  },
  restore: (players) => {
    const next = players.slice(0, COMPARE_MAX)
    set({ players: next })
    persist(next)
  },
}))
