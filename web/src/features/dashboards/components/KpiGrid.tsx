import type { ReactNode } from 'react'

export interface Kpi {
  label: string
  value: ReactNode
  note?: ReactNode
}

/** Row of headline numbers. */
export function KpiGrid({ items }: { items: Kpi[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line/15 bg-line/15 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((k) => (
        <div key={k.label} className="bg-surface px-4 py-4">
          <dt className="text-sm text-muted">{k.label}</dt>
          <dd className="mt-1 font-display text-3xl font-semibold tabular-nums leading-tight">{k.value}</dd>
          {k.note && <dd className="mt-0.5 text-xs text-muted">{k.note}</dd>}
        </div>
      ))}
    </dl>
  )
}
