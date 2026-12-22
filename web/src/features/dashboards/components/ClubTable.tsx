import { useMemo, useState } from 'react'
import { cx } from '@/ui'
import { money, num } from '../format'
import type { ClubRow } from '../types'

type Key = 'valueRank' | 'name' | 'players' | 'averageAge' | 'squadValue' | 'under23' | 'expiringContracts'

const COLUMNS: { key: Key; label: string; numeric: boolean }[] = [
  { key: 'valueRank', label: 'Rang', numeric: true },
  { key: 'name', label: 'Club', numeric: false },
  { key: 'players', label: 'Joueurs', numeric: true },
  { key: 'averageAge', label: 'Âge moyen', numeric: true },
  { key: 'squadValue', label: 'Valeur', numeric: true },
  { key: 'under23', label: 'Moins de 23 ans', numeric: true },
  { key: 'expiringContracts', label: 'Fins de contrat', numeric: true },
]

/** League table of clubs, sortable by any column; a row opens the club dashboard. */
export function ClubTable({ clubs, selected, onSelect }: {
  clubs: ClubRow[]
  selected?: number
  onSelect: (id: number) => void
}) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'valueRank', dir: 1 })
  const rows = useMemo(() => [...clubs].sort((a, b) => {
    const x = a[sort.key]
    const y = b[sort.key]
    if (x == null) return 1
    if (y == null) return -1
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'fr') : (x as number) - (y as number)
    return c * sort.dir
  }), [clubs, sort])

  const toggle = (key: Key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 }
    : { key, dir: key === 'name' || key === 'valueRank' ? 1 : -1 }))

  return (
    <div className="overflow-x-auto rounded-xl border border-line/15 bg-surface">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line/10 text-left text-muted">
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                className={cx('px-3 py-2.5 font-medium', c.numeric && 'text-right')}>
                <button type="button" onClick={() => toggle(c.key)} className="hover:text-fg">
                  {c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} onClick={() => onSelect(c.id)}
              className={cx('cursor-pointer border-b border-line/5 last:border-0 transition-colors',
                c.id === selected ? 'bg-raised' : 'hover:bg-raised/60')}>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap text-muted">{c.valueRank}</td>
              <td className="px-3 py-2.5 font-semibold">
                <button type="button" className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); onSelect(c.id) }}>
                  {c.name}
                </button>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{c.players}</td>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{num(c.averageAge, 1)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{money(c.squadValue)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{c.under23}</td>
              <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{c.expiringContracts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
