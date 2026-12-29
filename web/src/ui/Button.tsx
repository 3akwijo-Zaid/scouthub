import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Spinner } from './Spinner'
import { cx } from './cx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-action text-white hover:brightness-110',
  secondary: 'border border-line/45 bg-surface text-fg hover:border-line/80 hover:bg-mist',
  ghost: 'text-muted hover:bg-mist hover:text-fg',
  danger: 'border border-down/45 bg-surface text-down hover:bg-down/10',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-note sm:h-8',
  md: 'h-11 px-4 sm:h-10',
  lg: 'h-12 px-5 short:h-10',
}

const base = 'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control font-semibold transition-colors'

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
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(base, 'disabled:pointer-events-none disabled:opacity-50', VARIANTS[variant], SIZES[size], className)} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  )
})

/** Navigation that looks like a button. */
export function ButtonLink({ variant = 'primary', size = 'md', className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={cx(base, VARIANTS[variant], SIZES[size], className)} {...rest} />
}
