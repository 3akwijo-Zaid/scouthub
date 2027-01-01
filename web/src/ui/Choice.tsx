import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'

/** Arrow keys, Home and End move between the options (shared by Segmented and Tabs). */
function useRoving<T extends string>(values: T[], onChange: (v: T) => void) {
  const refs = useRef(new Map<T, HTMLButtonElement | null>())
  const onKeyDown = (e: KeyboardEvent, current: T) => {
    const i = values.indexOf(current)
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % values.length
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + values.length) % values.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? values.length - 1 : null
    if (next === null) return
    e.preventDefault()
    onChange(values[next])
    refs.current.get(values[next])?.focus()
  }
  return { refs, onKeyDown }
}

export interface Option<T extends string> {
  value: T
  label: ReactNode
}

/** One choice among a few (radio group). */
export function Segmented<T extends string>({ label, options, value, onChange, showLabel = false }: {
  label: string
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  showLabel?: boolean
}) {
  const { refs, onKeyDown } = useRoving(options.map((o) => o.value), onChange)
  return (
    <div className="flex max-w-full flex-col gap-1.5">
      {showLabel && <span className="sh-label" aria-hidden="true">{label}</span>}
      <div role="radiogroup" aria-label={label} className="inline-flex max-w-full self-start overflow-x-auto rounded-control bg-raised p-1">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button key={o.value} ref={(el) => { refs.current.set(o.value, el) }} type="button" role="radio" aria-checked={on}
              tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => onKeyDown(e, o.value)}
              className={cx('h-9 whitespace-nowrap rounded-[5px] px-3 text-note font-semibold transition-colors sm:h-8',
                on ? 'bg-surface text-accent' : 'text-muted hover:text-fg')}>
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Tabs over a panel with id `${id}-panel`. On phones the strip scrolls sideways. */
export function Tabs<T extends string>({ id, label, options, value, onChange }: {
  id: string
  label: string
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
}) {
  const { refs, onKeyDown } = useRoving(options.map((o) => o.value), onChange)
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-line/15 bg-white/[0.04] p-1">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} ref={(el) => { refs.current.set(o.value, el) }} type="button" role="tab" id={`${id}-${o.value}`}
            aria-selected={on} aria-controls={`${id}-panel`} tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)} onKeyDown={(e) => onKeyDown(e, o.value)}
            className={cx('h-10 whitespace-nowrap rounded-xl px-4 text-note font-extrabold transition-colors',
              on ? 'bg-bg text-fg shadow-sm' : 'text-muted hover:text-fg')}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ id, value, children, className }: { id: string; value: string; children: ReactNode; className?: string }) {
  return <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`} className={className}>{children}</div>
}

/** On/off setting that applies immediately. */
export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true"
        className="relative h-6 w-10 shrink-0 rounded-full bg-muted/60 transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-action peer-checked:after:translate-x-4 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
      <span>
        <span className="block font-medium leading-snug">{label}</span>
        {hint && <span className="block text-note text-muted">{hint}</span>}
      </span>
    </label>
  )
}

/** Labelled select, one look everywhere. */
export function Select({ label, value, onChange, children, className, disabled, title }: {
  label: string
  value: string | number
  onChange: (value: string) => void
  children: ReactNode
  className?: string
  disabled?: boolean
  title?: string
}) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="sh-label">{label}</span>
      <select className="sh-input" value={value} disabled={disabled} title={title} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </label>
  )
}
