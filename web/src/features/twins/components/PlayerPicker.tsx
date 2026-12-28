import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Spinner, cx } from '@/ui'
import { errorMessage, searchPlayers } from '../api'
import { money, positionLabel } from '../format'
import type { PlayerHit } from '../types'

/** Search box over GET /players with a keyboard-friendly suggestion list (combobox pattern). */
export function PlayerPicker({ onPick, initialQuery = '' }: { onPick: (p: PlayerHit) => void; initialQuery?: string }) {
  const id = useId()
  const [q, setQ] = useState(initialQuery)
  const [hits, setHits] = useState<PlayerHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  // keep the box in sync when the target comes from the URL (?player=id)
  useEffect(() => {
    if (initialQuery) setQ(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setHits([])
      setLoading(false)
      return
    }
    const ticket = ++latest.current
    setLoading(true)
    const timer = setTimeout(() => {
      searchPlayers(term)
        .then((result) => {
          if (ticket !== latest.current) return
          setHits(result)
          setActive(0)
          setError(null)
        })
        .catch((e) => ticket === latest.current && setError(errorMessage(e)))
        .finally(() => ticket === latest.current && setLoading(false))
    }, 220)
    return () => clearTimeout(timer)
  }, [q])

  const pick = (p: PlayerHit) => {
    setQ(p.name)
    setOpen(false)
    onPick(p)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || hits.length === 0) {
      if (e.key === 'ArrowDown') setOpen(true)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % hits.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a - 1 + hits.length) % hits.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(hits[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && q.trim().length >= 2

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="text-sm font-semibold">Joueur</label>
      <div className="relative mt-2">
        <input
          id={`${id}-input`}
          className="sh-input pr-10"
          placeholder="Nom du joueur, par exemple Hakimi"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-activedescendant={showList && hits[active] ? `${id}-opt-${hits[active].id}` : undefined}
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
        />
        {loading && <Spinner className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />}
      </div>
      {showList && (
        <ul id={`${id}-list`} role="listbox"
          className="absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-lg border border-line/20 bg-raised py-1 shadow-xl shadow-black/40">
          {error && <li className="px-4 py-3 text-sm text-danger">{error}</li>}
          {!error && !loading && hits.length === 0 && (
            <li className="px-4 py-3 text-sm text-muted">Aucun joueur ne correspond à « {q.trim()} ».</li>
          )}
          {hits.map((p, i) => (
            <li key={p.id} id={`${id}-opt-${p.id}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              onMouseEnter={() => setActive(i)}
              className={cx('flex cursor-pointer items-baseline justify-between gap-4 px-4 py-2.5',
                i === active && 'bg-surface')}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted">
                  {[positionLabel(p.position), p.club, p.age != null ? `${p.age} ans` : null].filter(Boolean).join(', ')}
                </span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{money(p.marketValue)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
