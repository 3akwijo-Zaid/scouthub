import { useRef } from 'react'
import { CountUp, cx, useSeen } from '@/ui'
import type { MetricGap, TwinMatch, TwinResponse } from '../types'
import { PlayerPill } from './PlayerPill'

const VB = { w: 540, h: 450, cx: 270, cy: 226, r: 150 }
const RINGS = [0.25, 0.5, 0.75, 1]
const TARGET = '#8fb0f5'
const TWIN = '#22c55e'

/**
 * The face-to-face in percentiles: both profiles drawn on the same axes, with the gap on every
 * statistic and the headline numbers that sum the duel up.
 */
export function Duel({ result, match }: { result: TwinResponse; match: TwinMatch }) {
  const { target, strengths, peers } = result
  const twin = match.player
  const rows = match.breakdown
  const radar = useRef<HTMLDivElement>(null)
  const seen = useSeen(radar)

  const shared = rows.filter((m) => m.targetPercentile >= 75 && m.twinPercentile >= 75).length
  const averageGap = rows.length > 0 ? Math.round(rows.reduce((sum, m) => sum + Math.abs(m.targetPercentile - m.twinPercentile), 0) / rows.length) : 0
  const wide = rows.filter((m) => Math.abs(m.targetPercentile - m.twinPercentile) >= 15).length

  return (
    <section id="radar" aria-labelledby="duel-title" className="relative isolate overflow-hidden rounded-[1.75rem] bg-mist">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <span className="sh-mown absolute -inset-[30%] opacity-60" />
        <span className="absolute -left-40 -top-48 h-[34rem] w-[34rem] rounded-full bg-blue/20 blur-[120px]" />
        <span className="absolute -bottom-56 -right-32 h-[34rem] w-[34rem] rounded-full bg-accent/20 blur-[120px]" />
      </span>

      <div className="p-5 sm:p-8 lg:p-10">
        <div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <h2 id="duel-title" className="text-[clamp(2rem,4.2vw,3.5rem)] font-black leading-[0.9] tracking-[-0.05em]">
              Le duel <span className="text-accent">en percentiles</span>
            </h2>
            <div className="flex flex-wrap items-center gap-3" aria-label="Légende">
              <PlayerPill id={target.id} name={target.name} tone="target" size="lg" />
              <span className="text-note font-semibold text-muted">vs</span>
              <PlayerPill id={twin.id} name={twin.name} tone="twin" size="lg" />
            </div>
          </div>
          <p className="mt-3 max-w-[58ch] text-note text-muted">
            Chaque axe va de 1 à 100 : le rang parmi les {peers}. Plus les deux surfaces se recouvrent, plus les joueurs se ressemblent.
          </p>
        </div>

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
          <div ref={radar} className={cx('mx-auto w-full max-w-[37rem] transition-[transform,opacity] duration-700 ease-out', seen ? 'scale-100 opacity-100' : 'scale-[0.94] opacity-0')}>
            <Radar rows={rows} label={`Radar des percentiles de ${target.name} et ${twin.name}`} />
          </div>

          <ul className="grid divide-y divide-line/15" aria-label={`Écart de percentile sur chaque statistique entre ${target.name} et ${twin.name}`}>
            {rows.map((m) => {
              const strong = strengths.includes(m.key)
              const gap = Math.round(m.twinPercentile - m.targetPercentile)
              const net = Math.abs(gap) >= 15
              const targetBetter = m.targetPercentile > m.twinPercentile
              const twinBetter = m.twinPercentile > m.targetPercentile
              return (
                <li key={m.key} className="group py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold text-fg">{m.label}</span>
                      {strong && <span className="text-note font-semibold text-accent">Force</span>}
                    </span>
                    <span className="flex shrink-0 items-baseline gap-2 font-display leading-none [font-stretch:75%]">
                      <span className={cx('text-2xl font-black sm:text-[1.75rem]', targetBetter ? 'text-sky' : twinBetter ? 'text-muted' : 'text-sky')} title={`${target.name} : ${Math.round(m.targetPercentile)}e percentile`}>
                        {targetBetter && <><span aria-hidden="true" className="mr-1 align-middle text-[0.55em]">▲</span><span className="sr-only">meilleur : </span></>}
                        <span className="sr-only">{target.name} : </span>{Math.round(m.targetPercentile)}
                      </span>
                      <span className="text-note font-semibold text-muted" aria-hidden="true">/</span>
                      <span className={cx('text-2xl font-black sm:text-[1.75rem]', twinBetter ? 'text-accent' : targetBetter ? 'text-muted' : 'text-accent')} title={`${twin.name} : ${Math.round(m.twinPercentile)}e percentile`}>
                        {twinBetter && <><span aria-hidden="true" className="mr-1 align-middle text-[0.55em]">▲</span><span className="sr-only">meilleur : </span></>}
                        <span className="sr-only">{twin.name} : </span>{Math.round(m.twinPercentile)}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="relative h-1.5 flex-1 rounded-full bg-bg/70" aria-hidden="true">
                      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-mist bg-sky" style={{ left: `${clamp(m.targetPercentile)}%` }} />
                      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-mist bg-accent" style={{ left: `${clamp(m.twinPercentile)}%` }} />
                    </div>
                    <span className={cx('w-16 shrink-0 text-right text-note font-bold tabular-nums', net ? 'text-warn' : 'text-muted')}>
                      {gap === 0 ? 'égal' : `${gap > 0 ? '+' : '−'}${Math.abs(gap)} pts`}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="mt-8 grid grid-cols-3 gap-4 border-t border-line/20 pt-6 sm:gap-10" aria-label="Résumé du duel">
          <Summary value={shared} label="forces partagées" note="les deux devant 75 % des pairs" tone="text-accent" />
          <Summary value={averageGap} label="points d’écart moyen" note={`sur les ${rows.length} statistiques`} tone="text-fg" />
          <Summary value={wide} label={wide > 1 ? 'écarts nets' : 'écart net'} note="plus de 15 points de percentile" tone={wide > 0 ? 'text-warn' : 'text-fg'} />
        </div>
      </div>
    </section>
  )
}

function Summary({ value, label, note, tone }: { value: number; label: string; note: string; tone: string }) {
  return (
    <div className="min-w-0">
      <span className={cx('block font-display text-3xl font-black leading-none tracking-[-0.03em] [font-stretch:72%] sm:text-5xl', tone)}>
        <CountUp value={value} format={(n) => String(Math.round(n))} />
      </span>
      <span className="mt-1.5 block text-note font-semibold leading-tight text-fg sm:text-body">{label}</span>
      <span className="mt-0.5 hidden text-note leading-snug text-muted sm:block">{note}</span>
    </div>
  )
}

function Radar({ rows, label }: { rows: MetricGap[]; label: string }) {
  const { w, h, cx, cy, r } = VB
  const n = rows.length
  if (n === 0) return null
  const angle = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / n
  const point = (radius: number, i: number) => [cx + Math.cos(angle(i)) * radius, cy + Math.sin(angle(i)) * radius] as const
  const polygon = (radius: (i: number) => number) => rows.map((_, i) => point(radius(i), i).map((v) => v.toFixed(1)).join(',')).join(' ')
  const targetPolygon = polygon((i) => (r * clamp(rows[i].targetPercentile)) / 100)
  const twinPolygon = polygon((i) => (r * clamp(rows[i].twinPercentile)) / 100)
  const line = '138 156 196'

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full overflow-visible font-sans" role="img" aria-label={label}>
      {RINGS.map((ring) => (
        <polygon key={ring} points={polygon(() => r * ring)} fill="none" stroke={`rgb(${line} / ${ring === 1 ? 0.32 : 0.16})`} strokeWidth={ring === 1 ? 1.4 : 1} />
      ))}
      {rows.map((m, i) => {
        const [x, y] = point(r, i)
        return <line key={m.key} x1={cx} y1={cy} x2={x} y2={y} stroke={`rgb(${line} / 0.18)`} strokeWidth={1} />
      })}

      <g style={{ filter: 'drop-shadow(0 0 14px rgb(34 197 94 / 0.35))' }}>
        <polygon points={twinPolygon} fill="rgb(34 197 94 / 0.2)" stroke={TWIN} strokeWidth={2.5} strokeLinejoin="round" />
      </g>
      <polygon points={targetPolygon} fill="rgb(85 131 230 / 0.24)" stroke={TARGET} strokeWidth={2.5} strokeLinejoin="round" />

      {rows.map((m, i) => {
        const [tx, ty] = point((r * clamp(m.targetPercentile)) / 100, i)
        const [wx, wy] = point((r * clamp(m.twinPercentile)) / 100, i)
        return (
          <g key={m.key}>
            <circle cx={tx} cy={ty} r={4.2} fill={TARGET} stroke="#131a2e" strokeWidth={2} />
            <circle cx={wx} cy={wy} r={4.2} fill={TWIN} stroke="#131a2e" strokeWidth={2} />
          </g>
        )
      })}

      {rows.map((m, i) => {
        const [x, y] = point(r + 28, i)
        const c = Math.cos(angle(i))
        const anchor = c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle'
        const dx = anchor === 'start' ? 6 : anchor === 'end' ? -6 : 0
        const lines = wrap(m.label)
        const lineH = 17
        const first = y - ((lines.length - 1) * lineH) / 2 + 5
        return (
          <text key={m.key} textAnchor={anchor} fill="#eef2f8" style={{ fontSize: 16, fontWeight: 600, fontStretch: '92%' }}>
            {lines.map((part, j) => (
              <tspan key={part} x={x + dx} y={first + j * lineH}>{part}</tspan>
            ))}
          </text>
        )
      })}
    </svg>
  )
}

/** Percentile inside 1–100, kept away from the exact centre and edge so the marks stay readable. */
function clamp(percentile: number): number {
  return Math.min(100, Math.max(4, percentile))
}

/** Two lines when a label is long enough to collide with its neighbours, balanced on the space. */
function wrap(label: string): string[] {
  const words = label.split(/\s+/).filter(Boolean)
  if (words.length < 2 || label.length <= 11) return [label]
  let best = 1
  let bestWidth = Infinity
  for (let i = 1; i < words.length; i++) {
    const width = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length)
    if (width < bestWidth) { bestWidth = width; best = i }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
}
