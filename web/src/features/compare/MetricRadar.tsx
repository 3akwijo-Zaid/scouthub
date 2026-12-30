import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { MetricKey } from '@/features/players/stats'

export interface RadarSeries {
  id: string
  name: string
  color: string
  /** Percentile 0–100 per metric; null when unavailable. */
  values: Record<MetricKey, number | null>
}

/** Two words on two lines: on one, the long names were cut at the edge of the drawing. */
function MetricName({ x = 0, y = 0, textAnchor, payload, size }: { x?: number; y?: number; textAnchor?: 'start' | 'middle' | 'end'; payload?: { value: string }; size: number }) {
  const words = (payload?.value ?? '').split(' ')
  return (
    <text x={x} y={textAnchor === 'middle' ? y + 2 : y - ((words.length - 1) * size * 1.15) / 2} textAnchor={textAnchor} dominantBaseline="middle" fill="#c7d2e8" fontSize={size}>
      {words.map((w, i) => <tspan key={w} x={x} dy={i === 0 ? 0 : size * 1.15}>{w}</tspan>)}
    </text>
  )
}

/** Overlaid percentile radar for one or several players. */
export function MetricRadar({ series, metrics, height = 340, narrow = false, ariaLabel }: {
  series: RadarSeries[]
  metrics: readonly { key: MetricKey; label: string }[]
  height?: number
  /** In a side column: smaller drawing, so that the names fit. */
  narrow?: boolean
  ariaLabel?: string
}) {
  const data = metrics.map((m) => {
    const row: Record<string, string | number> = { metric: m.label }
    for (const s of series) row[s.id] = s.values[m.key] ?? 0
    return row
  })
  const compact = narrow || (typeof window !== 'undefined' && window.innerWidth < 640)
  return (
    <div role="img" aria-label={ariaLabel ?? `Radar des percentiles : ${series.map((s) => s.name).join(', ')}`} style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} cx="50%" cy="48%" outerRadius={compact ? '60%' : '70%'}>
          <PolarGrid stroke="rgb(138 156 196 / 0.28)" />
          <PolarAngleAxis dataKey="metric" tick={<MetricName size={compact ? 11 : 12} />} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          {series.map((s) => (
            <Radar key={s.id} name={s.name} dataKey={s.id} stroke={s.color} fill={s.color} fillOpacity={0.16} strokeWidth={2.2} />
          ))}
          <Tooltip contentStyle={{ background: '#1b2540', border: '1px solid rgb(138 156 196 / 0.3)', borderRadius: 10, color: '#eef2f8' }}
            formatter={(value, name) => [`${Math.round(Number(value))} %`, String(name)]} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 13, color: '#eef2f8' }} />}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}

export const COMPARE_COLORS = ['#22c55e', '#8fb0f5', '#f5b342', '#f472b6']

export function colorFor(index: number): string {
  return COMPARE_COLORS[index % COMPARE_COLORS.length]
}
