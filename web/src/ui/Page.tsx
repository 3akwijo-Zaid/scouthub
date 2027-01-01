import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { cx } from './cx'

/** Every page starts with this: what you can do here, one line of help, the page's actions. */
export function PageHeader({ title, lead, actions, back }: {
  title: ReactNode
  lead?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
}) {
  return (
    <header className="mb-7">
      {back && (
        <Link to={back.to} className="mb-3 -ml-1 inline-flex items-center gap-1 rounded text-note font-medium text-muted hover:text-fg">
          <Icon name="back" className="h-4 w-4" />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight sm:text-title">{title}</h1>
          {lead && <p className="mt-2 max-w-[68ch] text-muted">{lead}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

export function Section({ title, note, actions, children, id, className }: {
  title: ReactNode
  note?: ReactNode
  actions?: ReactNode
  children: ReactNode
  id?: string
  className?: string
}) {
  return (
    <section className={cx('min-w-0', className)} aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={id} className="text-section">{title}</h2>
        {actions}
      </div>
      {note && <p className="-mt-1 mb-4 max-w-[72ch] text-note text-muted">{note}</p>}
      {children}
    </section>
  )
}

export interface Stat {
  label: string
  value: ReactNode
  note?: ReactNode
}

/** Headline numbers on one line, separated by space rather than boxes. */
export function StatRow({ items, className }: { items: Stat[]; className?: string }) {
  return (
    <dl className={cx('grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12', className)}>
      {items.map((s) => (
        <div key={s.label} className="flex flex-col">
          <dt className="sh-label">{s.label}</dt>
          <dd className="mt-0.5 whitespace-nowrap font-display text-[1.625rem] font-semibold leading-tight">{s.value}</dd>
          {s.note && <dd className="text-note text-muted">{s.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** Label and value pairs (player facts, file details). Missing values say so. */
export function Facts({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cx('grid grid-cols-2 gap-x-8 gap-y-7 sm:grid-cols-3', className)}>
      {items.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="sh-label flex items-center gap-2"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />{f.label}</dt>
          <dd className="mt-2 break-words pl-3.5 text-xl font-medium tracking-[-0.01em] text-fg">
            {f.value === null || f.value === undefined || f.value === '' ? <span className="font-normal text-muted">Non renseigné</span> : f.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
