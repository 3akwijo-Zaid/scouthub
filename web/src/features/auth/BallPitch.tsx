import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx, useCalm } from '@/ui'
import { PitchScene, type Mood } from './pitch'

/** A pitch and a ball to play with while signing in. The mouse leads the ball, a click shoots, a finger throws it. */
export function BallPitch({ mood, className, children }: { mood: Mood; className?: string; children?: (goals: number) => ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<PitchScene | null>(null)
  const [goals, setGoals] = useState(0)
  const calm = useCalm()

  useEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!el || !c) return
    const s = scene.current = new PitchScene()
    let frame = 0, last = performance.now(), seen = 0
    const fit = () => {
      const k = Math.min(2, window.devicePixelRatio || 1), { clientWidth: w, clientHeight: h } = el
      el.width = w * k; el.height = h * k; c.setTransform(k, 0, 0, k, 0, 0); s.size(w, h)
    }
    const tick = (t: number) => {
      s.step(Math.min(0.05, (t - last) / 1000)); last = t
      s.draw(c)
      if (s.goals !== seen) setGoals(seen = s.goals)
      frame = requestAnimationFrame(tick)
    }
    const sized = new ResizeObserver(() => { fit(); if (calm) { s.still(); s.draw(c) } })
    sized.observe(el)
    if (!calm) frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); sized.disconnect() }
  }, [calm])
  useEffect(() => { if (!calm) scene.current?.feel(mood) }, [mood, calm])

  const flick = useRef<{ x: number; y: number; t: number } | null>(null)
  const spot = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const }
  return (
    <div className={cx('relative isolate cursor-pointer touch-none overflow-hidden bg-[radial-gradient(120%_90%_at_30%_10%,rgb(20_32_66),rgb(var(--sh-bg))_70%)]', className)}
      onPointerMove={(e) => scene.current?.follow(spot(e))}
      onPointerLeave={() => scene.current?.follow(null)}
      onPointerDown={(e) => { const [x, y] = spot(e); flick.current = { x, y, t: performance.now() }; if (e.pointerType === 'mouse') scene.current?.kick([x, y]) }}
      onPointerUp={(e) => {
        const from = flick.current; flick.current = null
        if (!from || e.pointerType === 'mouse') return
        const [x, y] = spot(e), dx = x - from.x, dy = y - from.y, d = Math.hypot(dx, dy)
        if (d < 12) scene.current?.kick([x, y])
        else scene.current?.kick([x + dx * 20, y + dy * 20], Math.min(1.2, 0.35 + d / (performance.now() - from.t + 1) * 0.5))
      }}>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full" />
      {children?.(goals)}
    </div>
  )
}
