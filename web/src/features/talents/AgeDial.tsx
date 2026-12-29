import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { cx } from '@/ui'

export const AGES = [16, 17, 18, 19, 20, 21]

/** The age limit, set like a ruler: drag along the ages, click one, or use the arrow keys. */
export function AgeDial({ value, onChange }: { value: number; onChange: (age: number) => void }) {
  const rail = useRef<HTMLDivElement>(null)
  const at = AGES.indexOf(value)

  const follow = (e: PointerEvent) => {
    const r = rail.current?.getBoundingClientRect()
    if (!r || (e.type === 'pointermove' && e.buttons !== 1)) return
    const i = Math.round(((e.clientX - r.left) / r.width) * AGES.length - 0.5)
    const age = AGES[Math.max(0, Math.min(AGES.length - 1, i))]
    if (age !== value) onChange(age)
  }
  const keys = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    const next = e.key === 'Home' ? AGES[0] : e.key === 'End' ? AGES[AGES.length - 1] : step ? AGES[at + step] : undefined
    if (next === undefined) return
    e.preventDefault()
    onChange(next)
  }

  return (
    <div ref={rail} role="slider" tabIndex={0} aria-label="Âge maximum" aria-valuemin={AGES[0]} aria-valuemax={AGES[AGES.length - 1]} aria-valuenow={value} aria-valuetext={`${value} ans ou moins`}
      onKeyDown={keys} onPointerMove={follow}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); follow(e) }}
      className="relative grid w-full max-w-xl cursor-grab touch-pan-y select-none grid-cols-6 rounded-full bg-raised active:cursor-grabbing">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/6 rounded-full bg-accent transition-transform duration-300 ease-[cubic-bezier(.2,.9,.25,1.2)]" style={{ transform: `translateX(${at * 100}%)` } as CSSProperties} />
      {AGES.map((age) => (
        <span key={age} aria-hidden="true" className={cx('relative grid h-14 place-items-center font-display text-xl font-black transition-colors duration-200', age === value ? 'text-bg' : age < value ? 'text-accent' : 'text-muted')}>{age}</span>
      ))}
    </div>
  )
}
