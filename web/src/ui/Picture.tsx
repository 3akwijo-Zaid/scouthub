import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { initials } from './Shirt'
import { cx } from './cx'

/** Pictures come from GET /media (redirects, see docs/web-design.md); no picture = the fallback stays. */
const MEDIA = '/api/media'
/** Bump when the photo provider changes: browsers cache the 302 redirect, so this busts old URLs. */
const PHOTO_REVISION = 2

/** Bump when players change club in bulk: browsers may still hold the crest of the old one. */
const CREST_REVISION = 2

/** Address of a player's photo, the same for every size on screen. */
export const photoUrl = (id: number, large = true) => `${MEDIA}/players/${id}?v=${PHOTO_REVISION}${large ? '&large=true' : ''}`

const SIZES = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-16 w-16 text-xl', xl: 'h-36 w-28 text-4xl sm:h-48 sm:w-36' }

/** A player's photo, over his initials: they show while it loads and when there is none. */
export function PlayerPhoto({ id, name, size = 'md', className }: { id?: number; name: string; size?: keyof typeof SIZES; className?: string }) {
  // keyed by player: a photo that failed for one must not hide the next one's
  const [failed, setFailed] = useState<number | null>(null)
  // FotMob headshots are transparent PNGs: hide the initials underneath once the photo shows
  const [loaded, setLoaded] = useState<number | null>(null)
  const large = size === 'xl' || size === 'lg'
  const showInitials = id == null || failed === id || loaded !== id
  return (
    <span className={cx('relative grid shrink-0 place-items-center overflow-hidden bg-raised font-display font-bold text-muted', size === 'xl' ? 'rounded-panel' : 'rounded-full', SIZES[size], className)}>
      {showInitials && <span aria-hidden="true">{initials(name)}</span>}
      {id != null && failed !== id && (
        <img key={id} src={photoUrl(id, large)} alt={size === 'xl' ? `Photo de ${name}` : ''} loading={size === 'xl' ? 'eager' : 'lazy'} decoding="async"
          referrerPolicy="no-referrer" onLoad={() => setLoaded(id)} onError={() => { setFailed(id); setLoaded(null) }} className="absolute inset-0 h-full w-full object-cover object-[50%_15%]" />
      )}
    </span>
  )
}

/** Club crest on a light tile (many crests are dark). Give the club id, or a player's id for his club. Nothing when unknown. */
export function Crest({ clubId, playerId, className = 'h-5 w-5' }: { clubId?: number; playerId?: number; className?: string }) {
  const src = clubId != null ? `${MEDIA}/clubs/${clubId}` : playerId != null ? `${MEDIA}/players/${playerId}/club?v=${CREST_REVISION}` : null
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return null
  return (
    <img key={src} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)}
      className={cx('inline-block shrink-0 rounded bg-white object-contain p-0.5 align-[-0.3em]', className)} />
  )
}

/** Photo, name and one line about the player: the first cell of every player list. */
export function PlayerName({ id, name, line, to, crest = true, size = 'md', strong }: {
  id?: number
  name: string
  line?: ReactNode
  /** Page opened by the name. */
  to?: string
  /** False when the whole list is one club. */
  crest?: boolean
  size?: 'sm' | 'md'
  strong?: boolean
}) {
  const weight = strong ? 'font-bold' : 'font-semibold'
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PlayerPhoto id={id} name={name} size={size} />
      <span className="min-w-0">
        {to ? <Link to={to} className={cx('hover:underline', weight)}>{name}</Link> : <span className={cx('block truncate', weight)}>{name}</span>}
        {line && <span className="block text-note leading-snug text-muted">{crest && id != null && <><Crest playerId={id} className="h-5 w-5" />{' '}</>}{line}</span>}
      </span>
    </span>
  )
}
