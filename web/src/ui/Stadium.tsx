import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { cx } from './cx'
import { useMedia, PHONE } from './hooks'
import { useCalm } from './motion'
import { photoUrl } from './Picture'
import { Shirt } from './Shirt'

/** Somebody on the pitch, or the empty shirt of a place. x: own goal → far goal, y: left → right, in %. */
export interface Actor {
  key: string
  x: number
  y: number
  id?: number
  name: string
  /** Read by screen readers instead of the name. */
  label: string
  /** 0 to 100: how much of the ring on the grass is lit. */
  rank?: number | null
  tone?: 'up' | 'warn' | 'down'
  /** The ring calls for attention. */
  alarm?: boolean
}

export interface StadiumHandle {
  /** Point of the pitch, in %, under a point of the window; null outside the pitch. */
  locate: (clientX: number, clientY: number) => { x: number; y: number } | null
  /** The next newcomer appears here instead of the tunnel. */
  dropAt: (point: { x: number; y: number }) => void
}

interface View { w: number; h: number; top: number; bottom: number; half: number; k: number }
interface Body { d: number; w: number; o: number; vd: number; vw: number; vo: number; wait: number }

const TONES = { up: 'rgb(var(--sh-up))', warn: 'rgb(var(--sh-warn))', down: 'rgb(var(--sh-down))' }
const TUNNEL = { d: -24, w: 50 }

/** The camera stands behind the goal, high in the stand. `c` is how far it moved sideways, in pixels at the near line. */
function project(v: View, d: number, w: number, c: number) {
  const t = d / 100
  const s = 1 / (1 + v.k * t)
  return {
    x: v.w / 2 + ((w - 50) / 50 * v.half - c) * s + c / (1 + v.k * 0.5),
    y: v.h - v.bottom - (v.h - v.top - v.bottom) * t * (1 + v.k) * s,
    s,
  }
}

function unproject(v: View, px: number, py: number) {
  const q = (v.h - v.bottom - py) / (v.h - v.top - v.bottom)
  const t = q / (1 + v.k - v.k * q)
  const s = 1 / (1 + v.k * t)
  return { x: t * 100, y: 50 + ((px - v.w / 2) / s / v.half) * 50 }
}

const arc = (cx0: number, cy0: number, rx: number, ry: number, from: number, to: number) =>
  Array.from({ length: 41 }, (_, i) => { const a = from + ((to - from) * i) / 40; return [cx0 + Math.cos(a) * rx, cy0 + Math.sin(a) * ry] as const })
const box = (d: number, w: number, near: boolean) => { const a = near ? 0 : 100, b = near ? d : 100 - d; return [[a, 50 - w], [b, 50 - w], [b, 50 + w], [a, 50 + w]] as const }
const LINES: (readonly (readonly [number, number])[])[] = [
  [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]], [[50, 0], [50, 100]], arc(50, 50, 8.7, 13.4, 0, Math.PI * 2),
  box(15.7, 29.6, true), box(15.7, 29.6, false), box(5.2, 13.5, true), box(5.2, 13.5, false),
  arc(10.5, 50, 8.7, 13.4, -0.92, 0.92), arc(89.5, 50, 8.7, 13.4, Math.PI - 0.92, Math.PI + 0.92),
]
const STRIPES = 12

const lastName = (name: string) => name.slice(name.indexOf(' ') + 1)

/**
 * The pitch at night, seen from the stand. Players come out of the tunnel, run to their place when the formation
 * changes, and the camera follows the pointer. Everything is drawn from the same projection on each frame, so the
 * lines, the light and the players always agree.
 */
