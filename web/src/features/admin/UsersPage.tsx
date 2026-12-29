import { useCallback, useEffect, useState } from 'react'
import { api, toApiError } from '@/lib/api'
import { useSession } from '@/features/auth/session'
import type { Role, User } from '@/features/auth/types'
import { plural } from '@/lib/format'
import { Button, DataTable, EmptyState, ErrorState, FilterBar, LoadingRows, PageHeader, ROLE_LABELS, Select, Tag, type Column } from '@/ui'

const ROLES: Role[] = ['SCOUT', 'RECRUITER', 'ANALYST', 'ADMIN']
const day = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })
const formatDay = (iso: string | null) => (iso ? day.format(new Date(iso)) : 'Jamais')

/** User and role management (ADMIN): GET /users, PATCH /users/{id}. */
export function UsersPage() {
  const me = useSession((s) => s.user)
  const [users, setUsers] = useState<User[] | null>(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<Role | ''>('')
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async (q: string, r: Role | '') => {
    try {
      const { data } = await api.get<User[]>('/users', { params: { q: q || undefined, role: r || undefined } })
      setUsers(data)
      setError(null)
    } catch (err) {
      setError(toApiError(err).message)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void load(query, role), 250)
    return () => clearTimeout(timer)
  }, [query, role, load])

  async function update(user: User, patch: Partial<Pick<User, 'role' | 'enabled'>>) {
    setBusyId(user.id)
    try {
      const { data } = await api.patch<User>(`/users/${user.id}`, patch)
      setUsers((list) => list?.map((u) => (u.id === data.id ? data : u)) ?? null)
      setError(null)
    } catch (err) {
      setError(toApiError(err).message)
    } finally {
      setBusyId(null)
    }
  }

  const columns: Column<User>[] = [
    { key: 'name', label: 'Personne', card: 'title', render: (u) => (
      <>
        <span className="font-semibold">{u.fullName ?? u.email}</span>{u.id === me?.id && <span className="text-muted"> (vous)</span>}
        {u.fullName && <span className="block break-all text-note text-muted">{u.email}</span>}
      </>
    ) },
    { key: 'role', label: 'Rôle', render: (u) => (
      <select aria-label={`Rôle de ${u.fullName ?? u.email}`} className="sh-input !h-9 !w-auto" value={u.role} disabled={u.id === me?.id || busyId === u.id}
        title={u.id === me?.id ? 'Vous ne pouvez pas changer votre propre rôle.' : undefined}
        onChange={(e) => void update(u, { role: e.target.value as Role })}>
        {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
      </select>
    ) },
    { key: 'status', label: 'Compte', render: (u) => (u.enabled ? 'Actif' : <Tag tone="down">Désactivé</Tag>) },
    { key: 'created', label: 'Inscription', render: (u) => <span className="text-muted">{formatDay(u.createdAt)}</span> },
    { key: 'login', label: 'Dernière visite', render: (u) => <span className="text-muted">{formatDay(u.lastLoginAt)}</span> },
    { key: 'action', label: 'Action', card: 'action', numeric: true, render: (u) => u.id !== me?.id && (
      <Button size="sm" variant={u.enabled ? 'danger' : 'secondary'} loading={busyId === u.id} aria-label={`${u.enabled ? 'Désactiver' : 'Réactiver'} le compte de ${u.fullName ?? u.email}`}
        onClick={() => void update(u, { enabled: !u.enabled })}>{u.enabled ? 'Désactiver' : 'Réactiver'}</Button>
    ) },
  ]
  const active = (query ? 1 : 0) + (role ? 1 : 0)
  const reset = () => { setQuery(''); setRole('') }

  return (
    <>
      <PageHeader title="Gérer les accès" lead="Un nouveau compte a le rôle Scout. Un changement de rôle ou une désactivation prend effet tout de suite." />
      <FilterBar active={active} onReset={reset} summary={users ? plural(users.length, 'compte') : undefined}
        search={<label className="block"><span className="sh-label mb-1.5 block">Rechercher</span>
          <input type="search" className="sh-input" placeholder="Nom ou e-mail" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}>
        <Select label="Rôle" className="md:w-44" value={role} onChange={(v) => setRole(v as Role | '')}>
          <option value="">Tous</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
      </FilterBar>
      {error && <div className="mb-5"><ErrorState onRetry={() => void load(query, role)}>{error}</ErrorState></div>}
      {!users ? !error && <LoadingRows label="Chargement des comptes" className="h-14" />
        : users.length === 0 ? <EmptyState title="Aucun compte ne correspond" action={<Button variant="secondary" onClick={reset}>Effacer les filtres</Button>}>Vérifiez l’orthographe ou choisissez un autre rôle.</EmptyState>
          : <DataTable label="Comptes" columns={columns} rows={users} rowKey={(u) => u.id} />}
    </>
  )
}
