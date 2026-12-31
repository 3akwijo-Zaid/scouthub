import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { drawBall, rolled, START } from '@/ui/ball'
import { cx, useCalm } from '@/ui'

const R = 19

/** Two weeks of football on a line. The ball rolls to the day that is chosen. */
export function DayRail({ days, value, onChange }: { days: { day: string; matches: number; mine: number }[]; value: string; onChange: (day: string) => void }) {
  const rail = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ball = useRef({ x: -1, turn: START })
  const [x, setX] = useState(0)
  const calm = useCalm()

  useLayoutEffect(() => {
    const el = rail.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (!el || !rail.current) return
    setX(el.offsetLeft + el.offsetWidth / 2)
    rail.current.scrollTo({ left: el.offsetLeft - rail.current.clientWidth / 2 + el.offsetWidth / 2, behavior: calm || ball.current.x < 0 ? 'auto' : 'smooth' })
  }, [value, days.length, calm])

  useEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!el || !c || !x) return
    const b = ball.current
    const paint = () => {
      c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, R * 2 + 2, R * 2 + 2); drawBall(c, R + 1, R + 1, R, b.turn)
      el.style.transform = `translateX(${b.x - R - 1}px)`
    }
    if (b.x < 0 || calm) { b.x = x; paint(); return }
    let frame = 0, last = performance.now(), v = 0
    const tick = (t: number) => {
      const dt = Math.min(0.032, (t - last) / 1000); last = t
      v += ((x - b.x) * 90 - v * 15) * dt
      const step = v * dt
      b.x += step; b.turn = rolled(b.turn, step, 0, R)
      paint()
      if (Math.abs(x - b.x) > 0.3 || Math.abs(v) > 4) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [x, calm])

  return (
    <div ref={rail} role="radiogroup" aria-label="Jour" className="relative -mx-4 flex overflow-x-auto px-4 pt-12 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
      <canvas ref={canvas} width={R * 4 + 4} height={R * 4 + 4} aria-hidden="true" className="pointer-events-none absolute left-0 top-2" style={{ width: R * 2 + 2, height: R * 2 + 2 }} />
      {days.map(({ day, matches, mine }) => {
        const date = new Date(`${day}T12:00`), on = day === value
        return (
          <button key={day} type="button" role="radio" aria-checked={on} onClick={() => onChange(day)}
            aria-label={`${date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${matches} match${matches > 1 ? 's' : ''}`}
            className={cx('relative min-w-[4.4rem] flex-1 border-t-2 border-fg/25 pb-2 pt-4 text-center', on ? 'text-fg' : matches ? 'text-muted hover:text-fg' : 'text-muted/45')}>
            <i aria-hidden="true" className={cx('absolute left-1/2 top-[-6px] h-2.5 w-2.5 -translate-x-1/2 rounded-full', mine ? 'bg-accent' : matches ? 'bg-fg/50' : 'bg-raised')} />
            <span className="block text-note">{date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
            <span className={cx('block font-display text-3xl font-black tracking-[-0.04em] transition-[font-stretch] duration-300', on ? '[font-stretch:125%]' : '[font-stretch:75%]')}>{date.getDate()}</span>
            <span className="block text-note">{matches ? `${matches} match${matches > 1 ? 's' : ''}` : 'repos'}</span>
          </button>
        )
      })}
    </div>
  )
}
