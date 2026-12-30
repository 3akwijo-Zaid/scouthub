import { useEffect, useId, useState, type CSSProperties } from 'react'

/** A range input with its value written in words. Moves at once, reports at once: the page waits before asking the server. */
export function Slider({ label, value, min, max, step = 1, show, onChange }: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  show: string
  onChange: (v: number) => void
}) {
  const id = useId()
  const [local, setLocal] = useState(value)
  useEffect(() => setLocal(value), [value])
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-bold">{label}</label>
        <output htmlFor={id} className="font-bold text-accent">{show}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={local} aria-valuetext={show} className="sh-range"
        style={{ '--fill': `${((local - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => { const v = Number(e.target.value); setLocal(v); onChange(v) }} />
    </div>
  )
}
