import { useEffect, useId, useRef, useState } from 'react'
import { initials } from './Shirt'
import { cx } from './cx'
import { depth, Scene, useCalm } from './motion'

export interface Face {
  id?: number
  name: string
}

/**
 * Player photos are 192 px heads cut out on a transparent background, all framed alike. In colour they
 * stay sharp in a card; `grain` lays a fine print screen over them for larger boxes.
 */
export function Portrait({ id, name, className, alt = '', grain = false }: Face & { className?: string; alt?: string; grain?: boolean }) {
  const [failed, setFailed] = useState<number | null>(null)
  const shown = id != null && failed !== id
  return (
    <span className={cx('absolute inset-0 grid place-items-center overflow-hidden bg-[radial-gradient(90%_70%_at_50%_35%,#34487a,#18233f)]', className)}>
      {!shown && <Initials name={name} />}
      {shown && <img key={id} src={`/api/media/players/${id}?large=true`} alt={alt} draggable={false} decoding="async" referrerPolicy="no-referrer"
        onError={() => setFailed(id)} className={cx('absolute left-1/2 aspect-square max-w-none -translate-x-1/2 select-none', grain ? 'bottom-0 h-[92%]' : 'top-[1%] w-[88%]')} />}
      {shown && grain && <span className="sh-grain absolute inset-0" />}
    </span>
  )
}

function Initials({ name }: { name: string }) {
  return <span aria-hidden="true" className="font-display text-[clamp(5rem,18vw,16rem)] font-black text-line/25 [font-stretch:62%]">{initials(name)}</span>
}

/** The same photo printed in one ink, like a match poster: sharp at any size, whatever the photo. */
export function Poster({ id, name, tone, alt = '', className }: Face & { tone: 'blue' | 'green'; alt?: string; className?: string }) {
  const [failed, setFailed] = useState<number | null>(null)
  if (id == null || failed === id) {
    return <span className={cx('sh-print absolute inset-0 grid place-items-center overflow-hidden', className)} data-tone={tone}><span className="sh-print-paper" /><span className="relative opacity-60 mix-blend-multiply"><Initials name={name} /></span></span>
  }
  return (
    <span className={cx('sh-print absolute inset-0 overflow-hidden', className)} data-tone={tone}>
      <span className="sh-print-ink">
        <img key={id} src={`/api/media/players/${id}?large=true`} alt={alt} draggable={false} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(id)} />
        <span className="sh-print-dots" />
      </span>
      <span className="sh-print-paper" />
      <span className="sh-print-dark" />
    </span>
  )
}

const DROPS = 14
/** Without a pointer (touch, or before the first move) the drop wanders by itself after this delay. */
const IDLE_MS = 1800

/**
 * One player, and his Statistical Twin underneath: the pointer opens a drop that follows it with a tail.
 * The drop is a clip path made of circles, so it works on pictures from another site.
 */
export function FaceReveal({ front, back, className, radius = 0.2, photo = false, children }: {
  front: Face
  /** Nobody to show under the cursor: the first face stays alone. */
  back?: Face
  className?: string
  /** Size of the drop, as a share of the smaller side. */
  radius?: number
  /** The first face in colour instead of a poster. */
  photo?: boolean
  children?: React.ReactNode
}) {
  const id = useId().replace(/:/g, '')
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<SVGClipPathElement>(null)
  const outer = useRef<SVGClipPathElement>(null)
  const calm = useCalm()
  const alone = !back

  useEffect(() => {
    const el = box.current
    if (!el || calm || alone) return
    let frame = 0
    let visible = false
    let last = -Infinity
    let strength = 0
    const pointer = { x: 0, y: 0 }
    const drops = Array.from({ length: DROPS }, () => ({ x: el.clientWidth * 0.62, y: el.clientHeight * 0.4 }))

    const tick = (t: number) => {
      const w = el.clientWidth
      const h = el.clientHeight
      const idle = t - last > IDLE_MS
      const target = idle
        ? { x: w * (0.5 + 0.24 * Math.sin(t / 1500)), y: h * (0.36 + 0.2 * Math.sin(t / 1130 + 1)) }
        : pointer
      strength += (1 - strength) * 0.05
      const r = Math.min(w, h) * radius * strength
      drops.forEach((d, i) => {
        const lead = i === 0 ? target : drops[i - 1]
        const pull = i === 0 ? (idle ? 0.05 : 0.2) : 0.38
        d.x += (lead.x - d.x) * pull
        d.y += (lead.y - d.y) * pull
        const size = r * (0.95 - (i / DROPS) * 0.6)
        for (const [ref, extra] of [[inner, 0], [outer, 5]] as const) {
          const c = ref.current?.children[i]
          // each circle turns around its place: the edge keeps rolling, even when the mouse rests
          c?.setAttribute('cx', (d.x + Math.cos(t / 700 + i * 0.42) * r * 0.34).toFixed(1))
          c?.setAttribute('cy', (d.y + Math.sin(t / 830 + i * 0.36) * r * 0.34).toFixed(1))
          c?.setAttribute('r', (size + extra).toFixed(1))
        }
      })
      frame = visible ? requestAnimationFrame(tick) : 0
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible && !frame) frame = requestAnimationFrame(tick)
    })
    io.observe(el)
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.x = e.clientX - r.left
      pointer.y = e.clientY - r.top
      last = performance.now()
    }
    el.addEventListener('pointermove', move)
    return () => { io.disconnect(); cancelAnimationFrame(frame); el.removeEventListener('pointermove', move) }
  }, [calm, radius, alone])

  // less motion: both faces, side by side, cut on a diagonal
  const still = 'polygon(58% 0, 100% 0, 100% 100%, 40% 100%)'
  const circles = Array.from({ length: DROPS }, (_, i) => <circle key={i} r="0" />)
  return (
    <div ref={box} className={cx('relative isolate overflow-hidden', className)}>
      <Scene className="absolute inset-0">
      <span className="sh-depth absolute -inset-8" style={depth(-26)}>{photo ? <Portrait {...front} alt={`Photo de ${front.name}`} grain /> : <Poster {...front} tone="blue" alt={`Photo de ${front.name}`} />}</span>
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <clipPath id={`${id}i`} ref={inner}>{circles}</clipPath>
        <clipPath id={`${id}o`} ref={outer}>{circles}</clipPath>
      </svg>
      {back && <>
      <span className="absolute inset-0 bg-accent" aria-hidden="true" style={{ clipPath: calm ? 'polygon(57% 0, 100% 0, 100% 100%, 39% 100%)' : `url(#${id}o)` }} />
      <span className="absolute inset-0" style={{ clipPath: calm ? still : `url(#${id}i)` }}>
        <span className="sh-depth absolute -inset-8" style={depth(-26)}><Poster {...back} tone="green" alt={`Photo de ${back.name}`} /></span>
      </span>
      </>}
      </Scene>
      {children}
    </div>
  )
}
