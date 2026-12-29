import { cx } from '@/ui'
import { money } from '../format'
import type { LeagueKpi } from '../types'

/**
 * The leagues as one bar split by total market value: the width of a segment is that league's
 * share of the value in the base. Each segment is a button that opens the league.
 */
export function MarketStrip({ leagues, selected, onSelect }: {
  leagues: LeagueKpi[]
  selected?: string
  onSelect: (code: string) => void
}) {
  const total = leagues.reduce((s, l) => s + (l.totalMarketValue ?? 0), 0)
  return (
    <div role="group" aria-label="Championnats, par valeur totale" className="flex flex-col gap-0.5 overflow-hidden rounded-panel md:flex-row">
      {leagues.map((l) => {
        const share = total > 0 ? (l.totalMarketValue ?? 0) / total : 1 / leagues.length
        const on = l.code === selected
        return (
          <button key={l.code} type="button" onClick={() => onSelect(l.code)} aria-pressed={on}
            style={{ flexGrow: Math.max(share, 0.08) * 100, flexBasis: 0 }}
            className={cx('grid min-w-0 grid-cols-[minmax(0,1fr)_auto_2.5rem] items-baseline gap-x-4 px-4 py-3 text-left transition-colors focus-visible:-outline-offset-4 md:flex md:flex-col md:justify-end md:pb-3.5 md:pt-9',
              on ? 'bg-claret-deep text-white focus-visible:outline-white' : 'bg-raised hover:bg-sky/60')}>
            <span className="max-w-full truncate font-semibold">{l.name}</span>
            <span className="whitespace-nowrap font-display text-xl font-bold md:text-2xl">{money(l.totalMarketValue)}</span>
            <span className={cx('text-right text-note', on ? 'text-white/85' : 'text-muted')}>{Math.round(share * 100)} %</span>
          </button>
        )
      })}
    </div>
  )
}
