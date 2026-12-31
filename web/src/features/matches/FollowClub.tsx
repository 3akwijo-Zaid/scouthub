import { clubLabel } from '@/lib/format'
import { Crest, cx } from '@/ui'
import { useClubs } from './api'

/** A crest that is on when the team is followed. */
export function FollowClub({ club, className }: { club: { id: number; name: string }; className?: string }) {
  const on = useClubs((s) => s.clubs.some((c) => c.id === club.id))
  const toggle = useClubs((s) => s.toggle)
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? 'Ne plus suivre' : 'Suivre'} ${clubLabel(club.name)}`} onClick={() => void toggle(club)}
      className={cx('group grid justify-items-center gap-2 rounded-2xl px-1.5 py-3 text-center text-note font-semibold leading-tight transition-colors', on ? 'bg-accent text-bg' : 'text-muted hover:bg-mist hover:text-fg', className)}>
      <span className="transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-110 group-active:scale-95"><Crest clubId={club.id} className="h-12 w-12 !rounded-xl !p-1.5" /></span>
      {clubLabel(club.name)}
    </button>
  )
}
