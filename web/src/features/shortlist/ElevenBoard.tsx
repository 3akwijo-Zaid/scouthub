import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { inline, plural, roleLabel } from '@/lib/format'
import { cx, Delta, PHONE, Pitch, PlayerPhoto, Shirt, spot, useMedia } from '@/ui'
import { ELEVEN } from '@/features/players/roles'
import { usePlayers } from '@/features/players/store'
import type { WatchItem } from './api'

const SEEN = 'scouthub.eleven-seen'

/**
 * The shortlist as a starting eleven. Each player stands at his position; a dashed shirt is a
 * position nobody covers yet and opens the search for that role.
 */
export function ElevenBoard({ items }: { items: WatchItem[] }) {
  const portrait = useMedia(PHONE)
  const players = usePlayers((s) => s.players)
  // the shirts line up once per browser session, then the board is simply there
  const [animate] = useState(() => {
    try {
      const first = !sessionStorage.getItem(SEEN)
      sessionStorage.setItem(SEEN, '1')
      return first
    } catch { return false }
  })

  const { slots, more } = useMemo(() => {
    const roleOf = new Map(players.map((p) => [p.id, p.subPosition ?? p.position]))
    const left = [...items]
    const slots = ELEVEN.map((place) => {
      const i = left.findIndex((w) => place.accepts.includes(roleOf.get(w.playerId) ?? w.position ?? ''))
      return { place, item: i >= 0 ? left.splice(i, 1)[0] : undefined }
    })
    return { slots, more: left.length }
  }, [items, players])

  return (
    <>
      <Pitch portrait={portrait} label="Shortlist par poste" className="w-full">
        {slots.map(({ place, item }, i) => (
          <Link key={place.id} to={item ? `/players/${item.playerId}` : `/players?role=${encodeURIComponent(place.role)}`}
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
      {more > 0 && <p className="mt-3"><Link to="/shortlist" className="sh-link">{plural(more, 'autre joueur', 'autres joueurs')} sur le banc</Link></p>}
    </>
  )
}
