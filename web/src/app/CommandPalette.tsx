import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { searchPlayers, type PlayerHit } from '@/features/players/api'
import { cx, Icon } from '@/ui'

export interface PalettePage {
  to: string
  label: string
  hint: string
  keys?: string
}

export const PALETTE_PAGES: PalettePage[] = [
  { to: '/', label: 'Accueil', hint: 'Votre espace de travail', keys: 'G H' },
  { to: '/mission', label: 'Mission', hint: 'Remplacer un joueur qui part', keys: 'G M' },
  { to: '/players', label: 'Joueurs', hint: 'Chercher par poste, âge, championnat', keys: 'G J' },
  { to: '/comparer', label: 'Comparer', hint: 'Deux à quatre joueurs côte à côte', keys: 'G C' },
  { to: '/talents', label: 'One to watch', hint: 'Les moins de 18 ans qui jouent déjà', keys: 'G T' },
  { to: '/twins', label: 'Statistical Twin', hint: 'Deux joueurs face à face', keys: 'G S' },
  { to: '/galaxy', label: 'Player Galaxy', hint: 'La carte des styles de jeu', keys: 'G G' },
  { to: '/shortlist', label: 'Shortlist', hint: 'Vos cibles et leur pipeline' },
  { to: '/copilot', label: 'Copilot', hint: 'Interroger les rapports des scouts' },
  { to: '/dashboards', label: 'Clubs et ligues', hint: 'Valeur, âge et contrats des effectifs', keys: 'G D' },
  { to: '/datasets', label: 'Cohortes', hint: 'Importer et contrôler des fichiers', keys: 'G K' },
  { to: '/qualite', label: 'Qualité des données', hint: 'Fraîcheur et couverture' },
  { to: '/glossaire', label: 'Glossaire', hint: 'Le sens des chiffres' },
  { to: '/profile', label: 'Mon compte', hint: 'Profil et mot de passe' },
]

interface Entry {
  id: string
  label: string
  detail: string
  to: string
}

/** Ctrl/Cmd+K: jump to a page or straight to a player. Arrow keys move, Enter opens, Escape closes. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [players, setPlayers] = useState<PlayerHit[]>([])
  const [searching, setSearching] = useState(false)
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setPlayers([])
    setCursor(0)
    const t = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (q.length < 2) { setPlayers([]); setSearching(false); return }
    let live = true
    setSearching(true)
    const t = setTimeout(() => {
      searchPlayers(q).then((hits) => { if (live) { setPlayers(hits); setSearching(false) } })
        .catch(() => { if (live) { setPlayers([]); setSearching(false) } })
    }, 180)
    return () => { live = false; clearTimeout(t) }
  }, [query, open])

  const entries = useMemo<Entry[]>(() => {
    const q = query.trim().toLowerCase()
    const pages = PALETTE_PAGES.filter((p) => !q || `${p.label} ${p.hint}`.toLowerCase().includes(q))
      .map((p) => ({ id: `page-${p.to}`, label: p.label, detail: p.hint, to: p.to }))
    const people = players.map((p) => ({
      id: `player-${p.id}`, label: p.name, to: `/players/${p.id}`,
      detail: [p.club, p.league].filter(Boolean).join(' · ') || 'Fiche joueur',
    }))
    return [...people, ...pages]
  }, [query, players])

  useEffect(() => { setCursor(0) }, [query, players.length])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(entries.length - 1, c + 1)) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)) }
      else if (e.key === 'Enter') {
        const entry = entries[cursor]
        if (entry) { e.preventDefault(); navigate(entry.to); onClose() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, entries, cursor, navigate, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-bg/70 p-4 pt-[12vh] backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Palette de commandes"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line/30 bg-surface shadow-2xl shadow-black/60">
        <div className="flex items-center gap-3 border-b border-line/20 px-4">
          <Icon name="search" className="h-5 w-5 text-muted" />
          <input ref={inputRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Aller à une page ou chercher un joueur…" aria-label="Commande ou joueur"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-muted" />
          <kbd className="hidden rounded border border-line/40 px-1.5 text-note text-muted sm:inline">Échap</kbd>
        </div>
        <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Résultats">
          {entries.length === 0 && (
            <li className="px-3 py-6 text-center text-note text-muted">
              {searching ? 'Recherche…' : 'Aucun résultat. Essayez un autre nom ou une autre page.'}
            </li>
          )}
          {entries.map((entry, i) => (
            <li key={entry.id} role="option" aria-selected={i === cursor}>
              <button type="button" onMouseEnter={() => setCursor(i)} onClick={() => { navigate(entry.to); onClose() }}
                className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === cursor ? 'bg-mist text-fg' : 'text-fg/85 hover:bg-mist')}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-raised text-note font-bold" aria-hidden="true">
                  {entry.id.startsWith('player') ? 'J' : '→'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{entry.label}</span>
                  <span className="block truncate text-note text-muted">{entry.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/20 px-4 py-2 text-note text-muted">
          <span><kbd className="rounded border border-line/40 px-1">↑</kbd> <kbd className="rounded border border-line/40 px-1">↓</kbd> naviguer</span>
          <span><kbd className="rounded border border-line/40 px-1">Entrée</kbd> ouvrir</span>
          <span><kbd className="rounded border border-line/40 px-1">/</kbd> recherche</span>
        </div>
      </div>
    </div>
  )
}

/** Global shortcuts: Ctrl/Cmd+K palette, / focuses search, g+letter jumps between pages. */
export function useGlobalShortcuts(onOpenPalette: () => void) {
  const navigate = useNavigate()
  useEffect(() => {
    let gAt = 0
    const MAP: Record<string, string> = { h: '/', m: '/mission', j: '/players', p: '/players', c: '/comparer', t: '/talents', s: '/twins', g: '/galaxy', d: '/dashboards', k: '/datasets', q: '/qualite' }
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); onOpenPalette(); return
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '/') {
        const input = document.querySelector<HTMLInputElement>('header input[type="search"]')
        if (input) { e.preventDefault(); input.focus(); input.select() }
        return
      }
      if (e.key.toLowerCase() === 'g') { gAt = Date.now(); return }
      if (Date.now() - gAt < 900) {
        const to = MAP[e.key.toLowerCase()]
        if (to) { e.preventDefault(); navigate(to) }
        gAt = 0
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, onOpenPalette])
}
