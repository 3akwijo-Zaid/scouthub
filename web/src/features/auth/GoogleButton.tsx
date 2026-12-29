import { useEffect, useRef, useState } from 'react'
import { api, toApiError } from '@/lib/api'

interface GoogleId {
  initialize: (options: { client_id: string; callback: (r: { credential: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void
}

declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const SCRIPT = 'https://accounts.google.com/gsi/client'

let setting: Promise<string | null> | undefined
let library: Promise<GoogleId> | undefined
/** Google keeps one callback for the page: it calls whichever button is on screen. */
let onCredential: (credential: string) => void = () => {}

/** Client id set by the administrator, null while there is none. */
function readSetting(): Promise<string | null> {
  setting ??= api.get<{ clientId: string | null }>('/auth/google').then((r) => r.data.clientId || null)
  setting.then((id) => { if (!id) setting = undefined }, () => { setting = undefined }) // may be set in a minute: ask again
  return setting
}

function loadLibrary(clientId: string): Promise<GoogleId> {
  library ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => {
      const id = window.google?.accounts.id
      if (!id) { reject(new Error('Google Identity Services missing')); return }
      id.initialize({ client_id: clientId, callback: (r) => onCredential(r.credential) })
      resolve(id)
    }
    script.onerror = () => { script.remove(); reject(new Error('Google Identity Services blocked')) }
    document.head.append(script)
  })
  library.catch(() => { library = undefined })
  return library
}

/** Google's own button, or ours when the platform has no client id yet: it then says what is missing. */
export function GoogleButton({ busy, onSignIn, align = 'center' }: {
  busy: boolean
  /** Receives the token Google signed. */
  onSignIn: (credential: string) => void
  align?: 'center' | 'start'
}) {
  const [clientId, setClientId] = useState<string | null | undefined>(undefined)
  const [problem, setProblem] = useState<string | null>(null)
  const slot = useRef<HTMLDivElement>(null)
  const latest = useRef(onSignIn)
  latest.current = onSignIn

  useEffect(() => {
    let live = true
    onCredential = (credential) => latest.current(credential)
    readSetting().catch(() => null).then((id) => live && setClientId(id))
    return () => { live = false; onCredential = () => {} }
  }, [])

  useEffect(() => {
    if (!clientId) return
    let live = true
    loadLibrary(clientId).then((id) => {
      const el = slot.current
      if (!live || !el) return
      setProblem(null)
      el.replaceChildren()
      id.renderButton(el, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'center', locale: 'fr',
        width: Math.min(400, Math.floor(el.clientWidth)),
      })
    }).catch(() => live && setProblem('Le bouton Google ne s’est pas chargé. Vérifiez votre connexion ou votre bloqueur de publicité, ou utilisez votre e-mail.'))
    return () => { live = false }
  }, [clientId])

  async function tryAgain() {
    setProblem(null)
    try {
      const id = await readSetting()
      if (id) setClientId(id)
      else setProblem('La connexion Google n’est pas encore activée : il manque GOOGLE_CLIENT_ID dans le fichier .env du serveur. En attendant, utilisez votre e-mail.')
    } catch (err) {
      setProblem(toApiError(err).message)
    }
  }

  return (
    <div className="grid gap-3">
      {clientId === null ? (
        <button type="button" onClick={() => void tryAgain()}
          className={`min-h-[44px] w-full max-w-[400px] rounded-full bg-white px-5 font-semibold text-[#1f1f1f] transition-colors hover:bg-[#e8edf5] ${align === 'center' ? 'justify-self-center' : ''}`}>
          Continuer avec Google
        </button>
      ) : (
        // light scheme: a dark page would give Google's transparent frame a white background
        <div ref={slot} aria-busy={busy} className={`flex min-h-[44px] [color-scheme:light] ${align === 'center' ? 'justify-center' : 'justify-start'} ${busy ? 'pointer-events-none opacity-50' : ''}`} />
      )}
      <p role="status" className="text-note text-muted empty:hidden">{problem}</p>
    </div>
  )
}
