import { useEffect, useState, type FormEvent } from 'react'
import { toApiError } from '@/lib/api'
import { Alert, Button, cx, Dialog, Field, showToast } from '@/ui'
import { MARKS, playerMarks, sendObservation, VERDICTS, type MarkSet, type PlayerMarks, type Verdict } from './api'
import { apart, MarksShape } from './MarksShape'

const TONES: Record<Verdict, string> = { SIGN: 'bg-up text-bg', FOLLOW: 'bg-warn text-bg', PASS: 'bg-down text-bg' }

/** An observation written at the desk. At the ground, the mobile app adds the photo, the place and the zones. */
export function ObserveDialog({ player, matchLabel, question, onClose, onSent }: {
  player: { id: number; name: string }
  matchLabel?: string
  /** What the recruiter wants to know. */
  question?: string
  onClose: () => void
  onSent: () => void
}) {
  const [marks, setMarks] = useState<MarkSet>({})
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [note, setNote] = useState('')
  const [match, setMatch] = useState(matchLabel ?? '')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [all, setAll] = useState<PlayerMarks>({ voters: 0, others: {}, mine: {} })
  useEffect(() => {
    let live = true
    playerMarks(player.id).then((m) => { if (live) setAll(m) }).catch(() => {}) // he can mark him alone
    return () => { live = false }
  }, [player.id])
  // each average shows once its mark is given: nobody is told what to think first
  const others = Object.fromEntries(MARKS.filter((m) => marks[m.key] != null && all.others[m.key] != null).map((m) => [m.key, all.others[m.key]])) as MarkSet
  const words = apart(marks, all)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!verdict) { setError('Choisissez votre avis avant d’envoyer.'); return }
    setSending(true)
    setError('')
    try {
      await sendObservation({ playerId: player.id, playerName: player.name, matchLabel: match.trim() || undefined, verdict, note: note.trim() || undefined, ...marks })
      showToast(`Observation envoyée. Elle est sur la fiche de ${player.name}.`)
      onClose()
      onSent()
    } catch (err) {
      setError(toApiError(err).message)
      setSending(false)
    }
  }

  return (
    <Dialog title={player.name} onClose={onClose} locked={sending}>
      <form onSubmit={(e) => void send(e)} className="grid gap-5">
        {question && <p className="border-l-[3px] border-accent pl-3">{question}</p>}
        <MarksShape mine={marks} others={others} onMark={(key, v) => setMarks((s) => ({ ...s, [key]: v }))} className="mx-auto max-w-sm" />
        <p aria-live="polite" className="min-h-[2.6em] text-center font-display text-lg font-black leading-tight tracking-[-0.02em]">
          {words ?? <span className="font-sans text-note font-normal tracking-normal text-muted">Tirez les coins.{all.voters > 0 && ` La moyenne de ${all.voters} avis apparaît en bleu à chaque note donnée.`}</span>}
        </p>
        <div className="grid gap-2">
          {MARKS.map((m) => <MarkRow key={m.key} label={m.label} value={marks[m.key] ?? 0} onChange={(v) => setMarks((s) => ({ ...s, [m.key]: v || undefined }))} />)}
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Votre avis</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(VERDICTS) as Verdict[]).map((v) => (
              <label key={v} className={cx('grid cursor-pointer place-items-center rounded-xl px-2 py-3.5 text-center font-bold transition-[background-color,transform] duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent', verdict === v ? cx(TONES[v], 'scale-[1.03]') : 'bg-raised hover:bg-mist')}>
                <input type="radio" name="verdict" className="sr-only" checked={verdict === v} onChange={() => setVerdict(v)} />{VERDICTS[v]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-2">
          <span className="text-sm font-semibold">Ce que vous avez vu</span>
          <textarea className="sh-input" rows={4} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Première touche, jeu sans ballon, attitude…" />
        </label>
        <Field label="Le match (facultatif)" value={match} maxLength={150} onChange={(e) => setMatch(e.target.value)} />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={sending}>Annuler</Button>
          <Button type="submit" loading={sending}>Envoyer l’observation</Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Five blocks that fill up to the pointer. A native range underneath gives the keyboard and the screen reader. */
function MarkRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [over, setOver] = useState(0)
  const shown = over || value
  return (
    <label className="grid grid-cols-[6rem_minmax(0,1fr)_1.5rem] items-center gap-3 rounded has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-accent">
      <span className="font-medium">{label}</span>
      <span className="relative flex h-9 items-end gap-1" onPointerLeave={() => setOver(0)}>
        <input type="range" min={0} max={5} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={value ? `${value} sur 5` : 'pas de note'} className="sr-only" />
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} aria-hidden="true" onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(i) }} onClick={(e) => { e.preventDefault(); setOver(0); onChange(value === i ? 0 : i) }}
            style={{ height: `${40 + i * 12}%`, transitionDelay: `${i * 18}ms` }}
            className={cx('flex-1 cursor-pointer rounded-md transition-colors duration-150', i <= shown ? (over ? 'bg-accent/70' : 'bg-accent') : 'bg-raised')} />
        ))}
      </span>
      <span className="text-right font-display text-lg font-black">{shown || '–'}</span>
    </label>
  )
}
