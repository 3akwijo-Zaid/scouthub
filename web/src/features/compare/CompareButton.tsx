import { useCompare } from '@/lib/compare'
import { Button, Icon, cx } from '@/ui'

/** Add or remove a player from the side-by-side comparator (up to four). */
export function CompareButton({ player, compact = false, size = 'md', className }: { player: { id: number; name: string }; compact?: boolean; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const selected = useCompare((s) => s.players.some((p) => p.id === player.id))
  const toggle = useCompare((s) => s.toggle)
  const label = selected ? 'Retirer du comparateur' : 'Ajouter au comparateur'
  if (compact) {
    return (
      <button type="button" aria-pressed={selected} aria-label={`${player.name} : ${label.toLowerCase()}`} title={label}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(player) }}
        className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors', selected ? 'bg-accent text-bg' : 'bg-bg/70 text-fg hover:bg-raised', className)}>
        <Icon name={selected ? 'check' : 'compare'} className="h-4 w-4" />
      </button>
    )
  }
  return (
    <Button variant="secondary" size={size} aria-pressed={selected} onClick={() => toggle(player)} className={className}>
      <Icon name={selected ? 'check' : 'compare'} className="h-4 w-4" />{selected ? 'Dans le comparateur' : 'Comparer'}
    </Button>
  )
}
