import { forwardRef, type ButtonHTMLAttributes, type PointerEvent } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Spinner } from './Spinner'
import { cx } from './cx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-action text-bg [--flood:#eef2f8]',
  secondary: 'border border-line/45 bg-surface text-fg hover:border-accent hover:text-bg focus-visible:text-bg [--flood:rgb(var(--sh-accent))]',
  ghost: 'text-muted hover:text-fg [--flood:rgb(var(--sh-raised))]',
  danger: 'border border-down/45 bg-surface text-down hover:text-bg focus-visible:text-bg [--flood:rgb(var(--sh-down))]',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-note sm:h-8',
  md: 'h-11 px-5 sm:h-10',
  lg: 'h-14 px-7 text-base short:h-12',
}

const base = 'sh-btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold tracking-tight'

/** The flood starts where the pointer comes in. */
function floodFrom(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--bx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--by', `${e.clientY - r.top}px`)
}

/** Pulled by the pointer, a few pixels at most. */
function lean(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--tx', `${((e.clientX - r.left) / r.width - 0.5) * 12}px`)
  e.currentTarget.style.setProperty('--ty', `${((e.clientY - r.top) / r.height - 0.5) * 10}px`)
}

function release(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--tx')
  e.currentTarget.style.removeProperty('--ty')
}

const alive = { onPointerEnter: floodFrom, onPointerMove: lean, onPointerLeave: release }

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} {...alive} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(base, 'disabled:pointer-events-none disabled:opacity-50', VARIANTS[variant], SIZES[size], className)} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  )
})

/** Navigation that looks like a button. */
export function ButtonLink({ variant = 'primary', size = 'md', className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link {...alive} className={cx(base, VARIANTS[variant], SIZES[size], className)} {...rest} />
}
