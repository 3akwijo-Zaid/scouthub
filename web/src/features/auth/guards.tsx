import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ButtonLink, EmptyState, PageSpinner } from '@/ui'
import { hasRole, useSession } from './session'
import type { Role } from './types'

/** Children (or nested routes) only for logged-in users; others go to /login and come back after. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const status = useSession((s) => s.status)
  const location = useLocation()
  if (status === 'checking') return <PageSpinner label="Vérification de la session…" />
  if (status === 'anonymous') {
    const next = location.pathname + location.search
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  return children ? <>{children}</> : <Outlet />
}

/** Children (or nested routes) only for the given roles; others see an explanation, not a blank page. */
export function RequireRole({ roles, children }: { roles: Role[]; children?: ReactNode }) {
  const user = useSession((s) => s.user)
  if (!hasRole(user, ...roles)) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <EmptyState title="Cette page est réservée" action={<ButtonLink to="/">Revenir à l’accueil</ButtonLink>}>
          Votre rôle ne permet pas de l’ouvrir. Un administrateur peut le modifier.
        </EmptyState>
      </div>
    )
  }
  return children ? <>{children}</> : <Outlet />
}

/** Login / register pages: a logged-in user is sent to where they were going. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status)
  const location = useLocation()
  if (status === 'authenticated') {
    return <Navigate to={safeNext(new URLSearchParams(location.search).get('next'))} replace />
  }
  return <>{children}</>
}

/** Only same-app paths are allowed as a post-login destination (no open redirect). */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}
