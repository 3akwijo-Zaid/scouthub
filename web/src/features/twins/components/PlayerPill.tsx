import { cx, PlayerPhoto } from '@/ui'

/** One of the two players in a face-to-face, keyed by the colour of his side. His photo when we
 * know him (a scouted profile typed in by hand has none: the initials then stand in for it). */
export function PlayerPill({ id, name, tone, size = 'md' }: { id?: number; name: string; tone: 'target' | 'twin'; size?: 'md' | 'lg' }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5 rounded-full border border-line/25 bg-bg/50 py-1 pl-1.5 pr-3.5 font-semibold text-fg',
      size === 'lg' ? 'max-w-[19rem] text-body' : 'max-w-[17rem] text-note')}>
      <PlayerPhoto id={id} name={name} size={size}
        className={cx('ring-2 ring-offset-2 ring-offset-bg/50', tone === 'target' ? 'ring-sky' : 'ring-accent')} />
      <span className="truncate">{name}</span>
    </span>
  )
}
