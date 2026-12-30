import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { inline, money, plural, roleLabel } from '@/lib/format'
import { cx, Delta, PHONE, Pitch, PlayerPhoto, Shirt, spot, useMedia } from '@/ui'
import { ELEVEN } from '@/features/players/roles'
import { usePlayers } from '@/features/players/store'
import type { WatchItem } from './api'

const SEEN = 'scouthub.eleven-seen'
const FORM_KEY = 'scouthub.eleven-formation'

type Place = { id: string; role: string; accepts: string[]; x: number; y: number }

const ELEVEN_442: Place[] = [
  { id: 'gb', role: 'Goalkeeper', accepts: ['Goalkeeper'], x: 8, y: 50 },
  { id: 'dg', role: 'Left-Back', accepts: ['Left-Back'], x: 28, y: 13 },
  { id: 'dc1', role: 'Centre-Back', accepts: ['Centre-Back', 'Defender'], x: 23, y: 37 },
  { id: 'dc2', role: 'Centre-Back', accepts: ['Centre-Back', 'Defender'], x: 23, y: 63 },
  { id: 'dd', role: 'Right-Back', accepts: ['Right-Back'], x: 28, y: 87 },
  { id: 'mg', role: 'Left Midfield', accepts: ['Left Midfield', 'Left Winger'], x: 52, y: 16 },
  { id: 'mc1', role: 'Central Midfield', accepts: ['Central Midfield', 'Defensive Midfield'], x: 47, y: 40 },
  { id: 'mc2', role: 'Central Midfield', accepts: ['Central Midfield', 'Attacking Midfield'], x: 47, y: 60 },
  { id: 'md', role: 'Right Midfield', accepts: ['Right Midfield', 'Right Winger'], x: 52, y: 84 },
  { id: 'bu1', role: 'Centre-Forward', accepts: ['Centre-Forward', 'Second Striker'], x: 82, y: 38 },
  { id: 'bu2', role: 'Centre-Forward', accepts: ['Centre-Forward', 'Second Striker', 'Attacking Midfield'], x: 82, y: 62 },
]

const ELEVEN_352: Place[] = [
  { id: 'gb', role: 'Goalkeeper', accepts: ['Goalkeeper'], x: 8, y: 50 },
  { id: 'dc1', role: 'Centre-Back', accepts: ['Centre-Back', 'Defender'], x: 24, y: 24 },
  { id: 'dc2', role: 'Centre-Back', accepts: ['Centre-Back', 'Defender'], x: 20, y: 50 },
  { id: 'dc3', role: 'Centre-Back', accepts: ['Centre-Back', 'Defender'], x: 24, y: 76 },
  { id: 'mg', role: 'Left Midfield', accepts: ['Left Midfield', 'Left Winger', 'Left-Back'], x: 48, y: 10 },
  { id: 'mc1', role: 'Central Midfield', accepts: ['Central Midfield', 'Defensive Midfield'], x: 44, y: 36 },
  { id: 'mc2', role: 'Central Midfield', accepts: ['Central Midfield', 'Attacking Midfield'], x: 44, y: 64 },
  { id: 'md', role: 'Right Midfield', accepts: ['Right Midfield', 'Right Wing', 'Right Winger', 'Right-Back'], x: 48, y: 90 },
  { id: 'bu1', role: 'Centre-Forward', accepts: ['Centre-Forward', 'Second Striker'], x: 80, y: 28 },
  { id: 'bu2', role: 'Centre-Forward', accepts: ['Centre-Forward', 'Second Striker', 'Attacking Midfield'], x: 84, y: 50 },
  { id: 'bu3', role: 'Centre-Forward', accepts: ['Centre-Forward', 'Second Striker', 'Right Winger'], x: 80, y: 72 },
]

export const FORMATIONS: Record<string, { label: string; places: Place[] }> = {
  '4-3-3': { label: '4-3-3', places: ELEVEN },
  '4-4-2': { label: '4-4-2', places: ELEVEN_442 },
  '3-5-2': { label: '3-5-2', places: ELEVEN_352 },
}

