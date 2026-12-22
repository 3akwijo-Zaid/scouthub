import { cx } from '@/ui'
import { money } from '../format'
import type { LeagueKpi } from '../types'

/**
 * The five leagues as one bar split by total market value: the width of a segment is that
 * league's share of the value in the base. Each segment is a button that opens the league.
 */
export function MarketStrip({ leagues, selected, onSelect }: {
  leagues: LeagueKpi[]
  selected?: string
  onSelect: (code: string) => void
}) {
  const total = leagues.reduce((s, l) => s + (l.totalMarketValue ?? 0), 0)
  return (
    <div className="sh-dash-strip" role="group" aria-label="Ligues, par valeur marchande totale">
      {leagues.map((l) => {
        const share = total > 0 ? (l.totalMarketValue ?? 0) / total : 1 / leagues.length
        const active = l.code === selected
        return (
          <button key={l.code} type="button" onClick={() => onSelect(l.code)} aria-pressed={active}
            className={cx('sh-dash-seg', active && 'sh-dash-seg-on')}
            style={{ flexGrow: Math.max(share, 0.08) }}
            title={`${l.name} : ${money(l.totalMarketValue)} (${Math.round(share * 100)} % de la valeur totale)`}>
            <span className="sh-dash-seg-name">{l.name}</span>
            <span className="sh-dash-seg-val">{money(l.totalMarketValue)}</span>
            <span className="sh-dash-seg-share">{Math.round(share * 100)} %</span>
          </button>
        )
      })}
    </div>
  )
}
