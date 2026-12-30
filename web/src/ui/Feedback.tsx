import { forwardRef, type ReactNode } from 'react'
import type { Role } from '@/features/auth/types'
import { Button } from './Button'
import { Shirt } from './Shirt'
import { cx } from './cx'

type Tone = 'danger' | 'success' | 'info' | 'warn'

const ALERT: Record<Tone, string> = {
  danger: 'bg-down/10 text-down',
  success: 'bg-up/10 text-up',
  info: 'bg-mist text-fg',
  warn: 'bg-warn/10 text-warn',
}

/** Message block; focusable (tabIndex -1) so a form can move focus to it after a failed submit. */
export const Alert = forwardRef<HTMLDivElement, { tone?: Tone; children: ReactNode; className?: string }>(function Alert(
  { tone = 'info', children, className },
  ref,
) {
  return (
    <div ref={ref} tabIndex={-1} role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('rounded-control px-4 py-3 text-note font-medium focus:outline-none', ALERT[tone], className)}>
      {children}
    </div>
  )
})

/** Something failed to load: says what, and offers the retry. */
export function ErrorState({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-down/10 px-5 py-4 text-down">
      <p className="font-medium">{children}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Réessayer</Button>}
    </div>
  )
}

/** Nothing to show: why, and what to do about it. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-5 rounded-panel bg-mist px-6 py-8 sm:flex-row sm:items-center sm:px-8">
      <Shirt kit="empty-dark" className="h-14 w-16 shrink-0" />
      <div className="flex-1">
        <h2 className="text-section">{title}</h2>
        {children && <div className="mt-1 max-w-[60ch] text-muted">{children}</div>}
      </div>
      {action}
    </div>
  )
}

/** Placeholder rows while a list loads; announced once to screen readers. */
export function LoadingRows({ rows = 6, label = 'Chargement', className = 'h-11' }: { rows?: number; label?: string; className?: string }) {
  return (
    <div role="status" className="grid gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true" className={cx('sh-skeleton block', className)} />)}
    </div>
  )
}

/** Short status word. Colour never carries the meaning alone: the word does. */
export function Tag({ tone = 'neutral', children }: { tone?: 'neutral' | 'up' | 'down' | 'warn' | 'accent'; children: ReactNode }) {
  const tones = { neutral: 'bg-raised text-fg', up: 'bg-up/10 text-up', down: 'bg-down/10 text-down', warn: 'bg-warn/10 text-warn', accent: 'bg-accent/10 text-accent' }
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-note font-medium', tones[tone])}>{children}</span>
}

/** Signed percentage: "+18 %" green, "−14 %" red, "stable" when it did not move. */
export function Delta({ pct, className }: { pct?: number | null; className?: string }) {
  if (pct == null || !Number.isFinite(pct)) return <span className={cx('text-muted', className)}>–</span>
  const rounded = Math.round(pct)
  if (rounded === 0) return <span className={cx('text-muted', className)}>stable</span>
  return (
    <span className={cx('whitespace-nowrap font-semibold', rounded > 0 ? 'text-up' : 'text-down', className)}>
      <span aria-hidden="true" className="mr-0.5 text-[0.75em]">{rounded > 0 ? '▲' : '▼'}</span>
      {rounded > 0 ? '+' : '−'}{Math.abs(rounded).toLocaleString('fr-FR')} %
    </span>
  )
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrateur',
  ANALYST: 'Analyste',
  SCOUT: 'Scout',
  RECRUITER: 'Recruteur',
}

export function RoleBadge({ role }: { role: Role }) {
  return <Tag tone={role === 'ADMIN' ? 'accent' : 'neutral'}>{ROLE_LABELS[role]}</Tag>
}
