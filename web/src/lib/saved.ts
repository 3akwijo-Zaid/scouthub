import { create } from 'zustand'

/** Saved searches and chart views, kept per user in this browser. */
export type SavedKind = 'players' | 'shortlist' | 'dataset' | 'galaxy'

export interface SavedItem {
  id: string
  kind: SavedKind
  label: string
  path: string
  createdAt: string
}

interface SavedState {
  owner: string | null
  items: SavedItem[]
  load: (owner: string) => void
  save: (item: Omit<SavedItem, 'id' | 'createdAt'>) => SavedItem
  remove: (id: string) => void
  restore: (item: SavedItem) => void
}

const keyFor = (owner: string) => `scouthub.saved.${owner}`

function read(owner: string): SavedItem[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(keyFor(owner)) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((v): v is SavedItem => typeof v?.id === 'string' && typeof v?.path === 'string' && /^\/(?!\/)/.test(v.path))
  } catch { return [] }
}

function write(owner: string | null, items: SavedItem[]) {
  if (!owner) return
  try { localStorage.setItem(keyFor(owner), JSON.stringify(items)) } catch { /* private mode */ }
}

export const useSaved = create<SavedState>((set, get) => ({
  owner: null,
  items: [],
  load: (owner) => set({ owner, items: read(owner) }),
  save: (item) => {
    const existing = get().items.find((i) => i.kind === item.kind && i.path === item.path)
    if (existing) return existing
    const created: SavedItem = { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString() }
    const items = [created, ...get().items].slice(0, 30)
    set({ items })
    write(get().owner, items)
    return created
  },
  remove: (id) => {
    const items = get().items.filter((i) => i.id !== id)
    set({ items })
    write(get().owner, items)
  },
  restore: (item) => {
    if (get().items.some((i) => i.id === item.id)) return
    const items = [item, ...get().items].slice(0, 30)
    set({ items })
    write(get().owner, items)
  },
}))

export function savedFor(kind: SavedKind): SavedItem[] {
  return useSaved((s) => s.items).filter((i) => i.kind === kind)
}
