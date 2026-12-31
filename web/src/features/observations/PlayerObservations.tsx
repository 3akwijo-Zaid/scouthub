import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import { useRequests } from '@/features/requests/store'
import { day, num } from '@/lib/format'
import { Button, cx, LoadingRows, Pitch, Section, spot, Tag } from '@/ui'
import { MARKS, photoAddress, playerMarks, playerObservations, VERDICTS, worthReading, type Observation, type PlayerMarks } from './api'
import { apart, MarksShape } from './MarksShape'
import { ObserveDialog } from './ObserveDialog'

/** What scouts wrote at the ground about one player. */
export function PlayerObservations({ player }: { player: { id: number; name: string } }) {
  const playerId = player.id
  const scout = hasRole(useSession((s) => s.user), 'SCOUT')
  const [marking, setMarking] = useState(false)
  const requests = useRequests((s) => s.items)
  const waiting = requests.filter((r) => r.playerId === playerId && r.status === 'OPEN' && !r.received)
  const [written, setWritten] = useState(0)
  useEffect(() => {
    const again = (e: Event) => { if ((e as CustomEvent<number>).detail === playerId) setWritten((n) => n + 1) }
    window.addEventListener('scouthub:observed', again)
    return () => window.removeEventListener('scouthub:observed', again)
  }, [playerId])
  const [items, setItems] = useState<Observation[] | null>(null)
  const [marks, setMarks] = useState<PlayerMarks | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    setItems(null)
    setMarks(null)
    setFailed(false)
    playerMarks(playerId).then((m) => live && setMarks(m)).catch(() => {}) // the observations are worth reading without it
    playerObservations(playerId).then((o) => live && setItems(o.filter(worthReading))).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [playerId, written])

  return (
    <Section id="stade" title="Vu au stade" className="mt-12">
      {waiting.length > 0 && <p className="mb-4"><Link className="sh-link" to="/demandes">{waiting.map((r) => r.scout).join(' et ')}</Link> {waiting.length > 1 ? 'doivent' : 'doit'} encore aller le voir.</p>}
      {marks && (marks.voters > 0 || Object.keys(marks.mine).length > 0) && <Everyone marks={marks} onMark={scout ? () => setMarking(true) : undefined} />}
      {marking && <ObserveDialog player={player} onClose={() => setMarking(false)} onSent={() => setWritten((n) => n + 1)} />}
      {failed ? <p className="text-note text-down">Les observations n’ont pas pu être chargées.</p>
        : !items ? <LoadingRows rows={2} label="Chargement des observations" />
          : items.length === 0 ? marks && marks.voters > 0 ? null : <p className="text-muted">Personne ne l’a encore observé. Une note prise au stade avec l’application mobile arrive ici.</p>
            : <ul className="grid gap-4 lg:grid-cols-2">{items.map((o) => <li key={o.id}><Card item={o} /></li>)}</ul>}
    </Section>
  )
}

/** The average of the others and mine, on the same shape. */
function Everyone({ marks, onMark }: { marks: PlayerMarks; onMark?: () => void }) {
  const voted = Object.keys(marks.mine).length > 0
  const words = apart(marks.mine, marks)
  return (
    <div className="mb-8 grid items-center gap-x-12 gap-y-4 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <MarksShape mine={marks.mine} others={marks.others} />
      <div>
        {words && <p className="mb-5 max-w-[24ch] font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black leading-[1.04] tracking-[-0.035em]">{words}</p>}
        <dl className="grid max-w-md gap-1">
          {MARKS.map((m) => (
            <div key={m.key} className="grid grid-cols-[minmax(0,1fr)_3rem_3.5rem] items-baseline">
              <dt>{m.label}</dt>
              <dd className="text-right font-display text-xl font-black text-accent">{marks.mine[m.key] == null ? '' : num(marks.mine[m.key]!, 0)}</dd>
              <dd className="text-right font-display text-xl font-black text-blue">{marks.others[m.key] == null ? '–' : num(marks.others[m.key]!, 1)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-note text-muted">
          {marks.voters > 0 ? `En bleu, la moyenne de ${marks.voters} avis, un par personne.` : 'Personne d’autre ne l’a encore noté.'} {voted ? 'En vert, votre dernière note.' : 'Notez-le pour comparer.'}
        </p>
        {onMark && <Button className="mt-4" variant={voted ? 'secondary' : 'primary'} onClick={onMark}>{voted ? 'Changer ma note' : 'Le noter'}</Button>}
      </div>
    </div>
  )
}

function Card({ item: o }: { item: Observation }) {
  const [photo, setPhoto] = useState<string | null>(null)
  useEffect(() => {
    if (!o.hasPhoto) return
    let address: string | null = null
    let live = true
    photoAddress(o.id).then((a) => { address = a; if (live) setPhoto(a); else URL.revokeObjectURL(a) }).catch(() => {}) // the note is worth reading without it
    return () => { live = false; if (address) URL.revokeObjectURL(address) }
  }, [o.id, o.hasPhoto])
  const zones = (o.zones ?? '').split(';').filter(Boolean).map((z) => z.split(',').map(Number))

  return (
    <article className="sh-panel flex h-full flex-col gap-4 p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">{o.matchLabel || o.place || 'Observation'}</h3>
          <p className="text-note text-muted">{o.author}, le {day(o.seenAt)}{o.place && o.matchLabel ? `, ${o.place}` : ''}</p>
        </div>
        <Tag tone={o.verdict === 'SIGN' ? 'up' : o.verdict === 'PASS' ? 'down' : undefined}>{VERDICTS[o.verdict]}</Tag>
      </header>
      {o.note && <p className="whitespace-pre-line">{o.note}</p>}
      <div className={cx('grid gap-4', zones.length > 0 && 'sm:grid-cols-2')}>
        <dl className="grid content-start gap-1.5 text-note">
          {MARKS.filter((m) => o[m.key] != null).map((m) => (
            <div key={m.key} className="flex items-center justify-between gap-3">
              <dt className="text-muted">{m.label}</dt>
              <dd className="flex items-center gap-1"><span className="sr-only">{o[m.key]} sur 5</span>
                {[1, 2, 3, 4, 5].map((i) => <span key={i} aria-hidden="true" className={cx('h-2 w-5 rounded-full', i <= o[m.key]! ? 'bg-accent' : 'bg-raised')} />)}
              </dd>
            </div>
          ))}
          {o.average != null && <div className="mt-1 flex justify-between font-bold"><dt>Moyenne</dt><dd>{num(o.average, 1)} / 5</dd></div>}
        </dl>
        {zones.length > 0 && (
          <Pitch className="w-full self-start">
            <span className="sr-only">Zones où il a été vu, attaque vers la droite.</span>
            {zones.map(([x, y], i) => <span key={i} aria-hidden="true" className="absolute h-[26%] w-[17%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(var(--sh-accent)/0.75),transparent_70%)]" style={spot(x, y)} />)}
          </Pitch>
        )}
      </div>
      {photo && <img src={photo} alt={`Photo prise par ${o.author}`} className="mt-auto max-h-80 w-full rounded-xl object-cover" />}
    </article>
  )
}
