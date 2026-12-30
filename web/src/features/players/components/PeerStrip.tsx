import { num } from '@/lib/format'
import { glossaryByKey } from '@/lib/glossary'
import { InfoTip } from '@/ui'

/**
 * Where a player stands among his peers for one statistic: one thin line per peer, the player's
 * own line on top. Shows the spread that a single percentile bar hides.
 */
export function PeerStrip({ label, value, values, percentile, metricKey, definition }: {
  label: string
  value: number
  values: number[]
  percentile: number | null
  metricKey?: string
  definition?: string
}) {
  const sorted = [...values].sort((a, b) => a - b)
  // the axis stops at the 99th percentile so that one outlier does not squash everyone else
  const max = Math.max(sorted[Math.floor((sorted.length - 1) * 0.99)] ?? 0, value, 0.01)
  const x = (v: number) => (Math.min(v, max) / max) * 1000
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
  const reading = percentile === null ? 'pas assez de joueurs pour comparer' : `devant ${percentile} % des joueurs comparés`

  return (
    <li className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)_3.5rem_7rem]">
      <span className="flex items-center gap-1.5 font-medium">{label}<InfoTip label={label}>{glossaryByKey.get(metricKey ?? '')?.definition ?? definition}</InfoTip></span>
      <svg viewBox="0 0 1000 28" preserveAspectRatio="none" className="order-last col-span-2 h-8 w-full overflow-visible transition-[height] duration-300 group-hover:h-12 sm:order-none sm:col-span-1"
        role="img" aria-label={`${label} : ${num(value, 2)} par 90 minutes, ${reading}${median === null ? '' : `, médiane ${num(median, 2)}`}`}>
        <g className="[&>*]:[vector-effect:non-scaling-stroke]">
          <path d="M0 27.5H1000" stroke="rgb(var(--sh-line) / 0.35)" strokeWidth="1" />
          <path d={sorted.map((v) => `M${x(v).toFixed(1)} 9V27`).join('')} stroke="rgb(var(--sh-blue))" strokeOpacity="0.6" strokeWidth="1.5" />
          {median !== null && <path d={`M${x(median)} 5V27`} stroke="rgb(var(--sh-fg))" strokeWidth="1.5" strokeDasharray="2 2" />}
          <path d={`M${x(value)} 0V28`} stroke="rgb(var(--sh-accent))" strokeWidth="5" />
        </g>
      </svg>
      <span className="text-right font-semibold">{num(value, 2)}</span>
      <span className="hidden text-right text-note text-muted sm:block">{percentile === null ? 'non comparé' : `devant ${percentile} %`}</span>
    </li>
  )
}
