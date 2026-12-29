import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { hasRole } from '@/features/auth/session'
import { useShortlist } from '@/features/shortlist/store'
import { api, toApiError, type ApiError } from '@/lib/api'
import { day } from '@/lib/format'
import { Alert, Button, Field, RoleBadge, showToast } from '@/ui'
import { BackShirt } from './BackShirt'
import { GoogleButton, readSetting } from './GoogleButton'
import { useSession } from './session'
import type { User } from './types'

export function ProfilePage() {
  const user = useSession((s) => s.user)
  const logout = useSession((s) => s.logout)
  const navigate = useNavigate()
  const followed = useShortlist((s) => s.items.length)
  const [name, setName] = useState(user?.fullName ?? '')
  if (!user) return null
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h1 className="break-words text-[2.25rem] leading-[0.95] sm:text-title">{name.trim() || user.email.split('@')[0]}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted"><RoleBadge role={user.role} /> depuis le {day(user.createdAt)}</p>
        <BackShirt name={name || user.email.split('@')[0]} number={followed} className="mx-auto mt-6 w-[min(100%,20rem)] lg:mx-0 lg:w-[min(100%,27rem)]" />
        <p className="mt-2 text-center text-note text-muted lg:w-[min(100%,27rem)]">
          {followed === 0 ? 'Votre numéro monte à chaque joueur suivi.' : followed === 1 ? 'Votre numéro : 1 joueur dans votre shortlist.' : `Votre numéro : les ${followed} joueurs de votre shortlist.`}
        </p>
      </div>

      <div className="grid gap-5 self-start">
        <NameForm user={user} name={name} onChange={setName} />
        <GoogleBlock user={user} />
        <PasswordForm key={String(user.hasPassword)} first={user.hasPassword === false} />
        <Block title="Session">
          <p className="text-muted">Vous êtes connecté avec <span className="break-all text-fg">{user.email}</span>. Pour changer de rôle, adressez-vous à un administrateur.</p>
          <div><Button type="button" variant="secondary" onClick={() => { logout(); navigate('/login') }}>Se déconnecter</Button></div>
        </Block>
      </div>
    </div>
  )
}

function Block({ title, children, onSubmit }: { title: string; children: ReactNode; onSubmit?: (e: FormEvent) => void }) {
  const body = <><h2 className="text-section">{title}</h2>{children}</>
  const look = 'sh-panel grid gap-4 p-5 transition-colors focus-within:border-accent/60 sm:p-7'
  return onSubmit ? <form onSubmit={onSubmit} noValidate className={look}>{body}</form> : <section className={look}>{body}</section>
}

function NameForm({ user, name, onChange }: { user: User; name: string; onChange: (name: string) => void }) {
  const setUser = useSession((s) => s.setUser)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const unchanged = name.trim() === (user.fullName ?? '')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (unchanged) return
    setSaving(true)
    setError(null)
    try {
      const { data } = await api.put<User>('/auth/me', { fullName: name.trim() })
      setUser(data)
      onChange(data.fullName ?? '')
      showToast('Nom enregistré.')
    } catch (err) {
      setError(toApiError(err))
    }
    setSaving(false)
  }

  return (
    <Block title="Nom" onSubmit={onSubmit}>
      {error && !error.fields.fullName && <Alert tone="danger">{error.message}</Alert>}
      <Field id="profile-name" label="Nom complet" autoComplete="name" maxLength={150} value={name} onChange={(e) => onChange(e.target.value)}
        error={error?.fields.fullName} hint="Votre dernier mot s’imprime sur le maillot." />
      <div><Button type="submit" loading={saving} disabled={unchanged}>Enregistrer le nom</Button></div>
    </Block>
  )
}

/** Links or unlinks Google. Hidden when the platform has no Google client id, except for the administrator who can add it. */
function GoogleBlock({ user }: { user: User }) {
  const setUser = useSession((s) => s.setUser)
  const [clientId, setClientId] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    readSetting().then((id) => live && setClientId(id)).catch(() => {}) // no answer: the rest of the page still works
    return () => { live = false }
  }, [])

  async function change(call: Promise<{ data: User }>, done: string) {
    setBusy(true)
    setError(null)
    try {
      setUser((await call).data)
      showToast(done)
    } catch (err) {
      setError(toApiError(err).message)
    }
    setBusy(false)
  }

  if (!user.hasGoogle && !clientId) {
    if (clientId === undefined || !hasRole(user, 'ADMIN')) return null
    return (
      <Block title="Google">
        <p className="text-muted">La connexion avec Google n’est pas activée. Ajoutez un identifiant client Google dans <code className="text-fg">GOOGLE_CLIENT_ID</code> (fichier <code className="text-fg">.env</code>), puis relancez l’API. Les étapes sont dans le README.</p>
      </Block>
    )
  }
  return (
    <Block title="Google">
      {error && <Alert tone="danger">{error}</Alert>}
      {user.hasGoogle ? (
        <>
          <p>Votre compte est relié à Google.</p>
          {user.hasPassword === false
            ? <p className="text-note text-muted">Pour vous en passer, choisissez d’abord un mot de passe.</p>
            : <div><Button type="button" variant="secondary" loading={busy} onClick={() => void change(api.delete<User>('/auth/me/google'), 'Google n’est plus relié.')}>Ne plus utiliser Google</Button></div>}
        </>
      ) : (
        <>
          <p className="text-muted">Reliez votre compte une fois, puis connectez-vous sans mot de passe, ici et sur votre téléphone.</p>
          <div className="[&>div]:justify-start"><GoogleButton clientId={clientId!} busy={busy} onSignIn={(credential) => void change(api.put<User>('/auth/me/google', { credential }), 'Compte relié à Google.')} /></div>
        </>
      )}
    </Block>
  )
}

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' }

/** `first`: an account opened with Google chooses its first password, so there is no current one to ask. */
function PasswordForm({ first }: { first: boolean }) {
  const user = useSession((s) => s.user)
  const setUser = useSession((s) => s.setUser)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const mismatch = form.confirm.length > 0 && form.confirm !== form.newPassword
  const canSubmit = (first || form.currentPassword) && form.newPassword.length >= 8 && form.newPassword === form.confirm

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError(null)
    try {
      await api.put('/auth/me/password', { newPassword: form.newPassword, ...(first ? {} : { currentPassword: form.currentPassword }) })
      setForm(EMPTY)
      showToast(first ? 'Mot de passe créé.' : 'Mot de passe modifié.')
      if (first && user) setUser({ ...user, hasPassword: true })
    } catch (err) {
      setError(toApiError(err))
    }
    setSaving(false)
  }

  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value })

  return (
    <Block title={first ? 'Choisir un mot de passe' : 'Mot de passe'} onSubmit={onSubmit}>
      {error && <Alert tone="danger">{error.message}</Alert>}
      {first
        ? <p className="text-muted">Vous vous connectez avec Google. Un mot de passe vous servira de secours.</p>
        : <Field id="pw-current" label="Mot de passe actuel" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pw-new" label="Nouveau mot de passe" type="password" autoComplete="new-password" maxLength={72}
          hint="8 caractères minimum." value={form.newPassword} onChange={set('newPassword')} error={error?.fields.newPassword} />
        <Field id="pw-confirm" label="Le même, encore" type="password" autoComplete="new-password" maxLength={72}
          value={form.confirm} onChange={set('confirm')} error={mismatch ? 'Les deux mots de passe sont différents.' : undefined} />
      </div>
      <div><Button type="submit" loading={saving} disabled={!canSubmit}>{first ? 'Créer le mot de passe' : 'Changer le mot de passe'}</Button></div>
    </Block>
  )
}
