import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { inline, money, plural, roleLabel } from '@/lib/format'
import { cx, Delta, PHONE, Pitch, PlayerPhoto, Shirt, spot, useCalm, useMedia } from '@/ui'
import { usePlayers } from '@/features/players/store'
import type { WatchItem } from './api'
import { BACK_LINES, bestFormation, DEFAULT_FORMATION, FORMATIONS, lineUp } from './formations'

const SEEN = 'scouthub.eleven-seen'
const FORM_KEY = 'scouthub.eleven-formation'

/**
 * The shortlist as a starting eleven. Each player stands at his position; a dashed shirt is a
 * position nobody covers yet and opens the search for that role. Players glide to their new place
 * when the formation changes.
 */
export function ElevenBoard({ items }: { items: WatchItem[] }) {
  const portrait = useMedia(PHONE)
  const players = usePlayers((s) => s.players)
  const [formation, setFormation] = useState(() => {
    try { const f = localStorage.getItem(FORM_KEY); return f && FORMATIONS[f] ? f : DEFAULT_FORMATION } catch { return DEFAULT_FORMATION }
  })
  // the shirts line up once per browser session, then the board is simply there
  const [animate] = useState(() => {
    try {
      const first = !sessionStorage.getItem(SEEN)
      sessionStorage.setItem(SEEN, '1')
      return first
    } catch { return false }
  })

  const { slots, more, missing, totals, best } = useMemo(() => {
    const roleOf = new Map(players.map((p) => [p.id, p.subPosition ?? p.position]))
    const candidates = items.map((item) => ({ item, role: roleOf.get(item.playerId) ?? item.position ?? '' }))
    const seated = lineUp(FORMATIONS[formation], candidates)
    const slots = FORMATIONS[formation].map((place, i) => ({ place, item: seated[i] }))
    const placed = seated.filter((x): x is WatchItem => !!x)
    const ages = placed.map((w) => w.age).filter((a): a is number => typeof a === 'number')
    return {
      slots,
      more: items.length - placed.length,
      missing: slots.filter((s) => !s.item),
      best: bestFormation(candidates, formation),
      totals: {
        covered: placed.length,
        value: placed.reduce((sum, w) => sum + (w.marketValue ?? 0), 0),
        avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
      },
    }
  }, [items, players, formation])

  const board = useGlide(formation)

  // on a phone the formations scroll sideways: keep the chosen one in sight
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2
  }, [formation])

  const choose = (key: string) => {
    setFormation(key)
    try { localStorage.setItem(FORM_KEY, key) } catch { /* private mode */ }
  }

  return (
    <>
      <div ref={row} className="-mx-1 mb-2 flex gap-x-5 gap-y-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
        {BACK_LINES.map((line) => (
          <div key={line.label} role="group" aria-label={line.label} className="flex shrink-0 items-center gap-1.5 sm:shrink sm:flex-wrap">
            <span className="mr-1 whitespace-nowrap text-note text-muted">{line.label}</span>
            {line.keys.map((key) => (
              <button key={key} type="button" aria-pressed={formation === key} onClick={() => choose(key)}
                className={cx('whitespace-nowrap rounded-full px-3 py-1 text-note font-bold tabular-nums transition-colors', formation === key ? 'bg-accent text-bg' : 'bg-mist text-fg hover:bg-raised')}>{key}</button>
            ))}
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 text-note text-muted">
        <p>
          <strong className="font-semibold text-fg">{totals.covered}/11</strong> postes couverts
          {totals.avgAge != null && <>, âge moyen {totals.avgAge} ans</>}
          {totals.value > 0 && <>, {money(totals.value)}</>}
        </p>
        {best.key !== formation && (
          <button type="button" className="sh-link" onClick={() => choose(best.key)}>
            Votre shortlist remplit mieux un {best.key} ({best.covered}/11)
          </button>
        )}
      </div>
      <div ref={board}>
      <Pitch portrait={portrait} label={`Shortlist par poste, formation ${formation}`} className="w-full">
        {slots.map(({ place, item }, i) => (
          <Link key={item ? `p${item.playerId}` : `v${i}`} data-glide={item ? `p${item.playerId}` : `v${i}`} to={item ? `/players/${item.playerId}` : `/players?role=${encodeURIComponent(place.role)}`}
            aria-label={item ? `${item.name}, ${inline(roleLabel(place.role))}` : `Aucun ${inline(roleLabel(place.role))}, chercher un joueur`}
            style={{ ...spot(place.x, place.y, portrait), animationDelay: animate ? `${i * 45}ms` : undefined }}
            className={cx('group absolute flex w-[4.25rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-control py-1 text-center focus-visible:outline-white sm:w-28',
              animate && 'sh-line-up')}>
            {item ? (
              <PlayerPhoto id={item.playerId} name={item.name} className="!h-12 !w-12 !bg-white !text-pitch ring-[3px] ring-white transition-transform duration-150 group-hover:-translate-y-0.5 lg:!h-14 lg:!w-14" />
            ) : <Shirt kit="empty" className="h-10 w-11 transition-transform duration-150 group-hover:-translate-y-0.5 lg:h-12 lg:w-[3.25rem]" />}
            <span className={cx('mt-1 line-clamp-2 text-note leading-tight', item ? 'font-semibold' : 'text-white/85 group-hover:underline')}>
              {item ? item.name : roleLabel(place.role)}
            </span>
            {item && item.valueChangePct != null && Math.round(item.valueChangePct) !== 0 && (
              <Delta pct={item.valueChangePct} className="mt-0.5 rounded bg-bg px-1 text-xs leading-snug" />
            )}
          </Link>
        ))}
      </Pitch>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-note text-muted">
        {more > 0 && <Link to="/shortlist" className="sh-link">{plural(more, 'autre joueur', 'autres joueurs')} sur le banc</Link>}
        {missing.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            À compléter :
            {missing.map(({ place }, i) => (
              <Link key={i} to={`/players?role=${encodeURIComponent(place.role)}`} className="rounded-full bg-mist px-2 py-0.5 font-semibold text-fg hover:bg-raised">{roleLabel(place.role)}</Link>
            ))}
          </span>
        )}
        {missing.length === 0 && totals.covered > 0 && <span className="text-up">Onze complet pour cette formation.</span>}
      </div>
    </>
  )
}

/** Slides every shirt from where it stood to where the new formation puts it. */
function useGlide(formation: string) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<{ formation: string; spots: Map<string, { x: number; y: number }> }>()
  const calm = useCalm()
  useLayoutEffect(() => {
    const spots = new Map<string, { x: number; y: number }>()
    const moved = last.current && last.current.formation !== formation
    ref.current?.querySelectorAll<HTMLElement>('[data-glide]').forEach((el) => {
      const key = el.dataset.glide!
      const now = { x: el.offsetLeft, y: el.offsetTop }
      spots.set(key, now)
      const before = last.current?.spots.get(key)
      if (calm || !moved) return
      const end = 'translate(-50%, -50%)'
      if (before) el.animate([{ transform: `${end} translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: end }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' })
      else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 })
    })
    last.current = { formation, spots }
  })
  return ref
}
