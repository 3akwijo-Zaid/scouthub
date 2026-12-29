import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { Alert, Button, Field } from '@/ui'
import { GoogleButton, readSetting } from './GoogleButton'
import { safeNext } from './guards'
import { useSession } from './session'

/** E-mail written in the token, only to show which account is being linked. The API does the real check. */
function emailOf(credential: string): string {
  try {
    const bytes = Uint8Array.from(atob(credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    return (JSON.parse(new TextDecoder().decode(bytes)) as { email?: string }).email ?? ''
  } catch {
    return ''
  }
}

/**
 * Google's button above a sign-in form. Shows the form alone when the platform has no Google client id.
 * When an account with a password already uses the address, the password is asked once to link the two.
 */
export function GoogleSignIn({ remember = true, children }: { remember?: boolean; children: ReactNode }) {
  const google = useSession((s) => s.google)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [clientId, setClientId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [linking, setLinking] = useState<string | null>(null)
  const alertRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    readSetting().then((id) => live && setClientId(id)).catch(() => {}) // no answer: the password form still works
    return () => { live = false }
  }, [])

  const signIn = useCallback(async (credential: string, password?: string) => {
    setBusy(true)
    setError(null)
    try {
      await google(credential, password, remember)
      navigate(safeNext(params.get('next')), { replace: true })
    } catch (err) {
      const problem = toApiError(err)
      if (problem.status === 409 && !password) setLinking(credential)
      else setError(problem.message)
      setBusy(false)
    }
  }, [google, navigate, params, remember])

  useEffect(() => { if (error) alertRef.current?.focus() }, [error])

  if (linking) {
    return <LinkForm email={emailOf(linking)} busy={busy} error={error} onSubmit={(password) => void signIn(linking, password)}
      onCancel={() => { setLinking(null); setError(null) }} />
  }

  return (
    <>
      {clientId && (
        <div className="mb-6 grid gap-6 short:mb-4 short:gap-4">
          {error && <Alert ref={alertRef} tone="danger">{error}</Alert>}
          <GoogleButton clientId={clientId} busy={busy} onSignIn={(credential) => void signIn(credential)} />
          <p className="flex items-center gap-4 text-note text-muted before:h-px before:flex-1 before:bg-line/40 after:h-px after:flex-1 after:bg-line/40">ou avec votre e-mail</p>
        </div>
      )}
      {children}
    </>
  )
}

function LinkForm({ email, busy, error, onSubmit, onCancel }: {
  email: string
  busy: boolean
  error: string | null
  onSubmit: (password: string) => void
  onCancel: () => void
}) {
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [error])

  function submit(e: FormEvent) {
    e.preventDefault()
    setMissing(!password)
    if (password) onSubmit(password)
    else input.current?.focus()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6 short:gap-4">
      <Alert tone="info">
        {email ? <><strong>{email}</strong> a déjà un compte</> : 'Vous avez déjà un compte'} avec un mot de passe. Saisissez-le une fois : ensuite, Google suffira.
      </Alert>
      <input type="email" hidden autoComplete="username" value={email} readOnly />
      <Field ref={input} id="google-link-password" label="Mot de passe ScoutHub" type="password" autoComplete="current-password"
        value={password} onChange={(e) => { setPassword(e.target.value); setMissing(false) }}
        error={missing ? 'Saisissez votre mot de passe.' : error ?? undefined} />
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <Button type="button" variant="secondary" size="lg" onClick={onCancel} disabled={busy}>Retour</Button>
        <Button type="submit" size="lg" loading={busy}>Relier Google</Button>
      </div>
    </form>
  )
}
