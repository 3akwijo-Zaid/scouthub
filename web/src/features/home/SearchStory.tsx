import { useEffect, useMemo, useRef, useState } from 'react'
import { ROLE_SPOTS } from '@/features/players/roles'
import { money } from '@/lib/format'
import { cx, PlayerPhoto, useCalm, useScrollProgress } from '@/ui'
import { STORY } from './pairs'
import raw from './points.json'

/** Order of the role codes in points.json: x, y, role, "same position, affordable, other club". */
const ROLES = ['Left-Back', 'Centre-Back', 'Right-Back', 'Defensive Midfield', 'Left Midfield', 'Central Midfield', 'Right Midfield', 'Attacking Midfield', 'Left Winger', 'Second Striker', 'Right Winger', 'Centre-Forward']

const STEPS = [
  { title: 'Un départ. Un trou.', text: 'Votre latéral droit s’en va. En face, 1 566 joueurs de champ dans les cinq grands championnats.' },
  { title: 'Rangés par style, pas par réputation.', text: 'Huit mesures par 90 minutes. Deux points voisins font la même chose sur le terrain.' },
  { title: 'Ceux que vous pouvez payer.', text: 'Un latéral droit, 30 M€ au maximum, dix matchs complets : il en reste 112.' },
  { title: 'Cinq noms. Vous décidez.', text: 'Pourquoi eux, ce qui les sépare de lui et leur prix, dans une note prête pour la réunion.' },
]

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const span = (p: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (p - a) / (b - a))))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The product in one scroll: every dot is a real player, moved from his position to his style, then filtered. */
export function SearchStory() {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const tags = useRef<HTMLDivElement>(null)
  const progress = useRef(0)
  const draw = useRef<() => void>(() => {})
  /** Where the mouse is on the drawing, and how strongly it pushes (0 when it is away). */
  const mouse = useRef({ x: 0, y: 0, push: 0, goal: 0 })
  const [step, setStep] = useState(0)
  const calm = useCalm()

  const points = useMemo(() => {
    const spots = ROLES.map((r) => ROLE_SPOTS.find((s) => s.role === r)!)
    // the same scatter on every visit
    let seed = 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2
    return Array.from({ length: raw.length / 4 }, (_, i) => {
      const spot = spots[raw[i * 4 + 2]]
      return { gx: raw[i * 4] / 100, gy: raw[i * 4 + 1] / 100, px: spot.x + bell() * 13, py: spot.y + bell() * 26, keep: raw[i * 4 + 3] === 1, late: rnd() * 0.35 }
    })
  }, [])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const paint = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr)
      if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const p = progress.current
      const phone = w < 768
      // the drawing keeps clear of the text: right of it on a computer, above it on a phone
      const area = phone ? { x: 12, y: 84, w: w - 24, h: h * 0.54 } : { x: w * 0.36, y: h * 0.1, w: w * 0.61, h: h * 0.8 }

      const pitchScale = Math.min(area.w / 105, area.h / 68)
      const pitch = (x: number, y: number) => [area.x + area.w / 2 + (x - 50) * 1.05 * pitchScale, area.y + area.h / 2 + (y - 50) * 0.68 * pitchScale] as const
      const zoom = span(p, 0.7, 0.9)
      const scale = Math.min(area.w / 13, area.h / 6) * mix(1, phone ? 2.6 : 3, zoom)
      const cx0 = mix(3.9, 3.9, zoom)
      const cy0 = mix(5.15, 6.45, zoom)
      const star = (x: number, y: number) => [area.x + area.w / 2 + (x - cx0) * scale, area.y + area.h / 2 + (y - cy0) * scale] as const

      const lines = 1 - span(p, 0.14, 0.3)
      if (lines > 0.01) {
        ctx.strokeStyle = `rgb(238 242 248 / ${0.28 * lines})`
        ctx.lineWidth = 1.5
        const [x0, y0] = pitch(0, 0)
        const [x1, y1] = pitch(100, 100)
        const [mx, my] = pitch(50, 50)
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
        ctx.beginPath()
        ctx.moveTo(mx, y0); ctx.lineTo(mx, y1)
        ctx.moveTo(mx + 9 * pitchScale, my); ctx.arc(mx, my, Math.max(0, 9 * pitchScale), 0, Math.PI * 2)
        ctx.stroke()
        const [bx, by] = pitch(16, 21)
        const [, by2] = pitch(16, 79)
        ctx.strokeRect(x0, by, bx - x0, by2 - by)
        ctx.strokeRect(x1 - (bx - x0), by, bx - x0, by2 - by)
      }

      const filter = span(p, 0.46, 0.6)
      const m = mouse.current
      const reach = Math.min(w, h) * 0.2
      const size = (phone ? 1.7 : 2.6) * mix(1, 1.9, zoom)
      for (const pass of [false, true]) {
        ctx.fillStyle = pass ? `rgb(${Math.round(mix(156, 34, filter))} ${Math.round(mix(172, 197, filter))} ${Math.round(mix(208, 94, filter))} / ${mix(0.75, mix(0.95, 0.4, zoom), filter)})`
          : `rgb(156 172 208 / ${mix(0.75, 0.1, filter)})`
        ctx.beginPath()
        for (const q of points) {
          if (q.keep !== pass) continue
          const t = span(p, 0.14 + q.late * 0.3, 0.36 + q.late * 0.2)
          const [ax, ay] = pitch(q.px, q.py)
          const [gx, gy] = star(q.gx, q.gy)
          let x = mix(ax, gx, t)
          let y = mix(ay, gy, t)
          if (m.push > 0.01) {
            // the crowd opens around the mouse
            const dx = x - m.x
            const dy = y - m.y
            const d = Math.hypot(dx, dy) || 1
            if (d < reach) {
              const k = ((1 - d / reach) ** 2 * reach * 0.55 * m.push) / d
              x += dx * k
              y += dy * k
            }
          }
          ctx.moveTo(x + size, y)
          ctx.arc(x, y, Math.max(0, size), 0, Math.PI * 2)
        }
        ctx.fill()
      }

      // names and photos are HTML: placed here, on the same coordinates
      const show = span(p, 0.8, 0.92)
      const [lx, ly] = star(STORY.leaving.x, STORY.leaving.y)
      tags.current?.querySelectorAll<HTMLElement>('[data-x]').forEach((tag, i) => {
        const [x, y] = star(Number(tag.dataset.x), Number(tag.dataset.y))
        const mine = Math.min(1, Math.max(0, show * 2.2 - i * 0.2))
        tag.style.transform = `translate(${x}px, ${y + Number(tag.dataset.dy)}px) translate(-50%, -50%) scale(${0.6 + 0.4 * mine})`
        tag.style.opacity = String(mine)
        if (i > 0 && mine > 0) {
          ctx.strokeStyle = `rgb(34 197 94 / ${0.65 * mine})`
          ctx.lineWidth = 1.5
          ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(mix(lx, x, mine), mix(ly, y, mine)); ctx.stroke()
        }
      })
      const hole = tags.current?.querySelector<HTMLElement>('[data-hole]')
      if (hole) {
        const [x, y] = pitch(27, 85)
        hole.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
        hole.style.opacity = String(1 - span(p, 0.1, 0.18))
      }
    }
    draw.current = paint
    paint()
    const ro = new ResizeObserver(paint)
    ro.observe(el)

    let frame = 0
    const settle = () => {
      const m = mouse.current
      m.push += (m.goal - m.push) * 0.12
      paint()
      frame = Math.abs(m.goal - m.push) > 0.01 ? requestAnimationFrame(settle) : 0
    }
    const move = (e: PointerEvent) => {
      if (calm || e.pointerType !== 'mouse') return
      const r = el.getBoundingClientRect()
      mouse.current.x = e.clientX - r.left
      mouse.current.y = e.clientY - r.top
      mouse.current.goal = 1
      if (!frame) frame = requestAnimationFrame(settle)
    }
    const leave = () => { mouse.current.goal = 0; if (!frame) frame = requestAnimationFrame(settle) }
    const stage = el.parentElement!
    stage.addEventListener('pointermove', move)
    stage.addEventListener('pointerleave', leave)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame)
      stage.removeEventListener('pointermove', move)
      stage.removeEventListener('pointerleave', leave)
    }
  }, [points, calm])

  useScrollProgress(section, (p) => {
    progress.current = p
    draw.current()
    setStep(p < 0.16 ? 0 : p < 0.45 ? 1 : p < 0.72 ? 2 : 3)
  })

  return (
    <section ref={section} aria-label="Comment ScoutHub trouve un remplaçant" className={cx('relative', calm ? 'h-[260vh]' : 'h-[460vh]')}>
      <div className="sticky top-0 h-dvh overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 h-full w-full md:[mask-image:linear-gradient(to_right,transparent_24%,black_40%)]" aria-hidden="true" />
        <div ref={tags} aria-hidden="true">
          <span data-hole className="absolute left-0 top-0 grid h-14 w-14 place-items-center rounded-full border-2 border-dashed border-accent bg-bg/80 text-xl font-black text-accent">
            ?<span className="absolute inset-0 rounded-full border-2 border-accent [animation:sh-pulse-ring_1.8s_ease-out_infinite]" />
          </span>
          {[{ ...STORY.leaving, value: 0, dy: 0 }, ...STORY.found.map((f) => ({ dy: 0, ...f }))].map((f, i) => (
            <span key={f.id} data-x={f.x} data-y={f.y} data-dy={f.dy} className="absolute left-0 top-0 flex items-center gap-2 rounded-full bg-bg/90 p-1 pr-3 opacity-0 ring-1 ring-line/30 sm:gap-3 sm:pr-4">
              <PlayerPhoto id={f.id} name={f.name} size={i === 0 ? 'lg' : 'md'} className={cx('ring-2', i === 0 ? 'grayscale ring-line/60' : 'ring-accent')} />
              <span className="hidden leading-tight sm:block">
                <span className="block whitespace-nowrap font-bold">{f.name}</span>
                <span className="block text-note text-muted">{i === 0 ? 'Il part' : money(f.value)}</span>
              </span>
              {i > 0 && <span className="text-xs font-bold sm:hidden">{money(f.value)}</span>}
            </span>
          ))}
        </div>
        <ol className="absolute inset-x-5 bottom-10 grid sm:inset-x-8 md:bottom-auto md:left-[6vw] md:right-auto md:top-1/2 md:w-[27vw] md:-translate-y-1/2">
          {STEPS.map((s, i) => (
            <li key={s.title} className={cx('col-start-1 row-start-1 self-end transition-[opacity,transform] duration-500 md:self-center', i === step ? 'opacity-100' : cx('opacity-0', i < step ? '-translate-y-8' : 'translate-y-8'))}>
              <h2 className="text-[clamp(2rem,3.9vw,4rem)] font-black leading-[0.95]">{s.title}</h2>
              <p className="mt-4 max-w-[40ch] text-lg text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="absolute bottom-5 left-5 flex gap-1.5 sm:left-8 md:bottom-8 md:left-[6vw]" aria-hidden="true">
          {STEPS.map((s, i) => <span key={s.title} className={cx('h-1 rounded-full transition-all duration-500', i === step ? 'w-10 bg-accent' : 'w-4 bg-line/40')} />)}
        </div>
      </div>
    </section>
  )
}
