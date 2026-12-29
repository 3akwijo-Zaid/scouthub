import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { leagueLabel, roleLabel } from '@/lib/format'
import { AXIS, BAR_COLOR, GRID, SERIES, TOOLTIP } from '../chartStyle'
import { countByCategory, formatNumber, histogram, meanByCategory, points, timeSeries } from '../chartData'
import type { ColumnInfo, Row, VizRecommendation } from '../types'

interface Props {
  recommendation: VizRecommendation
  rows: Row[]
  columns: ColumnInfo[]
}

/** Draws one recommended chart from a sample of rows (and the column profiles for box plots). */
export function RecommendedChart({ recommendation, rows, columns }: Props) {
  const [first, second] = recommendation.columns
  const chart = renderChart(recommendation, rows, columns, first, second)

  return (
    <figure>
      <figcaption className="mb-4">
        <p className="font-semibold">{recommendation.title}</p>
        <p className="text-note text-muted">{recommendation.reason}</p>
      </figcaption>
      <div className="h-64">{chart ?? <Empty />}</div>
    </figure>
  )
}

function renderChart(rec: VizRecommendation, rows: Row[], columns: ColumnInfo[], first: string, second?: string) {
  switch (rec.chart) {
    case 'HISTOGRAM': {
      const data = histogram(rows, first)
      if (data.length === 0) return null
      return (
        <ResponsiveContainer>
          <BarChart data={data}>
            <CartesianGrid {...GRID} vertical={false} />
            <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} {...AXIS} />
            <Tooltip {...TOOLTIP} />
            <Bar dataKey="count" name="Lignes" fill={BAR_COLOR} />
          </BarChart>
        </ResponsiveContainer>
      )
    }
    case 'PIE': // shares are easier to compare as bars
    case 'BAR': {
      const data = second ? meanByCategory(rows, first, second) : countByCategory(rows, first)
      if (data.length === 0) return null
      return (
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 12 }}>
            <CartesianGrid {...GRID} horizontal={false} />
            <XAxis type="number" {...AXIS} />
            <YAxis type="category" dataKey="name" width={130} {...AXIS} tickFormatter={(v: string) => leagueLabel(roleLabel(v))} />
            <Tooltip {...TOOLTIP} formatter={(v: number) => formatNumber(v)} />
            <Bar dataKey="value" name={second ? `Moyenne de ${second}` : 'Lignes'} fill={BAR_COLOR} />
          </BarChart>
        </ResponsiveContainer>
      )
    }
    case 'LINE': {
      if (!second) return null
      const data = timeSeries(rows, first, second)
      if (data.length === 0) return null
      return (
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="date" {...AXIS} />
            <YAxis {...AXIS} />
            <Tooltip {...TOOLTIP} formatter={(v: number) => formatNumber(v)} />
            <Line type="monotone" dataKey="value" name={second} stroke={SERIES[0]} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )
    }
    case 'SCATTER':
    case 'MAP': {
      if (!second) return null
      // MAP: columns are [latitude, longitude] → longitude on x, latitude on y (simplified map)
      const [xCol, yCol] = rec.chart === 'MAP' ? [second, first] : [first, second]
      const data = points(rows, xCol, yCol)
      if (data.length === 0) return null
      return (
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 12, right: 12 }}>
            <CartesianGrid {...GRID} />
            <XAxis type="number" dataKey="x" name={xCol} domain={['auto', 'auto']} {...AXIS} />
            <YAxis type="number" dataKey="y" name={yCol} domain={['auto', 'auto']} {...AXIS} />
            <Tooltip {...TOOLTIP} />
            <Scatter data={data} fill={BAR_COLOR} fillOpacity={0.5} />
          </ScatterChart>
        </ResponsiveContainer>
      )
    }
    case 'BOX': {
      const profile = columns.find((c) => c.name === first)?.profile
      if (!profile || profile.q1 === null || profile.q3 === null || profile.min === null || profile.max === null) return null
      return <BoxPlot min={profile.min} q1={profile.q1} median={profile.median ?? profile.q1} q3={profile.q3} max={profile.max} />
    }
    default:
      return null
  }
}

interface BoxProps {
  min: number
  q1: number
  median: number
  q3: number
  max: number
}

/** Horizontal box plot drawn from the column statistics (whiskers at 1.5 × IQR). */
function BoxPlot({ min, q1, median, q3, max }: BoxProps) {
  const iqr = q3 - q1
  const low = Math.max(min, q1 - 1.5 * iqr)
  const high = Math.min(max, q3 + 1.5 * iqr)
  const span = max - min || 1
  const x = (v: number) => 20 + ((v - min) / span) * 360
  return (
    <svg viewBox="0 0 400 140" className="h-full w-full" role="img" aria-label={`Médiane ${formatNumber(median)}, de ${formatNumber(min)} à ${formatNumber(max)}`}>
      <line x1={x(low)} x2={x(high)} y1={60} y2={60} stroke="rgb(var(--sh-muted))" />
      <line x1={x(low)} x2={x(low)} y1={45} y2={75} stroke="rgb(var(--sh-muted))" />
      <line x1={x(high)} x2={x(high)} y1={45} y2={75} stroke="rgb(var(--sh-muted))" />
      <rect x={x(q1)} y={35} width={Math.max(x(q3) - x(q1), 1)} height={50} fill="rgb(var(--sh-sky) / 0.5)" stroke="rgb(var(--sh-blue))" />
      <line x1={x(median)} x2={x(median)} y1={35} y2={85} stroke="rgb(var(--sh-accent))" strokeWidth={3} />
      {min < low && <circle cx={x(min)} cy={60} r={4} fill="rgb(var(--sh-muted))" />}
      {max > high && <circle cx={x(max)} cy={60} r={4} fill="rgb(var(--sh-muted))" />}
      {/* the median is written above the box and the ends below, so close values never overlap */}
      <text x={x(median)} y={24} fontSize={12} fontWeight={600} textAnchor={anchor(x(median))} fill="rgb(var(--sh-fg))">médiane {short(median)}</text>
      <text x={x(min)} y={108} fontSize={12} textAnchor="start" fill="rgb(var(--sh-muted))">{short(min)}</text>
      <text x={x(max)} y={108} fontSize={12} textAnchor="end" fill="rgb(var(--sh-muted))">{short(max)}</text>
    </svg>
  )
}

const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 2 })
const short = (v: number) => (Math.abs(v) >= 10_000 ? compact.format(v) : formatNumber(v))
const anchor = (x: number) => (x < 80 ? 'start' : x > 320 ? 'end' : 'middle')

function Empty() {
  return <p className="flex h-full items-center justify-center text-muted">Pas assez de valeurs pour ce graphique.</p>
}