/**
 * The shortlist as a starting eleven. Each player stands at his position; a dashed shirt is a
 * position nobody covers yet and opens the search for that role.
 */
export function ElevenBoard({ items }: { items: WatchItem[] }) {
  const portrait = useMedia(PHONE)
  const players = usePlayers((s) => s.players)
  const [formation, setFormation] = useState(() => {
    try { const f = localStorage.getItem(FORM_KEY); return f && FORMATIONS[f] ? f : '4-3-3' } catch { return '4-3-3' }
  })
  // the shirts line up once per browser session, then the board is simply there
  const [animate] = useState(() => {
    try {
      const first = !sessionStorage.getItem(SEEN)
      sessionStorage.setItem(SEEN, '1')
      return first
    } catch { return false }
  })

  const { slots, more, missing, totals } = useMemo(() => {
    const roleOf = new Map(players.map((p) => [p.id, p.subPosition ?? p.position]))
    const left = [...items]
    const slots = FORMATIONS[formation].places.map((place) => {
      const i = left.findIndex((w) => place.accepts.includes(roleOf.get(w.playerId) ?? w.position ?? ''))
      return { place, item: i >= 0 ? left.splice(i, 1)[0] : undefined }
    })
    const placed = slots.map((s) => s.item).filter((x): x is WatchItem => !!x)
    const ages = placed.map((w) => w.age).filter((a): a is number => typeof a === 'number')
    return {
      slots,
      more: left.length,
      missing: slots.filter((s) => !s.item),
      totals: {
        covered: placed.length,
        value: placed.reduce((sum, w) => sum + (w.marketValue ?? 0), 0),
        avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
      },
    }
  }, [items, players, formation])

  const choose = (key: string) => {
    setFormation(key)
    try { localStorage.setItem(FORM_KEY, key) } catch { /* private mode */ }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" role="group" aria-label="Formation">
          {Object.entries(FORMATIONS).map(([key, f]) => (
            <button key={key} type="button" aria-pressed={formation === key} onClick={() => choose(key)}
              className={cx('rounded-full px-3 py-1 text-note font-bold transition-colors', formation === key ? 'bg-accent text-bg' : 'bg-mist text-fg hover:bg-raised')}>{f.label}</button>
          ))}
        </div>
        <p className="text-note text-muted">
          <strong className="font-semibold text-fg">{totals.covered}/11</strong> postes couverts
          {totals.avgAge != null && <> · âge moyen {totals.avgAge} ans</>}
          {totals.value > 0 && <> · {money(totals.value)}</>}
        </p>
      </div>
      <Pitch portrait={portrait} label={`Shortlist par poste, formation ${formation}`} className="w-full">
        {slots.map(({ place, item }, i) => (
          <Link key={`${formation}-${place.id}`} to={item ? `/players/${item.playerId}` : `/players?role=${encodeURIComponent(place.role)}`}
            aria-label={item ? `${item.name}, ${inline(roleLabel(place.role))}` : `Aucun ${inline(roleLabel(place.role))}, chercher un joueur`}
            style={{ ...spot(place.x, place.y, portrait), animationDelay: animate ? `${i * 45}ms` : undefined }}
            className={cx('group absolute flex w-[6.5rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-control py-1 text-center focus-visible:outline-white sm:w-28',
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
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-note text-muted">
        {more > 0 && <Link to="/shortlist" className="sh-link">{plural(more, 'autre joueur', 'autres joueurs')} sur le banc</Link>}
        {missing.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            À compléter :
            {missing.map(({ place }) => (
              <Link key={place.id} to={`/players?role=${encodeURIComponent(place.role)}`} className="rounded-full bg-mist px-2 py-0.5 font-semibold text-fg hover:bg-raised">{roleLabel(place.role)}</Link>
            ))}
          </span>
        )}
        {missing.length === 0 && totals.covered > 0 && <span className="text-up">Onze complet pour cette formation.</span>}
      </div>
    </>
  )
}
