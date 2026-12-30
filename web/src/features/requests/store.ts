import { create } from 'zustand'
import { toApiError } from '@/lib/api'
import { getRequests, type ObservationRequest } from './api'

interface RequestsState {
  items: ObservationRequest[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string
  load: () => Promise<void>
  /** Adds one, or replaces it after an answer of the server. */
  put: (r: ObservationRequest) => void
  remove: (id: number) => void
  reset: () => void
}

/** Requests sent and received: read by the bar, the home page, the player page and /demandes. */
export const useRequests = create<RequestsState>((set, get) => ({
  items: [], status: 'idle', error: '',
  load: async () => {
    if (get().status !== 'ready') set({ status: 'loading' })
    try {
      set({ items: await getRequests(), status: 'ready', error: '' })
    } catch (e) {
      set({ status: 'error', error: toApiError(e).message })
    }
  },
  put: (r) => set(({ items }) => ({ items: items.some((i) => i.id === r.id) ? items.map((i) => (i.id === r.id ? r : i)) : [r, ...items] })),
  remove: (id) => set(({ items }) => ({ items: items.filter((i) => i.id !== id) })),
  reset: () => set({ items: [], status: 'idle', error: '' }),
}))

/** What the user still has to go and see. */
export const useToSee = () => useRequests((s) => s.items.filter((i) => i.received && i.status === 'OPEN').length)
