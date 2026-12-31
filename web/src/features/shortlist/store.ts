import { create } from 'zustand'
import { toApiError } from '@/lib/api'
import { showToast } from '@/ui'
import {
  deleteWatch, getAlerts, getUnread, getWatchlist, patchWatch, postRead, postReadAll, putWatch, type AlertItem, type WatchItem, type WatchPatch,
} from './api'

/** Players starred in this browser before the shortlist was stored on the server. */
const OLD_PINS = 'scouthub.player-shortlist.v1'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface ShortlistState {
  items: WatchItem[]
  status: Status
  error: string
  alerts: AlertItem[]
  alertsStatus: Status
  alertsError: string
  unread: number
  /** Goals and cards playing full screen, see features/matches/Moments. */
  moments: AlertItem[]
  play: (moments: AlertItem[]) => void
  /** Players being added or removed right now. */
  busy: Record<number, boolean>
  load: () => Promise<void>
  loadAlerts: () => Promise<void>
  refreshUnread: () => Promise<void>
  toggle: (player: { id: number; name: string }) => Promise<void>
  setThreshold: (playerId: number, pct: number) => Promise<void>
  updateWatch: (playerId: number, patch: WatchPatch) => Promise<void>
  markRead: (id: number) => Promise<void>
  markAllRead: () => Promise<void>
  reset: () => void
}

const EMPTY = {
  items: [], status: 'idle' as Status, error: '', alerts: [], alertsStatus: 'idle' as Status, alertsError: '', unread: 0, moments: [] as AlertItem[], busy: {},
}

export const useShortlist = create<ShortlistState>((set, get) => ({
  ...EMPTY,

  load: async () => {
    if (get().status !== 'ready') set({ status: 'loading' })
    try {
      await importOldPins()
      set({ items: await getWatchlist(), status: 'ready', error: '' })
    } catch (e) {
      set({ status: 'error', error: toApiError(e).message })
    }
  },

  loadAlerts: async () => {
    if (get().alertsStatus !== 'ready') set({ alertsStatus: 'loading' })
    try {
      const page = await getAlerts()
      set({ alerts: page.content, unread: page.unread, alertsStatus: 'ready', alertsError: '' })
      const news = unseen(page.content)
      if (news.length && !document.hidden) get().play(news)
    } catch (e) {
      set({ alertsStatus: 'error', alertsError: toApiError(e).message })
    }
  },

  play: (moments) => { remember(moments); set({ moments }) },

  refreshUnread: async () => {
    try {
      const unread = await getUnread()
      const changed = unread !== get().unread
      set({ unread })
      // something new arrived: the values shown in the shortlist moved too
      if (changed && get().alertsStatus === 'ready') void Promise.all([get().loadAlerts(), get().load()])
    } catch { /* the badge keeps its last value; the pages show the real error */ }
  },

  toggle: async ({ id, name }) => {
    if (get().busy[id]) return
    const existing = get().items.find((i) => i.playerId === id)
    set((s) => ({ busy: { ...s.busy, [id]: true } }))
    try {
      if (existing) await deleteWatch(id)
      else await putWatch(id)
      set({ items: await getWatchlist(), status: 'ready', error: '' })
      if (existing) {
        showToast(`${name} n’est plus dans la shortlist.`, {
          label: 'Annuler',
          run: () => void putWatch(id, existing.valueThresholdPct).then(() => get().load()).catch(report),
        })
      } else {
        showToast(`${name} est dans la shortlist.`)
      }
    } catch (e) {
      report(e)
    } finally {
      set((s) => ({ busy: { ...s.busy, [id]: false } }))
    }
  },

  setThreshold: async (playerId, pct) => {
    const before = get().items
    set({ items: before.map((i) => (i.playerId === playerId ? { ...i, valueThresholdPct: pct } : i)) })
    try {
      await putWatch(playerId, pct)
    } catch (e) {
      set({ items: before })
      report(e)
    }
  },

  updateWatch: async (playerId, patch) => {
    const before = get().items
    set({ items: before.map((i) => (i.playerId === playerId ? { ...i, ...patch } as WatchItem : i)) })
    try {
      await patchWatch(playerId, patch)
      set({ items: await getWatchlist(), status: 'ready', error: '' })
    } catch (e) {
      set({ items: before })
      report(e)
    }
  },

  markRead: async (id) => {
    const alert = get().alerts.find((a) => a.id === id)
    if (!alert || alert.read) return
    set((s) => ({ alerts: s.alerts.map((a) => (a.id === id ? { ...a, read: true } : a)), unread: Math.max(0, s.unread - 1) }))
    try {
      await postRead(id)
    } catch {
      void get().loadAlerts()
    }
  },

  markAllRead: async () => {
    set((s) => ({ alerts: s.alerts.map((a) => ({ ...a, read: true })), unread: 0 }))
    try {
      await postReadAll()
    } catch (e) {
      report(e)
      void get().loadAlerts()
    }
  },

  reset: () => set(EMPTY),
}))

/** Last alert already played full screen in this browser: a goal is celebrated once. */
const PLAYED = 'scouthub.moments.v1'
const MOST = 6

function unseen(alerts: AlertItem[]): AlertItem[] {
  let last = 0
  try { last = Number(localStorage.getItem(PLAYED)) || 0 } catch { return [] }
  return alerts.filter((a) => !a.read && a.id > last && ['GOAL', 'YELLOW', 'RED'].includes(a.kind)).slice(0, MOST)
}

function remember(moments: AlertItem[]) {
  try { localStorage.setItem(PLAYED, String(Math.max(Number(localStorage.getItem(PLAYED)) || 0, ...moments.map((a) => a.id)))) } catch { /* private window */ }
}

function report(e: unknown) {
  showToast(toApiError(e).message)
}

/** Moves the old starred players to the server once, then forgets the local copy. */
async function importOldPins() {
  let ids: number[] = []
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(OLD_PINS) ?? '[]')
    if (Array.isArray(raw)) ids = raw.filter((v): v is number => Number.isInteger(v))
  } catch { /* unreadable: nothing to import */ }
  if (ids.length === 0) return
  const done = await Promise.allSettled(ids.map((id) => putWatch(id)))
  // a player removed from the base (404) is dropped; anything else is tried again next time
  const retry = ids.filter((_, i) => {
    const r = done[i]
    return r.status === 'rejected' && toApiError(r.reason).status !== 404
  })
  if (retry.length) localStorage.setItem(OLD_PINS, JSON.stringify(retry))
  else localStorage.removeItem(OLD_PINS)
}
