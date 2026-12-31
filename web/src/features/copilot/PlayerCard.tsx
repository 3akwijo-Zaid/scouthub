import { Link } from 'react-router-dom'
import { playerLine } from '@/lib/format'
import { cx, PlayerPhoto } from '@/ui'

/** The fields a card needs: a search hit or a full player both fit. */
export interface CardPlayer {
  id: number
  name: string
  position?: string | null
  subPosition?: string | null
  club?: string | null
  age?: number | null
}

/** Compact player card: photo, name, role and club. Opens his page. */
export function PlayerCard({ player, compact = false, className }: { player: CardPlayer; compact?: boolean; className?: string }) {
  return (
    <Link to={`/players/${player.id}`}
      className={cx('flex items-center gap-3 rounded-panel border border-line/20 bg-mist/50 transition-colors hover:border-accent/50',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5', className)}>
      <PlayerPhoto id={player.id} name={player.name} size="sm" />
      <span className="min-w-0">
        <span className={cx('block truncate font-semibold', compact ? 'text-[0.85rem]' : 'text-sm')}>{player.name}</span>
        <span className="block truncate text-note text-muted">{playerLine(player)}</span>
      </span>
    </Link>
  )
}