export function Stadium({ actors, label, selected, onSelect, onSwipe, handle, children, className }: {
  actors: Actor[]
  label: string
  selected?: string | null
  onSelect: (key: string) => void
  /** A finger pushed the pitch aside: -1 to the left, 1 to the right. */
  onSwipe?: (direction: 1 | -1) => void
  handle?: React.MutableRefObject<StadiumHandle | null>
  children?: ReactNode
  className?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const lines = useRef<SVGPathElement>(null)
  const grass = useRef<SVGPathElement>(null)
  const stripes = useRef<SVGPathElement>(null)
  const goal = useRef<SVGPathElement>(null)
  const beam = useRef<SVGPathElement>(null)
  const pool = useRef<SVGEllipseElement>(null)
  const stand = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const bodies = useRef(new Map<string, Body>())
  const phone = useMedia(PHONE)
  const calm = useCalm()
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [ghosts, setGhosts] = useState<Actor[]>([])
  const camera = useRef({ at: 0, v: 0, to: 0 })
  const drop = useRef<{ x: number; y: number } | null>(null)
  const frame = useRef(0)
  const before = useRef<Actor[]>([])

  const view = useMemo<View>(() => ({ w: size.w, h: size.h, k: phone ? 0.62 : 0.95, top: phone ? 104 : 128, bottom: phone ? 46 : 54, half: size.w * (phone ? 0.5 : 0.53) }), [size, phone])

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // who left walks off by the nearest touchline
  useLayoutEffect(() => {
    const gone = before.current.filter((a) => a.id != null && !actors.some((b) => b.key === a.key))
    before.current = actors
    if (gone.length === 0 || calm) return
    setGhosts(gone)
    const timer = setTimeout(() => setGhosts([]), 700)
    return () => clearTimeout(timer)
  }, [actors, calm])

  const cast = useMemo(() => [
    ...actors.map((a) => ({ ...a, gone: false })),
    ...ghosts.filter((g) => !actors.some((a) => a.key === g.key)).map((g) => ({ ...g, y: g.y < 50 ? -18 : 118, gone: true })),
  ], [actors, ghosts])

  useLayoutEffect(() => {
    if (!view.w) return
    const first = bodies.current.size === 0
    cast.forEach((a, i) => {
      if (bodies.current.has(a.key)) return
      const from = drop.current ?? null
      bodies.current.set(a.key, calm || a.id == null
        ? { d: a.x, w: a.y, o: calm ? 1 : 0, vd: 0, vw: 0, vo: 0, wait: 0 }
        : { d: from?.x ?? TUNNEL.d, w: from?.y ?? TUNNEL.w, o: from ? 1 : 0, vd: 0, vw: 0, vo: 0, wait: first ? i * 0.055 : 0 })
    })
    drop.current = null
    for (const key of [...bodies.current.keys()]) if (!cast.some((a) => a.key === key)) bodies.current.delete(key)

    const draw = () => {
      const c = camera.current.at
      const at = ([d, w]: readonly [number, number]) => { const p = project(view, d, w, c); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}` }
      const path = (pts: readonly (readonly [number, number])[]) => `M${pts.map(at).join('L')}`
      lines.current?.setAttribute('d', LINES.map(path).join(''))
      grass.current?.setAttribute('d', `${path([[-9, -9], [108, -9], [108, 109], [-9, 109]])}Z`)
      stripes.current?.setAttribute('d', Array.from({ length: STRIPES / 2 }, (_, i) => { const a = (i * 2 * 100) / STRIPES, b = a + 100 / STRIPES; return `${path([[a, 0], [b, 0], [b, 100], [a, 100]])}Z` }).join(''))
      const l = project(view, 100, 44.6, c), r = project(view, 100, 55.4, c), up = 74 * l.s * (phone ? 0.55 : 1)
      goal.current?.setAttribute('d', `M${l.x} ${l.y}V${l.y - up}H${r.x}V${r.y}`)
      let lit = false
      cast.forEach((a) => {
        const b = bodies.current.get(a.key), el = nodes.current.get(a.key)
        if (!b || !el) return
        const p = project(view, b.d, b.w, c)
        const run = Math.min(1, Math.hypot(b.vd, b.vw) / 90)
        el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) scale(${(p.s * (phone ? 0.86 : 1.08)).toFixed(3)}) rotate(${(run * Math.sign(b.vw) * 5).toFixed(2)}deg)`
        el.style.opacity = String(Math.max(0, Math.min(1, b.o)))
        el.style.setProperty('--ns', Math.max(1, 12.5 / (16 * p.s * (phone ? 0.86 : 1.08))).toFixed(2)) // names stay readable at the far end
        el.style.zIndex = String(200 - Math.round(b.d))
        if (a.key === selected) {
          lit = true
          const rx = 58 * p.s, ry = 17 * p.s, sx = p.x < view.w / 2 ? view.w * 0.12 : view.w * 0.88
          beam.current?.setAttribute('d', `M${sx - 5} -30L${p.x - rx} ${p.y}A${rx} ${ry} 0 0 0 ${p.x + rx} ${p.y}L${sx + 5} -30Z`)
          pool.current?.setAttribute('cx', String(p.x)); pool.current?.setAttribute('cy', String(p.y))
          pool.current?.setAttribute('rx', String(rx * 1.05)); pool.current?.setAttribute('ry', String(ry * 1.05))
        }
      })
      if (stand.current) stand.current.style.transform = `translateX(${(-c * 0.2).toFixed(1)}px)`
      beam.current?.setAttribute('opacity', lit ? '1' : '0'); pool.current?.setAttribute('opacity', lit ? '1' : '0')
    }

    if (calm) {
      cast.forEach((a) => { const b = bodies.current.get(a.key); if (b) { b.d = a.x; b.w = a.y; b.o = 1 } })
      camera.current.at = 0
      draw()
      return
    }
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      let moving = false
      const pull = (x: number, v: number, to: number, k: number, c: number) => { const nv = v + ((to - x) * k - v * c) * dt; return [x + nv * dt, nv] as const }
      cast.forEach((a) => {
        const b = bodies.current.get(a.key)
        if (!b) return
        if (b.wait > 0) { b.wait -= dt; moving = true; return }
        ;[b.d, b.vd] = pull(b.d, b.vd, a.x, 46, 11)
        ;[b.w, b.vw] = pull(b.w, b.vw, a.y, 46, 11)
        ;[b.o, b.vo] = pull(b.o, b.vo, a.gone ? 0 : 1, 70, 16)
        if (Math.abs(a.x - b.d) + Math.abs(a.y - b.w) + Math.abs(b.vd) + Math.abs(b.vw) > 0.12 || Math.abs(b.vo) > 0.01) moving = true
      })
      const cam = camera.current
      ;[cam.at, cam.v] = pull(cam.at, cam.v, cam.to, 40, 12)
      if (Math.abs(cam.to - cam.at) + Math.abs(cam.v) > 0.3) moving = true
      draw()
      frame.current = moving ? requestAnimationFrame(tick) : 0
    }
    wake.current = () => { if (!frame.current) { last = performance.now(); frame.current = requestAnimationFrame(tick) } }
    wake.current()
    return () => { cancelAnimationFrame(frame.current); frame.current = 0 }
  }, [cast, view, selected, calm, phone])

  const wake = useRef<() => void>(() => {})

  useEffect(() => {
    if (!handle) return
    handle.current = {
      locate: (x, y) => {
        const r = root.current?.getBoundingClientRect()
        if (!r) return null
        const p = unproject(view, x - r.left, y - r.top)
        return p.x < -8 || p.x > 106 || p.y < -8 || p.y > 108 ? null : p
      },
      dropAt: (p) => { drop.current = p },
    }
    return () => { handle.current = null }
  }, [handle, view])

  // mouse: the camera leans; finger: the pitch is pushed aside to change formation
  const touch = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const move = (e: PointerEvent) => {
    if (calm) return
    const r = root.current!.getBoundingClientRect()
    if (e.pointerType === 'mouse') camera.current.to = ((e.clientX - r.left) / r.width - 0.5) * view.w * 0.3
    else if (touch.current) camera.current.to = -(e.clientX - touch.current.x) * 0.9
    wake.current()
  }
  const release = (e: PointerEvent) => {
    const t = touch.current
    touch.current = null
    if (e.pointerType !== 'mouse') {
      const dx = t ? e.clientX - t.x : 0
      if (t && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(e.clientY - t.y)) onSwipe?.(dx < 0 ? 1 : -1)
    }
    camera.current.to = 0
    wake.current()
  }

  return (
    <div ref={root} role="group" aria-label={label} className={cx('sh-stadium relative select-none overflow-hidden', className)}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') touch.current = { x: e.clientX, y: e.clientY, on: true } }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release} onPointerLeave={release}>
      <div ref={stand} aria-hidden="true" className="absolute inset-0"><Crowd width={size.w} height={view.top + 30} /></div>
      <svg width={size.w} height={size.h} className="absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id="sh-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a2a20" /><stop offset="0.35" stopColor="#11513a" /><stop offset="1" stopColor="#0c3727" /></linearGradient>
          <linearGradient id="sh-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eafff2" stopOpacity="0.02" /><stop offset="1" stopColor="#eafff2" stopOpacity="0.26" /></linearGradient>
          <radialGradient id="sh-pool"><stop offset="0" stopColor="#eafff2" stopOpacity="0.5" /><stop offset="1" stopColor="#eafff2" stopOpacity="0" /></radialGradient>
        </defs>
        <path ref={grass} fill="url(#sh-grass)" />
        <path ref={stripes} fill="rgb(255 255 255 / 0.045)" />
        <path ref={lines} fill="none" stroke="rgb(255 255 255 / 0.5)" strokeWidth="1.6" strokeLinejoin="round" />
        <path ref={goal} fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
        <ellipse ref={pool} fill="url(#sh-pool)" opacity="0" />
        <path ref={beam} fill="url(#sh-beam)" opacity="0" />
      </svg>
      {size.w > 0 && cast.map((a) => (
        <button key={a.key} type="button" ref={(el) => { if (el) nodes.current.set(a.key, el); else nodes.current.delete(a.key) }}
          onClick={() => onSelect(a.key)} aria-label={a.label} aria-pressed={selected === a.key} disabled={a.gone} aria-hidden={a.gone || undefined}
          className="sh-actor group" style={{ opacity: 0, '--tone': a.tone ? TONES[a.tone] : 'rgb(255 255 255 / .55)' } as CSSProperties}>
          <Ring rank={a.rank} alarm={a.alarm} />
          {a.id != null ? <CutOut id={a.id} name={a.name} /> : <Shirt kit="empty" className="sh-actor-shirt" />}
          <span className="sh-actor-name">{a.id != null ? lastName(a.name) : a.name}</span>
        </button>
      ))}
      {children}
    </div>
  )
}

