import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { clubLabel, num } from '@/lib/format'
import type { AlertItem, MatchInfo } from '@/features/shortlist/api'
import { useShortlist } from '@/features/shortlist/store'
import { Button, Crest, cx, Icon, photoUrl, useCalm } from '@/ui'
import { IMPACT, NetScene } from './net'
import { dayName, sentence } from './words'
import './moments.css'

const TONE = { GOAL: 'var(--sh-accent)', YELLOW: '250 204 21', RED: '239 50 60' } as const
const WORD = { GOAL: 'BUT', YELLOW: 'AVERTI', RED: 'EXPULSÉ' } as const
type Kind = keyof typeof TONE
const LASTS = 6500

/** The goals and cards of the followed players, one after the other, like stories. Mounted once, in the app's frame. */
export function Moments() {
  const moments = useShortlist((s) => s.moments)
  if (moments.length === 0) return null
  return <Stories key={moments.map((m) => m.id).join()} moments={moments} />
}

function Stories({ moments }: { moments: AlertItem[] }) {
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const box = useRef<HTMLDialogElement>(null)
  const calm = useCalm()
  const navigate = useNavigate()
  const now = moments[at]

  const close = useCallback(() => useShortlist.setState({ moments: [] }), [])
  const move = useCallback((by: number) => {
    if (at + by >= moments.length) close()
    else setAt(Math.max(0, at + by))
  }, [at, moments.length, close])

  useEffect(() => {
    const el = box.current, before = document.activeElement as HTMLElement | null
    if (el && !el.open) { el.showModal(); el.focus() } // not on its first button
    return () => { el?.close(); before?.focus?.() }
  }, [])
  useEffect(() => { void useShortlist.getState().markRead(now.id) }, [now.id])

  return (
    <dialog ref={box} tabIndex={-1} className="sh-moments" aria-label="Vos joueurs en match"
      onCancel={(e) => { e.preventDefault(); close() }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1) }}>
      <Moment key={now.id} item={now} />

      {/* tap right or left to move, hold to stop */}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3" onClick={() => move(-1)} />
      <div aria-hidden="true" className="absolute inset-y-0 right-0 w-2/3"
        onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)} onClick={() => move(1)} />

      <div className="pointer-events-none absolute inset-x-4 top-4 flex gap-1.5 sm:inset-x-8" aria-hidden="true">
        {moments.map((m, i) => (
          <span key={m.id} className="sh-moment-bar h-1 flex-1 overflow-hidden rounded-full bg-fg/25">
            <i key={`${i}-${at}`} className={cx(i === at && 'is-now', i > at && 'invisible')}
              style={i === at ? { animationDuration: `${LASTS}ms`, animationPlayState: held || calm ? 'paused' : 'running' } : undefined}
              onAnimationEnd={() => { if (i === at && !calm) move(1) }} />
          </span>
        ))}
      </div>
      {moments.length > 1 ? (
        <button type="button" onClick={close} className="absolute right-3 top-8 inline-flex h-12 items-center gap-2 rounded-full bg-bg/80 pl-5 pr-4 font-bold hover:bg-raised sm:right-7">Tout passer<Icon name="close" /></button>
      ) : (
        <button type="button" onClick={close} aria-label="Fermer" className="absolute right-3 top-8 grid h-12 w-12 place-items-center rounded-full bg-bg/60 hover:bg-raised sm:right-7"><Icon name="close" /></button>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/85 to-transparent px-5 pb-8 pt-28 text-center sm:pb-12">
        <div key={now.id} className="sh-moment-text pointer-events-auto mx-auto max-w-2xl" style={{ '--text': now.kind === 'GOAL' ? '1750ms' : '900ms' } as CSSProperties} aria-live="polite">
          <h2 className="font-display text-[clamp(2.25rem,7vw,4.5rem)] font-black leading-[0.9] tracking-[-0.04em]">{now.playerName}</h2>
          <p className="mt-3 text-lg">{sentence(now)}</p>
          {now.match && <Score match={now.match} />}
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={() => { close(); navigate(`/players/${now.playerId}`) }}>Voir sa fiche</Button>
            <Button variant="secondary" onClick={() => move(1)}>{at + 1 < moments.length ? 'Suivant' : 'Fermer'}</Button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

/** The final score between the two crests. */
function Score({ match: m }: { match: MatchInfo }) {
  if (m.homeGoals == null) return null
  return (
    <p className="mt-4 inline-flex max-w-full items-center gap-2.5 rounded-full bg-raised/80 px-4 py-2 text-left font-semibold leading-tight">
      <Crest clubId={m.homeClubId} className="h-7 w-7" />{clubLabel(m.home)}
      <strong className="whitespace-nowrap font-display text-2xl font-black tracking-tight">{num(m.homeGoals)}–{num(m.awayGoals)}</strong>
      {clubLabel(m.away)}<Crest clubId={m.awayClubId} className="h-7 w-7" />
      <span className="hidden font-normal text-muted sm:inline">{dayName(new Date(`${m.day}T12:00`))}</span>
    </p>
  )
}

function Moment({ item }: { item: AlertItem }) {
  const kind = item.kind as Kind
  const goal = kind === 'GOAL'
  // on a slow computer the ball takes longer: the scorer waits for it, not for a clock
  const [clear, setClear] = useState(!goal)
  const hit = goal ? `${IMPACT * 1000}ms` : '520ms'
  return (
    <div className="absolute inset-0" style={{ '--tone': TONE[kind], '--hit': hit, '--face': '0ms' } as CSSProperties} aria-hidden="true">
      <div className="sh-moment-light" />
      {!goal && [0, 160, 320].map((d) => <span key={d} className="sh-moment-ring" style={{ '--d': `${200 + d}ms` } as CSSProperties} />)}
      <p className="sh-moment-word font-display" style={{ fontSize: goal ? 'min(35vw, 56dvh)' : `min(${kind === 'RED' ? 16.5 : 20}vw, 36dvh)` }}>{WORD[kind]}</p>
      {clear && <div className={cx('sh-moment-face', kind === 'RED' && 'is-off')} style={{ backgroundImage: `url("${photoUrl(item.playerId ?? 0)}")` }} />}
      {goal ? <Net onClear={() => setClear(true)} /> : (
        <div className="sh-moment-arm">
          <div className="sh-moment-card grid content-between p-[9%] font-display font-black">
            <span className="text-[clamp(2.2rem,6.5vw,4rem)] leading-[0.8] tracking-[-0.06em]">{item.match?.minute}’</span>
            <span className="truncate text-[clamp(0.9rem,2.4vw,1.35rem)] tracking-tight">{(item.playerName ?? '').split(' ').slice(-1)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function Net({ onClear }: { onClear: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const calm = useCalm()
  const clear = useRef(onClear)
  clear.current = onClear
  useEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!el || !c) return
    const scene = new NetScene()
    let frame = 0, last = performance.now(), told = false
    const fit = () => {
      const k = Math.min(2, window.devicePixelRatio || 1)
      el.width = el.clientWidth * k; el.height = el.clientHeight * k; c.setTransform(k, 0, 0, k, 0, 0)
    }
    const paint = () => scene.draw(c, el.clientWidth, el.clientHeight)
    const tick = (t: number) => {
      scene.step(Math.min(0.2, (t - last) / 1000)); last = t
      paint()
      if (scene.clear && !told) { told = true; clear.current() }
      if (scene.time < 6) frame = requestAnimationFrame(tick)
    }
    if (calm) { scene.still(); clear.current() }
    else frame = requestAnimationFrame(tick)
    const sized = new ResizeObserver(() => { fit(); paint() }) // also once the dialog is open
    sized.observe(el)
    return () => { cancelAnimationFrame(frame); sized.disconnect() }
  }, [calm])
  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
}
