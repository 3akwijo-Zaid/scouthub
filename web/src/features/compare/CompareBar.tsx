import { Link } from 'react-router-dom'
import { useCompare } from '@/lib/compare'
import { Icon, PlayerPhoto } from '@/ui'

/** Floating tray that keeps the selected players visible while browsing. */
export function CompareBar() {
  const players = useCompare((s) => s.players)
  const remove = useCompare((s) => s.remove)
  const clear = useCompare((s) => s.clear)
  if (players.length === 0) return null
  return (
    <aside aria-label="Comparateur de joueurs"
      className="fixed inset-x-3 bottom-20 z-40 flex items-center gap-2 rounded-2xl border border-line/30 bg-surface/95 p-2 pl-3 shadow-2xl shadow-black/50 backdrop-blur md:inset-x-auto md:bottom-5 md:left-6 md:max-w-[min(34rem,calc(100vw-3rem))]">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="hidden text-note font-semibold text-muted sm:inline">Comparer</span>
        {players.map((p) => (
          <span key={p.id} className="group relative inline-flex items-center gap-1.5 rounded-full bg-raised py-1 pl-1 pr-2">
            <PlayerPhoto id={p.id} name={p.name} size="sm" />
            <span className="hidden max-w-[7rem] truncate text-note font-semibold sm:inline">{p.name}</span>
            <button type="button" onClick={() => remove(p.id)} aria-label={`Retirer ${p.name} du comparateur`}
              className="grid h-5 w-5 place-items-center rounded-full text-muted hover:bg-bg hover:text-fg">
              <Icon name="close" className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <button type="button" onClick={clear} className="hidden h-9 rounded-full px-2 text-note font-medium text-muted hover:text-fg sm:block">Vider</button>
      <Link to="/comparer" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-action px-3.5 text-note font-bold text-bg hover:brightness-110">
        Comparer ({players.length})<Icon name="next" className="h-4 w-4" />
      </Link>
    </aside>
  )
}
