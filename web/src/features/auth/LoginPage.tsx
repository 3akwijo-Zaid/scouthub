import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { Alert, Button, Checkbox, Field, useCalm } from '@/ui'
import { AuthLayout, AuthSwitchLink } from './AuthLayout'
import { GoogleSignIn } from './GoogleSignIn'
import type { Mood } from './pitch'
import { safeNext } from './guards'
import { useSession } from './session'
import { checkEmail, firstInvalid, type FieldErrors } from './validation'

type Key = 'email' | 'password'
const ORDER: Key[] = ['email', 'password']

export function LoginPage() {
  const login = useSession((s) => s.login)
  const notice = useSession((s) => s.notice)
  const clearNotice = useSession((s) => s.clearNotice)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')

  const [values, setValues] = useState({ email: '', password: '' })
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<FieldErrors<Key>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [mood, setMood] = useState<Mood>('play')
  const calm = useCalm()

  const inputs = { email: useRef<HTMLInputElement>(null), password: useRef<HTMLInputElement>(null) }
  const alertRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (formError) alertRef.current?.focus()
  }, [formError])

  const update = (key: Key) => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    if (errors[key]) setErrors((err) => ({ ...err, [key]: undefined }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: FieldErrors<Key> = {
      email: checkEmail(values.email),
      password: values.password ? undefined : 'Saisissez votre mot de passe.',
    }
    setErrors(found)
    const first = firstInvalid(ORDER, found)
    if (first) {
      inputs[first].current?.focus()
      return
    }

    setSubmitting(true)
    setMood('wait')
    setFormError(null)
    clearNotice()
    try {
      await login(values.email.trim(), values.password, remember)
      navigate(safeNext(next), { replace: true })
    } catch (err) {
      const apiError = toApiError(err)
      setErrors(apiError.fields as FieldErrors<Key>)
      setFormError(apiError.message)
      setSubmitting(false)
      setMood(calm ? 'play' : 'post') // so close: the ball comes back off the post
    }
  }

  return (
    <AuthLayout mode="login" mood={mood} title="Connexion" intro="Retrouvez vos joueurs, vos équipes et leurs matchs."
      footer={<>Pas encore de compte ? <AuthSwitchLink to="/register">Créer un compte</AuthSwitchLink></>}>
      <GoogleSignIn remember={remember}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6 short:gap-4">
        {notice && !formError && <Alert tone="warn">{notice}</Alert>}
        {formError && <Alert ref={alertRef} tone="danger">{formError}</Alert>}

        <Field ref={inputs.email} id="login-email" label="E-mail" type="email" autoComplete="username"
          placeholder="prenom@club.fr" value={values.email} onChange={update('email')} error={errors.email} />
        <Field ref={inputs.password} id="login-password" label="Mot de passe" type="password" autoComplete="current-password"
          labelAction={<Link to="/forgot-password" className="sh-link font-normal">Mot de passe oublié ?</Link>}
          value={values.password} onChange={update('password')} error={errors.password} />
        <Checkbox id="login-remember" label="Rester connecté sur cet appareil" checked={remember}
          onChange={(e) => setRemember(e.target.checked)} />

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Connexion' : 'Se connecter'}
        </Button>
      </form>
      </GoogleSignIn>
    </AuthLayout>
  )
}

/** The API has no e-mail reset yet: say so plainly instead of pretending to send one. */
export function ForgotPasswordPage() {
  return (
    <AuthLayout mode="forgot" title="Mot de passe oublié"
      intro="La réinitialisation par e-mail n’est pas encore disponible.">
      <div className="flex flex-col gap-6">
        <Alert tone="info">
          Contactez l’administrateur de la plateforme : il peut vérifier votre compte et vous aider à le récupérer.
        </Alert>
        <Link to="/login" className="sh-link self-start">Revenir à la connexion</Link>
      </div>
    </AuthLayout>
  )
}