/** A repeatable random number, so that the same people sit in the stand at each drawing. */
const chance = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

/** The stand behind the far goal: thousands of points drawn once, and the flashes of a few phones. */
function Crowd({ width, height }: { width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current, pen = el?.getContext('2d')
    if (!el || !pen || !width) return
    const ratio = Math.min(2, window.devicePixelRatio || 1), wide = width * 1.3
    el.width = wide * ratio; el.height = height * ratio
    pen.scale(ratio, ratio)
    const rows = 13, colours = ['238 242 248', '34 197 94', '156 172 208', '85 131 230', '24 120 70']
    for (let r = 0; r < rows; r++) {
      const step = 5.5 + r * 0.32
      for (let x = 0; x < wide; x += step) {
        const n = r * 1000 + x
        if (chance(n) < 0.14) continue
        const bend = ((x / wide - 0.5) * 2) ** 2 * 26 // the stand closes around the corners
        const y = height - 26 - r * 7.4 - bend + chance(n + 3) * 2.4
        pen.fillStyle = `rgb(${colours[Math.floor(chance(n + 7) ** 1.7 * colours.length)]} / ${(0.5 - r * 0.032) * (0.45 + chance(n + 11) * 0.55)})`
        pen.beginPath(); pen.arc(x, y, 1.5 + chance(n + 5) * 0.8, 0, 7); pen.fill()
      }
    }
  }, [width, height])
  return (
    <>
      <canvas ref={ref} className="absolute left-[-15%] top-0 w-[130%]" style={{ height }} />
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} className="sh-flash" style={{ left: `${4 + chance(i + 40) * 92}%`, top: height - 34 - chance(i + 60) * 78, animationDuration: `${3.4 + chance(i + 80) * 6}s`, animationDelay: `${-chance(i + 90) * 9}s` }} />
      ))}
    </>
  )
}

