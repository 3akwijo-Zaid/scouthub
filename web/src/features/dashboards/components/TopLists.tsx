import { useState } from 'react'
import { cx } from '@/ui'
import { money, num, positionLabel } from '../format'
import type { PlayerRow } from '../types'

type Tab = 'value' | 'goals' | 'assists'

/** Top 5 players of the league by value, goals per 90 or assists per 90. */
export function TopLists({ mostValuable, topScorers, topCreators }: {
  mostValuable: PlayerRow[]
  topScorers: PlayerRow[]
  topCreators: PlayerRow[]
}) {
  const [tab, setTab] = useState<Tab>('value')
  const tabs: { key: Tab; label: string }[] = [
    { key: 'value', label: 'Valeur' },
    { key: 'goals', label: 'Buts / 90' },
    { key: 'assists', label: 'Passes déc. / 90' },
  ]
  const rows = tab === 'value' ? mostValuable : tab === 'goals' ? topScorers : topCreators
  const metric = (p: PlayerRow) => tab === 'value' ? money(p.marketValue)
    : num(tab === 'goals' ? p.goalsP90 : p.assistsP90, 2)

  return (
    <section className="rounded-xl border border-line/15 bg-surface p-4">
      <div role="tablist" aria-label="Classement" className="flex gap-1 rounded-lg bg-bg p-1">
        {tabs.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cx('flex-1 rounded-md px-2 py-1.5 text-sm font-semibold transition',
              tab === t.key ? 'bg-raised text-fg' : 'text-muted hover:text-fg')}>
            {t.label}
          </button>
        ))}
      </div>
      <ol className="mt-3 divide-y divide-line/10">
        {rows.map((p, i) => (
          <li key={p.id} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-3 py-2.5">
            <span className="font-display text-lg font-semibold tabular-nums text-muted">{i + 1}</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block truncate text-xs text-muted">
                {[positionLabel(p.position), p.club, p.age != null ? `${p.age} ans` : null].filter(Boolean).join(', ')}
              </span>
            </span>
            <span className="font-display text-xl font-semibold tabular-nums">{metric(p)}</span>
          </li>
        ))}
        {rows.length === 0 && <li className="py-3 text-sm text-muted">Pas assez de minutes jouées pour ce classement.</li>}
      </ol>
      {tab !== 'value' && <p className="mt-1 text-xs text-muted">Joueurs avec au moins 900 minutes.</p>}
    </section>
  )
}
