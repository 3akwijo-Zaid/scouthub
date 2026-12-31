import { useEffect, useRef, useState } from 'react'
import { num } from '@/lib/format'
import { cx, useCalm } from '@/ui'
import { MARKS, type MarkSet, type PlayerMarks } from './api'

const MINE = 'rgb(var(--sh-accent))'
const OTHERS = 'rgb(var(--sh-blue))'
const R = 100

const at = (i: number, v: number) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / MARKS.length
  return [Math.cos(a) * R * v / 5, Math.sin(a) * R * v / 5] as const
}
const outline = (values: number[]) => values.map((v, i) => at(i, v).map((n) => n.toFixed(1)).join(',')).join(' ')

/** Follows its target like a rubber band, so that a corner that is pulled drags the shape along. */
function useSpring(target: number[]): number[] {
  const calm = useCalm()
  const [shown, setShown] = useState(target)
  const now = useRef(target)
  const key = target.join()
  useEffect(() => {
    const goal = key.split(',').map(Number)
    if (calm) { now.current = goal; setShown(goal); return }
    const from = now.current
    let frame = 0
    const start = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 420)
      const e = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
      now.current = goal.map((g, i) => from[i] + (g - from[i]) * e)
      setShown(now.current)
      if (p < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [key, calm])
  return shown
}

/** The five marks as one shape: mine in green on the average of the others in blue. */
export function MarksShape({ mine, others, onMark, className }: { mine: MarkSet; others: MarkSet; onMark?: (key: (typeof MARKS)[number]['key'], value: number) => void; className?: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<number | null>(null)
  const green = useSpring(MARKS.map((m) => mine[m.key] ?? 0.3))
  const blue = useSpring(MARKS.map((m) => others[m.key] ?? 0))
  const voted = MARKS.some((m) => mine[m.key] != null)
  const whole = MARKS.every((m) => others[m.key] != null)

  const pull = (e: React.PointerEvent, first: boolean) => {
    if (!onMark || !svg.current) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM()!.inverse())
    if (first) held.current = ((Math.round((Math.atan2(p.y, p.x) + Math.PI / 2) / (2 * Math.PI / MARKS.length)) % MARKS.length) + MARKS.length) % MARKS.length
    if (held.current == null) return
    const key = MARKS[held.current].key
    const value = Math.min(5, Math.max(1, Math.round(Math.hypot(p.x, p.y) / R * 5)))
    if (mine[key] !== value) onMark(key, value)
  }

  return (
    <svg ref={svg} viewBox="-158 -132 316 256" role="img" aria-label={MARKS.map((m) => `${m.label} : ${mine[m.key] == null ? 'pas de note' : `vous ${num(mine[m.key]!, 0)}`}${others[m.key] == null ? '' : `, les autres ${num(others[m.key]!, 1)}`}`).join('. ')}
      className={cx('w-full select-none', onMark && 'cursor-grab touch-none active:cursor-grabbing', className)}
      onPointerDown={(e) => { if (onMark) { e.currentTarget.setPointerCapture(e.pointerId); pull(e, true) } }}
      onPointerMove={(e) => { if (held.current != null) pull(e, false) }}
      onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
      {[1, 2, 3, 4, 5].map((v) => <polygon key={v} points={outline(MARKS.map(() => v))} fill={v === 5 ? 'rgb(var(--sh-bg) / .5)' : 'none'} stroke="rgb(var(--sh-line) / .28)" />)}
      {MARKS.map((m, i) => { const [x, y] = at(i, 5); return <line key={m.key} x2={x} y2={y} stroke="rgb(var(--sh-line) / .28)" /> })}
      {whole && <polygon points={outline(blue)} fill={OTHERS} fillOpacity={0.24} stroke={OTHERS} strokeWidth={2.4} strokeLinejoin="round" />}
      {(voted || onMark) && <polygon points={outline(green)} fill={MINE} fillOpacity={0.28} stroke={MINE} strokeWidth={3} strokeLinejoin="round" />}
      {MARKS.map((m, i) => {
        const [bx, by] = at(i, blue[i])
        const [gx, gy] = at(i, green[i])
        const [lx, ly] = at(i, 6.15)
        return (
          <g key={m.key}>
            {others[m.key] != null && <circle cx={bx} cy={by} r={5} fill={OTHERS} stroke="rgb(var(--sh-bg))" strokeWidth={2} />}
            {(mine[m.key] != null || onMark) && <circle cx={gx} cy={gy} r={onMark ? 8 : 6} fill={mine[m.key] == null ? 'rgb(var(--sh-muted))' : MINE} stroke="rgb(var(--sh-bg))" strokeWidth={3} />}
            <text x={lx} y={ly} textAnchor={Math.abs(lx) < 5 ? 'middle' : lx > 0 ? 'start' : 'end'} dominantBaseline="middle" fontSize={13} fontWeight={650} fill="rgb(var(--sh-fg))" dx={Math.abs(lx) < 5 ? 0 : lx > 0 ? -14 : 14}>{m.label}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** Where I am furthest from the others. Null while there is nothing to compare. */
export function apart(mine: MarkSet, marks: PlayerMarks): string | null {
  const gaps = MARKS.flatMap((m) => (mine[m.key] == null || marks.others[m.key] == null ? [] : [{ label: m.label.toLowerCase(), mine: mine[m.key]!, others: marks.others[m.key]! }]))
    .sort((a, b) => Math.abs(b.mine - b.others) - Math.abs(a.mine - a.others))
  if (gaps.length === 0) return null
  const { label, mine: me, others } = gaps[0]
  if (Math.abs(me - others) < 0.8) return 'Vous le voyez comme les autres.'
  const article = ['technique', 'vision', 'vitesse'].includes(label) ? 'la' : 'le'
  return `Vous êtes plus ${me > others ? 'généreux' : 'sévère'} que ${marks.voters === 1 ? 'l’autre avis' : `les ${marks.voters} autres`} pour ${article} ${label} : ${num(me, 0)} contre ${num(others, 1)}.`
}
