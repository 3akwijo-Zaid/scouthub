import { useLayoutEffect, useRef } from 'react'
import { cx, useCalm } from '@/ui'
import { BACK_LINES } from './formations'

/** Every formation, by size of the back line. On a phone the row scrolls sideways and keeps the chosen one in sight. */
export function FormationPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2
  }, [value])
  return (
    <div ref={row} className="-mx-1 mb-2 flex gap-x-5 gap-y-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
      {BACK_LINES.map((line) => (
        <div key={line.label} role="group" aria-label={line.label} className="flex shrink-0 items-center gap-1.5 sm:shrink sm:flex-wrap">
          <span className="mr-1 whitespace-nowrap text-note text-muted">{line.label}</span>
          {line.keys.map((key) => (
            <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
              className={cx('whitespace-nowrap rounded-full px-3 py-1 text-note font-bold tabular-nums transition-colors', value === key ? 'bg-accent text-bg' : 'bg-mist text-fg hover:bg-raised')}>{key}</button>
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * Slides every shirt (`data-glide`) from where it stood to its new place when `trigger` changes.
 * `enterFrom` gives the point of the page a newcomer flies in from.
 */
export function useGlide(trigger: string) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<{ trigger: string; spots: Map<string, { x: number; y: number }> }>()
  const origins = useRef(new Map<string, DOMRect>())
  const calm = useCalm()
  useLayoutEffect(() => {
    const spots = new Map<string, { x: number; y: number }>()
    const moved = last.current && last.current.trigger !== trigger
    const end = 'translate(-50%, -50%)'
    ref.current?.querySelectorAll<HTMLElement>('[data-glide]').forEach((el) => {
      const key = el.dataset.glide!
      const now = { x: el.offsetLeft, y: el.offsetTop }
      spots.set(key, now)
      const before = last.current?.spots.get(key)
      if (calm || !moved) return
      const origin = origins.current.get(key)
      if (before) {
        if (before.x !== now.x || before.y !== now.y) el.animate([{ transform: `${end} translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: end }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' })
      } else if (origin) {
        const r = el.getBoundingClientRect()
        const dx = origin.left + origin.width / 2 - (r.left + r.width / 2), dy = origin.top + origin.height / 2 - (r.top + r.height / 2)
        el.style.zIndex = '20'
        el.animate([
          { transform: `${end} translate(${dx}px, ${dy}px) scale(.8)` },
          { transform: `${end} translate(${dx * 0.35}px, ${dy * 0.35 - 40}px) scale(1.25)`, offset: 0.55 },
          { transform: end },
        ], { duration: 780, easing: 'cubic-bezier(.3,.7,.25,1)' }).finished.then(() => { el.style.zIndex = '' }, () => {})
      } else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 })
    })
    origins.current.clear()
    last.current = { trigger, spots }
  })
  return { ref, enterFrom: (key: string, from: Element) => origins.current.set(key, from.getBoundingClientRect()) }
}
