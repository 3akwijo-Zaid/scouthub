import { useState, type ChangeEvent, type FormEvent } from 'react'
import { api, toApiError, type ApiError } from '@/lib/api'
import { day } from '@/lib/format'
import { Alert, Button, Facts, Field, PageHeader, RoleBadge } from '@/ui'
import { useSession } from './session'
import type { User } from './types'


export function ProfilePage() {
  const user = useSession((s) => s.user)
  if (!user) return null
  return (
    <div className="max-w-2xl">
      <PageHeader title="Votre compte" />
      <Facts items={[
        { label: 'E-mail', value: user.email },
        { label: 'Rôle', value: <RoleBadge role={user.role} /> },
        { label: 'Membre depuis', value: day(user.createdAt) },
      ]} />
      <p className="mt-4 text-note text-muted">Pour changer de rôle, adressez-vous à un administrateur.</p>
      <NameForm user={user} />
      {user.hasPassword === false ? (
        <section className="mt-10">
          <h2 className="text-section">Connexion</h2>
          <p className="mt-2 text-muted">Vous vous connectez avec Google. Ce compte n’a pas de mot de passe.</p>
        </section>
      ) : <PasswordForm />}
    </div>
  )
}

function NameForm({ user }: { user: User }) {
  const setUser = useSession((s) => s.setUser)
  const [fullName, setFullName] = useState(user.fullName ?? '')
  const [state, setState] = useState<{ saving: boolean; error: ApiError | null; saved: boolean }>({ saving: false, error: null, saved: false })
  const unchanged = fullName.trim() === (user.fullName ?? '')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setState({ saving: true, error: null, saved: false })
    try {
      const { data } = await api.put<User>('/auth/me', { fullName: fullName.trim() })
      setUser(data)
      setState({ saving: false, error: null, saved: true })
    } catch (err) {
      setState({ saving: false, error: toApiError(err), saved: false })
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-10 grid gap-4">
      <h2 className="text-section">Votre nom</h2>
      {state.error && <Alert tone="danger">{state.error.message}</Alert>}
      {state.saved && <Alert tone="success">Nom enregistré.</Alert>}
      <Field id="profile-name" label="Nom complet" autoComplete="name" maxLength={150} value={fullName}
        onChange={(e) => { setFullName(e.target.value); setState((s) => ({ ...s, saved: false })) }}
        error={state.error?.fields.fullName} />
      <div><Button type="submit" variant="secondary" loading={state.saving} disabled={unchanged}>Enregistrer le nom</Button></div>
    </form>
  )
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [state, setState] = useState<{ saving: boolean; error: ApiError | null; saved: boolean }>({ saving: false, error: null, saved: false })
  const mismatch = form.confirm.length > 0 && form.confirm !== form.newPassword
  const canSubmit = form.currentPassword && form.newPassword.length >= 8 && form.newPassword === form.confirm

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setState({ saving: true, error: null, saved: false })
    try {
      await api.put('/auth/me/password', { currentPassword: form.currentPassword, newPassword: form.newPassword })
      setForm({ currentPassword: '', newPassword: '', confirm: '' })
      setState({ saving: false, error: null, saved: true })
    } catch (err) {
      setState({ saving: false, error: toApiError(err), saved: false })
    }
  }

  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [key]: e.target.value })
    setState((s) => ({ ...s, saved: false }))
  }

  return (
    <form onSubmit={onSubmit} className="mt-10 grid gap-4">
      <h2 className="text-section">Mot de passe</h2>
      {state.error && <Alert tone="danger">{state.error.message}</Alert>}
      {state.saved && <Alert tone="success">Mot de passe modifié.</Alert>}
      <Field id="pw-current" label="Mot de passe actuel" type="password" autoComplete="current-password"
        value={form.currentPassword} onChange={set('currentPassword')} error={state.error?.fields.currentPassword} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pw-new" label="Nouveau mot de passe" type="password" autoComplete="new-password" maxLength={72}
          hint="8 caractères minimum." value={form.newPassword} onChange={set('newPassword')} error={state.error?.fields.newPassword} />
        <Field id="pw-confirm" label="Nouveau mot de passe, encore" type="password" autoComplete="new-password" maxLength={72}
          value={form.confirm} onChange={set('confirm')} error={mismatch ? 'Les deux mots de passe sont différents.' : undefined} />
      </div>
      <div><Button type="submit" variant="secondary" loading={state.saving} disabled={!canSubmit}>Changer le mot de passe</Button></div>
    </form>
  )
}
