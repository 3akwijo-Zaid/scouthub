import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'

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

/** Client id set by the administrator, null when Google sign-in is off. */
export function readSetting(): Promise<string | null> {
  setting ??= api.get<{ clientId: string | null }>('/auth/google').then((r) => r.data.clientId || null)
  setting.catch(() => { setting = undefined })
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

/** Google's own button. `clientId` comes from readSetting(). */
export function GoogleButton({ clientId, busy, onSignIn, text = 'continue_with' }: {
  clientId: string
  busy: boolean
  /** Receives the token Google signed. */
  onSignIn: (credential: string) => void
  text?: 'continue_with' | 'signin_with'
}) {
  const [blocked, setBlocked] = useState(false)
  const slot = useRef<HTMLDivElement>(null)
  const latest = useRef(onSignIn)
  latest.current = onSignIn

  useEffect(() => {
    onCredential = (credential) => latest.current(credential)
    return () => { onCredential = () => {} }
  }, [])

  useEffect(() => {
    let live = true
    setBlocked(false)
    loadLibrary(clientId).then((id) => {
      const el = slot.current
      if (!live || !el) return
      el.replaceChildren()
      id.renderButton(el, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text, logo_alignment: 'center', locale: 'fr',
        width: Math.min(400, Math.floor(el.clientWidth)),
      })
    }).catch(() => live && setBlocked(true))
    return () => { live = false }
  }, [clientId, text])

  if (blocked) return <p className="text-note text-muted">Le bouton Google ne s’est pas chargé. Vérifiez votre connexion ou votre bloqueur de publicité, ou utilisez votre e-mail.</p>
  // light scheme: a dark page would give Google's transparent frame a white background
  return <div ref={slot} aria-busy={busy} className={`flex min-h-[44px] justify-center [color-scheme:light] ${busy ? 'pointer-events-none opacity-50' : ''}`} />
}
