import { Button, Shirt, cx } from '@/ui'
import { useShortlist } from './store'

/** Add to or remove from the shortlist. A dashed shirt means "not in", the accent one means "in". */
export function ShortlistButton({ player, compact = false }: { player: { id: number; name: string }; compact?: boolean }) {
  const inList = useShortlist((s) => s.items.some((i) => i.playerId === player.id))
  const busy = useShortlist((s) => Boolean(s.busy[player.id]))
  const toggle = useShortlist((s) => s.toggle)
  const action = inList ? 'Retirer de la shortlist' : 'Ajouter à la shortlist'

  if (compact) {
    return (
      <button type="button" aria-pressed={inList} aria-label={`${player.name} : ${action.toLowerCase()}`} title={action} disabled={busy}
        onClick={() => void toggle(player)}
        className={cx('grid h-10 w-11 shrink-0 place-items-center rounded-control transition-colors hover:bg-raised', busy && 'opacity-50')}>
        <Shirt kit={inList ? 'home' : 'empty-dark'} className="h-6 w-7" />
      </button>
    )
  }
  return (
    <Button variant={inList ? 'secondary' : 'primary'} className="border border-bg/40" aria-pressed={inList} loading={busy} onClick={() => void toggle(player)}>
      {!busy && <Shirt kit={inList ? 'home' : 'pitch'} className="h-5 w-6" />}
      {action}
    </Button>
  )
}
