import { useEffect, useState } from 'react'
import { plural } from '@/lib/format'
import { Button, ErrorState, LoadingRows, Select, cx } from '@/ui'
import { errorMessage, getRows } from '../api'
import { formatNumber } from '../chartData'
import type { CellValue, ColumnInfo, RowsPage, RowsQuery } from '../types'

interface Props {
  datasetId: number
  columns: ColumnInfo[]
}

const PAGE_SIZE = 50

/** Paginated table of dataset rows with search, column filter and sort (CdC §5.4). */
export function RowsTable({ datasetId, columns }: Props) {
  const [query, setQuery] = useState<RowsQuery>({ page: 0, size: PAGE_SIZE })
  const [searchInput, setSearchInput] = useState('')
  const [filterColumn, setFilterColumn] = useState('')
  const [filterValue, setFilterValue] = useState('')
  const [data, setData] = useState<RowsPage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getRows(datasetId, query)
      .then((page) => {
        if (!cancelled) {
          setData(page)
          setError(null)
        }
      })
      .catch((e) => !cancelled && setError(errorMessage(e)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [datasetId, query])

  function applySearch() {
    setQuery((q) => ({
      ...q,
      page: 0,
      q: searchInput || undefined,
      filterColumn: filterColumn || undefined,
      filterValue: filterColumn ? filterValue || undefined : undefined,
    }))
  }

  function toggleSort(column: string) {
    setQuery((q) => ({
      ...q,
      page: 0,
      sort: column,
      dir: q.sort === column && q.dir !== 'desc' ? 'desc' : 'asc',
    }))
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.totalItems / PAGE_SIZE)) : 1

  return (
    <div>
      <form className="mb-5 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); applySearch() }}>
        <label className="min-w-0 flex-1 basis-56 md:max-w-sm"><span className="sh-label mb-1.5 block">Rechercher dans toutes les cellules</span>
          <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="sh-input" /></label>
        <Select label="Dans une colonne" className="w-52" value={filterColumn} onChange={setFilterColumn}>
          <option value="">Aucune</option>
          {columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </Select>
        {filterColumn && <label className="w-40"><span className="sh-label mb-1.5 block">Contient</span>
          <input value={filterValue} onChange={(e) => setFilterValue(e.target.value)} className="sh-input" /></label>}
        <Button type="submit" variant="secondary">Appliquer</Button>
      </form>

      {error ? <ErrorState onRetry={() => setQuery((q) => ({ ...q }))}>{error}</ErrorState> : !data ? <LoadingRows rows={10} label="Chargement des lignes" /> : (
        <>
          <div className="max-h-[65vh] overflow-auto border-b border-line/25" tabIndex={0} role="region" aria-label="Lignes de la cohorte" aria-busy={loading}>
            <table className="sh-table [&_th]:sticky [&_th]:top-0 [&_th]:bg-surface">
              <thead>
                <tr>
                  {columns.map((c) => {
                    const on = query.sort === c.name
                    return (
                      <th key={c.name} scope="col" className={cx(isNumeric(c) && 'text-right')} aria-sort={on ? (query.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                        <button type="button" onClick={() => toggleSort(c.name)} className={cx('hover:text-fg', on && 'font-semibold text-claret')}>
                          {c.name}{on && <span aria-hidden="true">{query.dir === 'desc' ? ' ▾' : ' ▴'}</span>}
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className={cx('transition-opacity', loading && 'opacity-50')}>
                {data.content.map((row, i) => (
                  <tr key={i} className="hover:bg-mist/70">
                    {columns.map((c) => <td key={c.name} className={cx('whitespace-nowrap', isNumeric(c) && 'text-right')}>{display(row[c.name], isIdentifier(c.name))}</td>)}
                  </tr>
                ))}
                {data.content.length === 0 && <tr><td colSpan={columns.length} className="py-8 text-muted">Aucune ligne ne correspond. Vérifiez le mot cherché ou la colonne choisie.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-note text-muted" aria-live="polite">{plural(data.totalItems, 'ligne')}, page {query.page + 1} sur {totalPages}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={query.page === 0} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>Page précédente</Button>
              <Button variant="secondary" size="sm" disabled={query.page + 1 >= totalPages} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>Page suivante</Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const isNumeric = (c: ColumnInfo) => c.type === 'INTEGER' || c.type === 'DECIMAL'

/** Identifier columns (id, player_id…) are shown as is, without thousands separators. */
function isIdentifier(name: string): boolean {
  const n = name.toLowerCase()
  return n === 'id' || n.endsWith('_id') || n.endsWith(' id')
}

function display(value: CellValue | undefined, identifier = false): string {
  if (value === null || value === undefined) return '–'
  if (typeof value === 'number') return identifier ? String(value) : formatNumber(value)
  if (typeof value === 'boolean') return value ? 'oui' : 'non'
  return value
}
