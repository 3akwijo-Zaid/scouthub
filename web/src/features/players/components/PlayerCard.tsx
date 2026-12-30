import { Link } from 'react-router-dom'
import { CompareButton } from '@/features/compare/CompareButton'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { money, num, roleLabel } from '@/lib/format'
import { Crest, Icon, Portrait } from '@/ui'
import type { Player } from '../api'
import { ageOf } from '../stats'

/** A player as a tall photo. Pointing at it lifts the numbers; the whole card opens the page, or runs `onAction`. */
export function PlayerCard({ player: p, note, actionLabel, onAction }: { player: Player; note?: string; actionLabel?: string; onAction?: () => void }) {
  const cover = 'text-left after:absolute after:inset-0 after:z-10'
  const stats = [
    { label: 'Buts', value: num(p.goalsP90, 2) },
    { label: 'Passes D.', value: num(p.assistsP90, 2) },
    { label: 'Tacles', value: num(p.tacklesP90, 2) },
  ]
  return (
    <article className="group relative isolate aspect-[4/5] overflow-hidden rounded-2xl bg-mist outline outline-0 outline-accent transition-[outline-width] duration-150 focus-within:outline-[3px] hover:outline-[3px]">
      <Portrait id={p.id} name={p.name} className="-z-10 transition-transform duration-700 ease-out group-hover:scale-110" />
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/35 to-transparent" aria-hidden="true" />
      <div className="absolute inset-x-3 top-3 flex items-start justify-between">
        <Crest playerId={p.id} className="h-8 w-8" />
        <span className="relative z-20 flex items-center gap-1 rounded-full bg-bg/70 p-0.5">
          <CompareButton compact player={p} />
          <ShortlistButton compact player={p} />
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
        <h3 className="text-[clamp(1.25rem,2vw,1.75rem)] font-black leading-[0.95] tracking-[-0.03em]">
          {onAction ? <button type="button" onClick={onAction} className={cover} aria-label={`${actionLabel} : ${p.name}`}>{p.name}</button>
            : <Link to={`/players/${p.id}`} className={`${cover} focus-visible:outline-none`}>{p.name}</Link>}
        </h3>
        <p className="mt-1.5 text-note leading-snug text-fg/85">{[roleLabel(p.subPosition ?? p.position), ageOf(p) != null && `${ageOf(p)} ans`].filter(Boolean).join(', ')}</p>
        <p className="flex items-center justify-between gap-2 font-bold"><span>{money(p.marketValue)}</span>{note && <span className="truncate text-note font-medium text-fg/85">{note}</span>}</p>
        {/* the numbers (or the action) slide open under the pointer; always open on touch screens */}
        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 ease-out group-focus-within:grid-rows-[1fr] group-hover:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr]">
          <div className="overflow-hidden">
            {onAction ? (
              <p className="mt-2 flex items-center justify-between rounded-full bg-accent px-3 py-1.5 font-bold text-bg" aria-hidden="true">{actionLabel}<Icon name="next" className="h-4 w-4" /></p>
            ) : (
              <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-fg/25 pt-2">
                {stats.map((s) => <div key={s.label}><dt className="truncate text-xs text-fg/80">{s.label}</dt><dd className="font-bold">{s.value}</dd></div>)}
              </dl>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
