import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { toApiError } from '@/lib/api'
import { money, playerLine } from '@/lib/format'
import { Icon, Spinner, cx } from '@/ui'
import { searchPlayers, type PlayerHit } from './api'

/** Find one player by name, from the server, with a keyboard-friendly list (combobox pattern). */
export function PlayerSearch({ onPick, value = '', label, hideLabel = false, shortcut = false, clearOnPick = false, placeholder = 'Nom d’un joueur' }: {
  onPick: (p: PlayerHit) => void
  /** Name shown in the box when the player comes from the URL. */
  value?: string
  label: string
  hideLabel?: boolean
  /** "/" anywhere on the page puts the cursor here. */
  shortcut?: boolean
  clearOnPick?: boolean
  placeholder?: string
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState(value)
  const [hits, setHits] = useState<PlayerHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  useEffect(() => { if (value) setQ(value) }, [value])

  useEffect(() => {
    if (!shortcut) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key !== '/' || e.ctrlKey || e.metaKey || el.closest('input, textarea, select, dialog, [contenteditable]')) return
      e.preventDefault()
      input.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [shortcut])

  useEffect(() => {
    const term = q.trim()
    const ticket = ++latest.current
    if (term.length < 2 || !open) {
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(() => {
      searchPlayers(term)
        .then((result) => {
          if (ticket !== latest.current) return
          setHits(result)
          setActive(0)
          setError(null)
        })
        .catch((e) => ticket === latest.current && setError(toApiError(e).message))
        .finally(() => ticket === latest.current && setLoading(false))
    }, 200)
    return () => clearTimeout(timer)
  }, [q, open])

  const pick = (p: PlayerHit) => {
    setQ(clearOnPick ? '' : p.name)
    setOpen(false)
    if (clearOnPick) input.current?.blur()
    onPick(p)
  }

  const showList = open && q.trim().length >= 2

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') return setOpen(false)
    if (e.key === 'ArrowDown' && !open) return setOpen(true)
    if (!showList || hits.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length)
    } else if (e.key === 'Enter' && !loading) {
      e.preventDefault()
      pick(hits[active])
    }
  }

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className={hideLabel ? 'sr-only' : 'sh-label mb-1.5 block'}>{label}</label>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input ref={input} id={`${id}-input`} className="sh-input !pl-9 !pr-9" placeholder={placeholder} autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={showList} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={showList && hits[active] ? `${id}-opt-${hits[active].id}` : undefined}
          value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={(e) => e.target.select()} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={onKey} />
        {loading ? <Spinner className="absolute right-3 top-1/2 -mt-2 h-4 w-4 text-muted" />
          : shortcut && !q && <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line/40 px-1.5 font-sans text-xs text-muted md:block">/</kbd>}
      </div>
      {showList && (
        <ul id={`${id}-list`} role="listbox" aria-label="Joueurs trouvés"
          className="absolute z-40 mt-1.5 max-h-80 w-full min-w-[min(22rem,calc(100vw-2rem))] overflow-auto rounded-control border border-line/30 bg-surface py-1 shadow-lg shadow-fg/15">
          {error && <li className="px-4 py-3 text-note text-down">{error}</li>}
          {!error && !loading && hits.length === 0 && (
            <li className="px-4 py-3 text-note text-muted">Aucun joueur ne s’appelle « {q.trim()} ». Vérifiez l’orthographe ou essayez le nom seul.</li>
          )}
          {!error && hits.map((p, i) => (
            <li key={p.id} id={`${id}-opt-${p.id}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setActive(i)}
              className={cx('flex cursor-pointer items-baseline justify-between gap-4 px-4 py-2', i === active && 'bg-mist')}>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block truncate text-note text-muted">{playerLine(p)}</span>
              </span>
              <span className="shrink-0 text-note text-muted">{money(p.marketValue)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
