import { create } from 'zustand'

/** Where the user was last, so the home page can take him back. Kept per user in this browser. */
export type RecentKind = 'mission' | 'search' | 'player' | 'twins' | 'club' | 'cohort'

export interface Recent {
  kind: RecentKind
  to: string
  label: string
  detail?: string
}

const MAX = 12
const keyFor = (userId: string) => `scouthub.recent.${userId}`

const useStore = create<{ userId: string | null; items: Recent[] }>(() => ({ userId: null, items: [] }))

export const useRecent = () => useStore((s) => s.items)

export function loadRecent(userId: string) {
  let items: Recent[] = []
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(keyFor(userId)) ?? '[]')
    // only same-app paths: these become links
    if (Array.isArray(raw)) items = raw.filter((r: Recent) => typeof r?.to === 'string' && /^\/(?!\/)/.test(r.to) && typeof r.label === 'string')
  } catch { /* unreadable storage: start empty */ }
  useStore.setState({ userId, items })
}

export function remember(entry: Recent) {
  const { userId, items } = useStore.getState()
  if (!userId) return
  // one search is enough: the last one replaces the previous
  const next = [entry, ...items.filter((r) => r.to !== entry.to && !(entry.kind === 'search' && r.kind === 'search'))].slice(0, MAX)
  useStore.setState({ items: next })
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(next))
  } catch { /* private mode: kept for this tab only */ }
}
