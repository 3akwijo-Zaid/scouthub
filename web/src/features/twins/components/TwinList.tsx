import { cx } from '@/ui'
import { money, score, subtitle, valueVerdict } from '../format'
import type { TwinMatch } from '../types'

/** The other twins, best first. Clicking one puts it on the card. */
export function TwinList({ twins, selected, onSelect }: {
  twins: TwinMatch[]
  selected: number
  onSelect: (index: number) => void
}) {
  return (
    <ol className="divide-y divide-line/10 overflow-hidden rounded-xl border border-line/15 bg-surface">
      {twins.map((t, i) => {
        const verdict = valueVerdict(t.valueRatio)
        return (
          <li key={t.player.id ?? i}>
            <button type="button" onClick={() => onSelect(i)} aria-current={i === selected || undefined}
              className={cx('grid w-full grid-cols-[2rem_1fr_auto] items-center gap-4 px-4 py-3 text-left transition',
                i === selected ? 'bg-raised' : 'hover:bg-raised/60')}>
              <span className="font-display text-lg font-semibold tabular-nums text-muted">{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{t.player.name}</span>
                <span className="block truncate text-xs text-muted">{subtitle(t.player)}</span>
              </span>
              <span className="flex items-center gap-4 text-right">
                <span className="hidden text-xs tabular-nums sm:block">
                  <span className="block">{money(t.player.marketValue) ?? '–'}</span>
                  {verdict && <span className={verdict.cheaper ? 'text-accent' : 'text-warn'}>{verdict.text}</span>}
                </span>
                <span className="w-16">
                  <span className="block font-display text-xl font-bold tabular-nums">{score(t.score, 1)} %</span>
                  <span className="mt-1 block h-1 rounded-full bg-line/15">
                    <span className="block h-1 rounded-full bg-info" style={{ width: `${t.score}%` }} />
                  </span>
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
