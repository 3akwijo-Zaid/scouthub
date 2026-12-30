import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { cx } from './cx'
import { useMedia } from './hooks'

/** Motion toolkit. Everything stands still, already finished, when the system asks for less motion. */
export const REDUCED = '(prefers-reduced-motion: reduce)'
export const useCalm = () => useMedia(REDUCED)

/** True once the element has been on screen. */
export function useSeen<T extends Element>(ref: RefObject<T>, margin = '0px 0px -12% 0px'): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, seen, margin])
  return seen
}

/** Turns on the `is-in` class (see "Motion" in index.css) when it scrolls into view. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  return <div ref={ref} className={cx(className, useSeen(ref) && 'is-in')}>{children}</div>
}

/** Headline whose lines are uncovered one after the other. Read as one sentence by screen readers. */
export function WipeLines({ lines, delay = 0 }: { lines: string[]; delay?: number }) {
  return (
    <>
      {lines.map((line, i) => (
        <span key={line} className="block"><span className="sh-wipe" style={{ '--d': `${delay + i * 120}ms` } as CSSProperties}>{line}</span>{' '}</span>
      ))}
    </>
  )
}

/** A number that counts up the first time it is seen, then follows its value. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('fr-FR'), duration = 1100, className }: {
  value: number
  format?: (n: number) => string
  duration?: number
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useSeen(ref, '0px')
  const calm = useCalm()
  const from = useRef(0)
  useEffect(() => {
    const el = ref.current
    if (!el || (!seen && !calm)) return
    const start = from.current
    from.current = value
    if (calm || start === value) { el.textContent = format(value); return }
    let frame = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration)
      el.textContent = format(start + (value - start) * (1 - (1 - k) ** 4))
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); el.textContent = format(value) }
    // `format` is usually written inline: only the value restarts the count
  }, [value, seen, calm, duration])
  return (
    <span className={className}>
      <span ref={ref} aria-hidden="true">{format(seen ? value : 0)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}

/** Endless strip. The copy that closes the loop is hidden from assistive technology and from the Tab key,
 *  but it must still answer the pointer: inert would swallow hover and clicks on half the strip. */
export function Marquee({ children, seconds = 40, reverse = false, className }: { children: ReactNode; seconds?: number; reverse?: boolean; className?: string }) {
  const copy = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = copy.current
    if (!el) return
    const focusables = [...el.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]')]
    const had = focusables.map((n) => n.getAttribute('tabindex'))
    focusables.forEach((n) => n.setAttribute('tabindex', '-1'))
    return () => focusables.forEach((n, i) => { if (had[i] == null) n.removeAttribute('tabindex'); else n.setAttribute('tabindex', had[i]!) })
  })
  return (
    <div className={cx('sh-pausable overflow-hidden', className)}>
      <div className="sh-marquee" data-reverse={reverse || undefined} style={{ '--t': `${seconds}s` } as CSSProperties}>
        <div className="flex shrink-0">{children}</div>
        <div ref={copy} className="flex shrink-0" aria-hidden="true">{children}</div>
      </div>
    </div>
  )
}

/** Leans towards the pointer. */
export function Tilt({ children, className, max = 7 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const calm = useCalm()
  return (
    <div ref={ref} className={cx('transition-transform duration-200 ease-out [transform-style:preserve-3d]', className)}
      onPointerMove={(e) => {
        if (calm || e.pointerType !== 'mouse' || !ref.current) return
        const r = ref.current.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width - 0.5
        const y = (e.clientY - r.top) / r.height - 0.5
        ref.current.style.transform = `perspective(900px) rotateX(${-y * max}deg) rotateY(${x * max}deg)`
      }}
      onPointerLeave={() => { if (ref.current) ref.current.style.transform = '' }}>
      {children}
    </div>
  )
}

/** 0 → 1 while a tall section scrolls past the window. Calls back on each frame that changes, without re-rendering. */
export function useScrollProgress(ref: RefObject<HTMLElement>, onChange: (p: number) => void) {
  const latest = useRef(onChange)
  latest.current = onChange
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      latest.current(Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight))))
    }
    const ask = () => { if (!frame) frame = requestAnimationFrame(read) }
    read()
    window.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('resize', ask)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask) }
  }, [ref])
}

/** Rows glide to their new place when the order changes. Give each child a `data-flip` key. */
export function useFlip<T extends HTMLElement>(order: string) {
  const ref = useRef<T>(null)
  const tops = useRef(new Map<string, number>())
  const calm = useCalm()
  useLayoutEffect(() => {
    const next = new Map<string, number>()
    ref.current?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      const key = el.dataset.flip!
      const top = el.offsetTop
      const before = tops.current.get(key)
      next.set(key, top)
      if (calm) return
      if (before === undefined) el.animate([{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' })
      else if (before !== top) el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' })
    })
    tops.current = next
  }, [order, calm])
  return ref
}

/** Pitch stripes that open on the page just loaded. Change `trigger` to play it again. */
export function Curtain({ trigger }: { trigger: string }) {
  const calm = useCalm()
  const [done, setDone] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setDone(trigger), 850)
    return () => clearTimeout(timer)
  }, [trigger])
  if (calm || done === trigger) return null
  return <div key={trigger} className="sh-curtain" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
}

