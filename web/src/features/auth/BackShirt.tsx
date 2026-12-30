import { useEffect, useRef } from 'react'
import { cx, useCalm } from '@/ui'

const BODY = 'M150 34c22 20 50 30 70 30s48-10 70-30l40 14v372a14 14 0 0 1-14 14H124a14 14 0 0 1-14-14V48z'
const LEFT = 'M110 48 30 84a20 20 0 0 0-11 25l30 86a15 15 0 0 0 20 9l41-17z'
const RIGHT = 'M330 48l80 36a20 20 0 0 1 11 25l-30 86a15 15 0 0 1-20 9l-41-17z'

/** The printed name: the last word, as on a real shirt. */
function printed(name: string): string {
  return (name.trim().split(/\s+/).pop() || 'Scout').toUpperCase().slice(0, 16)
}

/** The back of a shirt that turns with the mouse and shakes when its name changes. Decorative. */
export function BackShirt({ name, number, className }: { name: string; number: number; className?: string }) {
  const shirt = useRef<HTMLDivElement>(null)
  const sheen = useRef<SVGRectElement>(null)
  const calm = useCalm()
  const text = printed(name)

  useEffect(() => {
    if (calm) return
    let frame = 0
    const now = { x: 0, y: 0 }
    const goal = { x: 0, y: 0 }
    const tick = () => {
      now.x += (goal.x - now.x) * 0.09
      now.y += (goal.y - now.y) * 0.09
      const el = shirt.current
      if (el) {
        el.style.transform = `perspective(1100px) rotateY(${now.x * 24}deg) rotateX(${-now.y * 14}deg)`
      }
      sheen.current?.setAttribute('x', String(110 + now.x * 260))
      frame = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > 0.002 ? requestAnimationFrame(tick) : 0
    }
    const move = (e: PointerEvent) => {
      const r = shirt.current?.getBoundingClientRect()
      if (e.pointerType !== 'mouse' || !r) return
      goal.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (window.innerWidth / 2)))
      goal.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (window.innerHeight / 2)))
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', move) }
  }, [calm])

  const cloth = useRef<SVGGElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (!calm) cloth.current?.animate([{ transform: 'none' }, { transform: 'skewX(1.6deg) translateY(3px)' }, { transform: 'skewX(-1deg)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' })
  }, [text, calm])

  return (
    <div ref={shirt} aria-hidden="true" className={cx('relative [transform-style:preserve-3d]', className)}>
      <svg viewBox="0 0 440 440" className="block w-full">
        <defs>
          <path id="shirt-name" d="M128 142q92-26 184 0" />
          <pattern id="shirt-mown" width="52" height="8" patternUnits="userSpaceOnUse"><rect width="26" height="8" fill="rgb(0 0 0 / 0.09)" /></pattern>
          <linearGradient id="shirt-sheen" x1="0" x2="1" y1="0" y2="0.25"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.42" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <clipPath id="shirt-cut"><path d={BODY} /><path d={LEFT} /><path d={RIGHT} /></clipPath>
        </defs>
        <g ref={cloth} style={{ transformOrigin: '50% 10%' }}>
          <path d={LEFT} fill="#fff" /><path d={RIGHT} fill="#fff" />
          <path d={BODY} fill="rgb(var(--sh-accent))" /><path d={BODY} fill="url(#shirt-mown)" />
          <path d="M150 34c22 20 50 30 70 30s48-10 70-30" fill="none" stroke="#fff" strokeWidth="9" />
          <path d="M126 210c8 60 6 130-4 200M316 200c-10 70-6 140 4 210M170 380c30 10 60 12 96 2" fill="none" stroke="rgb(0 0 0 / 0.13)" strokeWidth="5" strokeLinecap="round" />
          <text fontFamily='"Archivo Variable", system-ui, sans-serif' fontWeight="850" fill="rgb(var(--sh-bg))" fontSize={text.length > 9 ? 25 : 32}
            style={{ fontStretch: text.length > 9 ? '75%' : '105%' }} letterSpacing="1">
            <textPath href="#shirt-name" startOffset="50%" textAnchor="middle">{text}</textPath>
          </text>
          <text x="220" y="336" textAnchor="middle" fontFamily='"Archivo Variable", system-ui, sans-serif' fontWeight="900" fontSize="206" fill="rgb(var(--sh-bg))"
            style={{ fontStretch: number > 9 ? '75%' : '100%' }} letterSpacing="-6">{number}</text>
          <g clipPath="url(#shirt-cut)"><rect ref={sheen} x="110" y="0" width="220" height="440" fill="url(#shirt-sheen)" /></g>
        </g>
      </svg>
    </div>
  )
}
