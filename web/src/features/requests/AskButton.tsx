import { useEffect, useState, type FormEvent } from 'react'
import type { Player } from '@/features/players/api'
import { toApiError } from '@/lib/api'
import { plural } from '@/lib/format'
import { Alert, Button, cx, Dialog, Field, LoadingRows, showToast } from '@/ui'
import { getScouts, postRequest, type AvailableScout } from './api'
import { useRequests } from './store'

const QUESTIONS = ['Son jeu dos au but', 'Son attitude quand il perd le ballon', 'Son endurance en fin de match', 'Son jeu de tête', 'Sa qualité de centre']

/** "Faire observer": sends a scout to see this player. */
export function AskButton({ player }: { player: Player }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Faire observer</Button>
      {open && <AskDialog player={player} onClose={() => setOpen(false)} />}
    </>
  )
}

function AskDialog({ player, onClose }: { player: Player; onClose: () => void }) {
  const [scouts, setScouts] = useState<AvailableScout[] | null>(null)
  const [scout, setScout] = useState('')
  const [match, setMatch] = useState('')
  const [due, setDue] = useState('')
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const put = useRequests((s) => s.put)

  useEffect(() => {
    getScouts().then((s) => { setScouts(s); setScout(s[0]?.id ?? '') }).catch((e) => { setScouts([]); setError(toApiError(e).message) })
  }, [])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError('')
    try {
      const made = await postRequest({ playerId: player.id, scoutId: scout, matchLabel: match || undefined, dueOn: due || undefined, question: question || undefined })
      put(made)
      showToast(`Demande envoyée à ${made.scout}.`)
      onClose()
    } catch (err) {
      setError(toApiError(err).message)
      setSending(false)
    }
  }
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  return (
    <Dialog title={`Qui va voir ${player.name} ?`} onClose={onClose} locked={sending}>
      {!scouts ? <LoadingRows rows={3} label="Chargement des scouts" /> : scouts.length === 0 ? (
        <p className="text-muted">{error || 'Aucun compte scout n’est actif. Un administrateur peut donner ce rôle dans Comptes.'}</p>
      ) : (
        <form onSubmit={(e) => void send(e)} className="grid gap-5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Le scout</legend>
            <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">
              {scouts.map((s) => (
                <label key={s.id} className={cx('flex cursor-pointer items-center gap-3 rounded-xl p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent', scout === s.id ? 'bg-accent text-bg' : 'bg-raised hover:bg-mist')}>
                  <input type="radio" name="scout" value={s.id} checked={scout === s.id} onChange={() => setScout(s.id)} className="sr-only" />
                  <span aria-hidden="true" className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full font-display font-black transition-transform duration-300', scout === s.id ? 'scale-110 bg-bg text-accent' : 'bg-bg text-fg')}>{s.name[0].toUpperCase()}</span>
                  <span className="min-w-0"><span className="block truncate font-bold">{s.name}</span><span className="block text-note opacity-80">{s.open ? `${plural(s.open, 'joueur')} à voir` : 'Disponible'}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <Field label="Le match (facultatif)" value={match} maxLength={150} placeholder={player.club ? `${player.club} contre…` : undefined} onChange={(e) => setMatch(e.target.value)} />
            <Field label="Avant le (facultatif)" type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          <label className="grid gap-2">
            <span className="text-sm font-semibold">Ce que vous voulez savoir (facultatif)</span>
            <textarea className="sh-input" rows={3} maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </label>
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {QUESTIONS.map((q) => <button key={q} type="button" className="rounded-full bg-raised px-3 py-1 text-note font-semibold hover:bg-accent hover:text-bg" onClick={() => setQuestion((v) => (v.includes(q) ? v : [v.trim(), q].filter(Boolean).join('. ')))}>{q}</button>)}
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={sending}>Annuler</Button>
            <Button type="submit" loading={sending} disabled={!scout}>Envoyer la demande</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