/** Runs and passes from a coach's board, drawn behind the public pages. */
export function TacticalLines({ className }: { className?: string }) {
  const paths = [
    'M-40 620C180 560 260 380 470 420S760 640 980 520 1240 200 1500 260',
    'M-40 210C140 260 300 120 480 190S700 420 900 330 1180 40 1500 90',
    'M120 860C260 700 420 780 560 640S820 300 1040 380 1300 640 1500 560',
    'M700 -40C640 120 760 240 880 260S1160 160 1240 320 1180 640 1320 860',
  ]
  return (
    <svg viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" strokeWidth="1.5"
      className={cx('sh-lines pointer-events-none absolute inset-0 h-full w-full', className)}>
      {paths.map((d, i) => <path key={d} d={d} pathLength={1} stroke="currentColor" style={{ '--d': `${i * 260}ms` } as CSSProperties} />)}
    </svg>
  )
}

/**
 * A scene that answers the mouse. Children with the `sh-depth` class slide by `--depth` pixels
 * (negative: against the mouse), so near and far things separate. Smoothed, and still on touch screens.
 */
export function Scene({ children, className, as: Tag = 'div', ...rest }: { children?: ReactNode; className?: string; as?: 'div' | 'section' | 'header' } & { 'aria-label'?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const calm = useCalm()
  useEffect(() => {
    const el = ref.current
    if (!el || calm || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0
    const now = { x: 0, y: 0 }
    const goal = { x: 0, y: 0 }
    const tick = () => {
      now.x += (goal.x - now.x) * 0.075
      now.y += (goal.y - now.y) * 0.075
      el.style.setProperty('--mx', now.x.toFixed(4))
      el.style.setProperty('--my', now.y.toFixed(4))
      // rests as soon as the scene has caught up with the mouse
      frame = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > 0.002 ? requestAnimationFrame(tick) : 0
    }
    const move = (e: PointerEvent) => {
      goal.x = (e.clientX / window.innerWidth) * 2 - 1
      goal.y = (e.clientY / window.innerHeight) * 2 - 1
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', move) }
  }, [calm])
  return <Tag ref={ref} className={cx('sh-scene', className)} {...rest}>{children}</Tag>
}

/** Markings of a pitch larger than the screen, seen at an angle. */
function Markings({ className }: { className: string }) {
  const area = 'M0 240h165v400H0M0 335h55v210H0M165 370a92 92 0 0 1 0 140M1700 240h-165v400h165M1700 335h-55v210h55M1535 370a92 92 0 0 0 0 140'
  const corners = 'M0 22a22 22 0 0 0 22-22M1678 0a22 22 0 0 0 22 22M22 880a22 22 0 0 0-22-22M1700 858a22 22 0 0 0-22 22'
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" strokeWidth="2" className={cx('absolute -inset-16 h-[calc(100%+8rem)] w-[calc(100%+8rem)]', className)}>
      <g transform="rotate(-13 720 450) translate(240 -150)">
        <path d={`M0 0h1700v880H0zM850 0v880${area}${corners}`} />
        <circle cx="850" cy="440" r="190" />
      </g>
    </svg>
  )
}

/**
 * The ground of the app: a pitch at night. Its mown stripes and lines are barely there, and light up in green
 * around the mouse. Goes first in a `relative isolate` parent.
 */
export function Ground({ className = 'fixed' }: { className?: string }) {
  return (
    <Scene className={cx('pointer-events-none inset-0 -z-10 overflow-hidden', className)}>
      <span aria-hidden="true">
        <span className="sh-depth absolute inset-0" style={depth(-26)}>
          <span className="sh-mown absolute -inset-[30%]" />
          <Markings className="text-line/[0.2]" />
        </span>
        <span className="sh-floodlight absolute inset-0" />
        <span className="sh-lit absolute inset-0"><span className="sh-depth absolute inset-0" style={depth(-26)}><Markings className="text-accent/[0.38]" /></span></span>
      </span>
    </Scene>
  )
}

/** How far a layer moves with the mouse, in pixels. */
export const depth = (px: number) => ({ '--depth': `${px}px` }) as CSSProperties

const POINTABLE = 'a, button, [role="button"], input[type="range"], label, select, summary'

/** A halo that trails the mouse and opens over whatever can be clicked. The real cursor stays visible. */
export function CursorHalo() {
  const ref = useRef<HTMLDivElement>(null)
  const calm = useCalm()
  const fine = useMedia('(hover: hover) and (pointer: fine)')
  const on = fine && !calm
  useEffect(() => {
    const el = ref.current
    if (!el || !on) return
    let frame = 0
    const now = { x: -100, y: -100, s: 1 }
    const goal = { x: -100, y: -100, s: 1 }
    const tick = () => {
      const dx = goal.x - now.x
      const dy = goal.y - now.y
      now.x += dx * 0.16
      now.y += dy * 0.16
      now.s += (goal.s - now.s) * 0.16
      // stretched along its path, like a ball struck hard
      const speed = Math.min(0.55, Math.hypot(dx, dy) / 260)
      el.style.transform = `translate3d(${now.x}px, ${now.y}px, 0) translate(-50%, -50%) rotate(${Math.atan2(dy, dx)}rad) scale(${now.s * (1 + speed)}, ${now.s * (1 - speed * 0.6)})`
      frame = Math.abs(dx) + Math.abs(dy) + Math.abs(goal.s - now.s) > 0.05 ? requestAnimationFrame(tick) : 0
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(tick) }
    const move = (e: PointerEvent) => {
      if (goal.x === -100) { now.x = e.clientX; now.y = e.clientY }
      goal.x = e.clientX
      goal.y = e.clientY
      goal.s = (e.target as Element | null)?.closest?.(POINTABLE) ? 1.9 : 1
      el.style.opacity = '1'
      wake()
    }
    const down = () => { goal.s *= 0.6; wake() }
    const leave = () => { el.style.opacity = '0' }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [on])
  if (!on) return null
  return <div ref={ref} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[70] h-9 w-9 rounded-full border-2 border-white opacity-0 mix-blend-difference" />
}
