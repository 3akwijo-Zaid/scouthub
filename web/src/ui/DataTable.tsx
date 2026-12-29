import type { ReactNode } from 'react'
import { cx } from './cx'
import { PHONE, useMedia } from './hooks'

export interface Column<T> {
  key: string
  label: string
  render: (row: T) => ReactNode
  numeric?: boolean
  /** Clicking the header calls onSort with this key. */
  sortable?: boolean
  /** On phones: the row's title, its corner action, or a labelled value (default). */
  card?: 'title' | 'action' | 'hidden'
  className?: string
}

export interface Sort {
  key: string
  dir: 'asc' | 'desc'
}

/**
 * The table used by every list. On phones each row becomes a card: title, labelled values and
 * the row's action, so nothing scrolls sideways.
 */
export function DataTable<T>({ label, columns, rows, rowKey, sort, onSort, isSelected, className }: {
  label: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  sort?: Sort
  onSort?: (key: string) => void
  isSelected?: (row: T) => boolean
  className?: string
}) {
  const phone = useMedia(PHONE)

  if (phone) {
    const title = columns.find((c) => c.card === 'title') ?? columns[0]
    const action = columns.find((c) => c.card === 'action')
    const values = columns.filter((c) => c !== title && c !== action && c.card !== 'hidden')
    return (
      <ul aria-label={label} className={cx('divide-y divide-line/20 border-y border-line/20', className)}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">{title.render(row)}</div>
              {action?.render(row)}
            </div>
            <dl className="mt-2.5 grid grid-cols-3 gap-x-4 gap-y-2">
              {values.map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-note leading-snug text-muted">{c.label}</dt>
                  <dd className="break-words text-note font-medium">{c.render(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="sh-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key
              return (
                <th key={c.key} scope="col" className={cx(c.numeric && 'text-right')}
                  aria-sort={c.sortable ? (active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                  {c.card === 'action' ? <span className="sr-only">{c.label}</span> : c.sortable && onSort ? (
                    <button type="button" onClick={() => onSort(c.key)}
                      className={cx('inline-flex items-center gap-1 hover:text-fg', active && 'font-semibold text-claret')}>
                      {c.label}<SortMark dir={active ? sort.dir : undefined} />
                    </button>
                  ) : c.label}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={cx('transition-colors hover:bg-mist/70', isSelected?.(row) && 'bg-mist')}>
              {columns.map((c) => (
                <td key={c.key} className={cx(c.numeric && 'whitespace-nowrap text-right', c.className)}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SortMark({ dir }: { dir?: 'asc' | 'desc' }) {
  return (
    <svg viewBox="0 0 8 12" className="h-2.5 w-2 fill-current" aria-hidden="true">
      <path d="M4 0 7.5 4.5h-7z" opacity={dir === 'asc' ? 1 : 0.25} />
      <path d="M4 12 .5 7.5h7z" opacity={dir === 'desc' ? 1 : 0.25} />
    </svg>
  )
}

/** Same column: flip the direction. New column: start with the largest values (or A to Z for text). */
export function nextSort(current: Sort, key: string, textKeys: string[] = []): Sort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: textKeys.includes(key) ? 'asc' : 'desc' }
}