/** A light on the grass around his feet. */
function Ring({ rank, alarm }: { rank?: number | null; alarm?: boolean }) {
  return (
    <svg viewBox="0 0 120 40" className="sh-actor-ring" aria-hidden="true">
      {alarm && <ellipse cx="60" cy="20" rx="50" ry="14" className="sh-actor-alarm" />}
      <ellipse cx="60" cy="20" rx="50" ry="14" fill="rgb(5 14 12 / .45)" stroke="rgb(255 255 255 / .25)" strokeWidth="4" />
      {rank != null && <ellipse cx="60" cy="20" rx="50" ry="14" fill="none" stroke="var(--tone)" strokeWidth="5.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${rank} 100`} className="transition-[stroke-dasharray] duration-700" />}
    </svg>
  )
}

/** Head and shoulders, no frame: the bottom of the photo fades into the light of the ring. */
export function CutOut({ id, name, className }: { id: number; name: string; className?: string }) {
  const [failed, setFailed] = useState<number | null>(null)
  return failed === id
    ? <span aria-hidden="true" className={cx('sh-cutout grid place-items-center', className)}><span className="font-display text-5xl font-black text-fg [font-stretch:70%]">{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span></span>
    : <img key={id} src={photoUrl(id, true)} alt="" draggable={false} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(id)} className={cx('sh-cutout', className)} />
}
