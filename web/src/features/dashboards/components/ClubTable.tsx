import { useMemo, useState } from 'react'
import { type Column, Crest, DataTable, nextSort, type Sort } from '@/ui'
import { money, num } from '../format'
import type { ClubRow } from '../types'

/** Clubs of a league, sortable by any column; the name opens the club. */
export function ClubTable({ clubs, onSelect }: { clubs: ClubRow[]; onSelect: (id: number) => void }) {
  const [sort, setSort] = useState<Sort>({ key: 'squadValue', dir: 'desc' })
  const rows = useMemo(() => [...clubs].sort((a, b) => {
    const x = a[sort.key as keyof ClubRow]
    const y = b[sort.key as keyof ClubRow]
    if (x == null || y == null) return x == null ? 1 : -1
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'fr') : x - Number(y)
    return sort.dir === 'asc' ? c : -c
  }), [clubs, sort])

  const columns: Column<ClubRow>[] = [
    { key: 'name', label: 'Club', card: 'title', sortable: true, render: (c) => (
      <button type="button" className="group flex items-center gap-3 rounded text-left font-semibold" onClick={() => onSelect(c.id)}><Crest clubId={c.id} className="h-7 w-7" /><span className="group-hover:underline">{c.name}</span></button>
    ) },
    { key: 'squadValue', label: 'Valeur', numeric: true, sortable: true, render: (c) => money(c.squadValue) },
    { key: 'averageAge', label: 'Âge moyen', numeric: true, sortable: true, render: (c) => num(c.averageAge, 1) },
    { key: 'players', label: 'Joueurs', numeric: true, sortable: true, card: 'hidden', render: (c) => c.players },
    { key: 'under23', label: 'Moins de 23 ans', numeric: true, sortable: true, card: 'hidden', render: (c) => c.under23 },
    { key: 'expiringContracts', label: 'Fins de contrat', numeric: true, sortable: true, render: (c) => c.expiringContracts },
  ]
  return <DataTable label="Clubs" columns={columns} rows={rows} rowKey={(c) => c.id} sort={sort} onSort={(k) => setSort((s) => nextSort(s, k, ['name']))} />
}
