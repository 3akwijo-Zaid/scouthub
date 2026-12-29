import type { CSSProperties, ReactNode } from 'react'
import { cx } from './cx'

/**
 * The claret pitch: ScoutHub's signature element. Children are placed with `spot()`.
 * Coordinates are percentages on a landscape pitch attacking to the right
 * (x: own goal → opposite goal, y: left touchline → right touchline).
 * The portrait version attacks upwards, so the left side stays on the left.
 */
export function Pitch({ portrait = false, className, children, label }: {
  portrait?: boolean
  className?: string
  children?: ReactNode
  /** Accessible name when the pitch groups controls. */
  label?: string
}) {
  const [w, h] = portrait ? [68, 105] : [105, 68]
  const stripes = `repeating-linear-gradient(${portrait ? 0 : 90}deg, rgb(255 255 255 / 0.045) 0 ${100 / 12}%, transparent ${100 / 12}% ${100 / 6}%)`
  return (
    <div role={label ? 'group' : undefined} aria-label={label}
      className={cx('relative rounded-panel bg-claret-deep text-white', className)}
      style={{ aspectRatio: `${w} / ${h}`, backgroundImage: stripes }}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true"
        fill="none" stroke="rgb(255 255 255 / 0.3)" strokeWidth="1.5">
        <g transform={portrait ? 'matrix(0 -1 1 0 0 105)' : undefined} className="[&>*]:[vector-effect:non-scaling-stroke]">
          <rect x="3" y="3" width="99" height="62" />
          <path d="M52.5 3v62" />
          <circle cx="52.5" cy="34" r="8.6" />
          <path d="M3 15.5h15.5v37H3M3 25.5h5.5v17H3M18.5 27.5a8.6 8.6 0 0 1 0 13" />
          <path d="M102 15.5H86.5v37H102M102 25.5h-5.5v17h5.5M86.5 27.5a8.6 8.6 0 0 0 0 13" />
        </g>
      </svg>
      {children}
    </div>
  )
}

export function spot(x: number, y: number, portrait = false): CSSProperties {
  return portrait ? { left: `${y}%`, top: `${100 - x}%` } : { left: `${x}%`, top: `${y}%` }
}
