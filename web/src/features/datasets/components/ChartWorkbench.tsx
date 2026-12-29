import { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Scatter,
  ScatterChart, Tooltip, XAxis, YAxis, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  Legend, ReferenceLine,
} from 'recharts'
import { formatNumber, toNumber } from '../chartData'
import type { ColumnInfo, Row } from '../types'

type View = 'ranking' | 'comparison' | 'profile' | 'relationship'
type Aggregate = 'median' | 'count'

const FIELD_LABELS: Record<string, string> = {
  age: 'Âge', assists: 'Passes décisives', assists_p90: 'Passes décisives / 90 min', birth_date: 'Date de naissance',
  contract_expiration: 'Fin de contrat', current_club: 'Club actuel', current_league: 'Championnat actuel',
  dribbles_p90: 'Dribbles réussis / 90 min', height_cm: 'Taille (cm)', nationality: 'Nationalité',
  exposure_eligible: 'Au moins 450 min', foot: 'Pied préféré', goals: 'Buts', goals_p90: 'Buts / 90 min',
  interceptions: 'Interceptions', interceptions_p90: 'Interceptions / 90 min', leagues: 'Championnats',
  league: 'Championnat', market_value_eur: 'Valeur de marché (€)',
  minutes: 'Minutes jouées', position: 'Poste', positions: 'Postes', prog_carries_p90: 'Conduites progressives / 90 min',
  prog_passes_p90: 'Passes progressives / 90 min', progressive_carries: 'Conduites progressives',
  progressive_passes: 'Passes progressives', season: 'Saison', sub_position: 'Rôle détaillé',
  successful_dribbles: 'Dribbles réussis', tackles: 'Tacles', tackles_p90: 'Tacles / 90 min',
  xg: 'xG', xg_p90: 'xG / 90 min',
}

function labelFor(name: string): string {
  return FIELD_LABELS[name.toLocaleLowerCase('fr')] ?? name.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase('fr'))
}

function quantile(sorted: number[], proportion: number): number {
  const index = (sorted.length - 1) * proportion
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower)
}

/** Decade ticks and a padded domain so a log-transformed axis only spans the observed values. */
function logDomain(values: number[]): { domain: [number, number]; ticks: number[] } {
  if (!values.length) return { domain: [0, 1], ticks: [0, 1] }
  const min = Math.floor(Math.min(...values))
  const max = Math.ceil(Math.max(...values))
  if (min === max) return { domain: [min - 0.5, max + 0.5], ticks: [min] }
  const step = Math.max(1, Math.ceil((max - min) / 6))
  const ticks: number[] = []
  for (let value = min; value <= max; value += step) ticks.push(value)
  if (ticks[ticks.length - 1] !== max) ticks.push(max)
  return { domain: [min, max], ticks }
}

function playerName(row: Row, index: number): string {
  const key = ['name', 'player_name', 'full_name', 'player'].find((candidate) => String(row[candidate] ?? '').trim())
  return key ? String(row[key]) : `Joueur ${index + 1}`
}

const COLORS = ['#42d392', '#82b7ff', '#e9b44c', '#e1786a', '#b59af4', '#55c6d6', '#ed83b5']
const compactMoney = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 })
const axis = { stroke: 'rgba(213,224,236,.55)', tick: { fill: 'rgba(213,224,236,.78)', fontSize: 11 } }
const grid = { stroke: 'rgba(213,224,236,.12)', strokeDasharray: '3 5' }

interface Props { rows: Row[]; columns: ColumnInfo[]; totalRows: number; complete: boolean }

const RANKING_PRESETS = [
  { key: 'finishing', label: 'Finition', description: 'Buts et qualité des occasions', metrics: ['goals_p90', 'xg_p90'] },
  { key: 'creation', label: 'Création', description: 'Dernière passe et progression', metrics: ['assists_p90', 'prog_passes_p90', 'xg_p90'] },
  { key: 'progression', label: 'Progression', description: 'Porter ou transmettre vers l’avant', metrics: ['prog_carries_p90', 'prog_passes_p90', 'dribbles_p90'] },
  { key: 'defense', label: 'Défense', description: 'Récupération et couverture', metrics: ['tackles_p90', 'interceptions_p90'] },
] as const

export function ChartWorkbench({ rows, columns, totalRows, complete }: Props) {
  const numeric = columns.filter((c) => (c.type === 'INTEGER' || c.type === 'DECIMAL') && !/(^id$|_id$|^player_id$)/i.test(c.name))
  const categorical = columns.filter((c) => c.type === 'CATEGORY' || c.type === 'BOOLEAN' || c.type === 'TEXT')
  const defaultMeasure = numeric.find((c) => c.name.toLowerCase() === 'goals_p90')?.name
    ?? numeric.find((c) => c.name.toLowerCase() === 'xg_p90')?.name
    ?? numeric.find((c) => c.name.toLowerCase() === 'market_value_eur')?.name
    ?? numeric[0]?.name ?? ''
  const defaultGroup = ['sub_position', 'position', 'positions', 'league', 'current_league', 'leagues', 'season']
    .map((preferred) => categorical.find((c) => c.name.toLowerCase() === preferred))
    .find((column) => column && rows.slice(0, 50).every((row) => !String(row[column.name] ?? '').includes(';')))
    ?.name
    ?? categorical[0]?.name ?? ''
  const defaultRelationshipX = numeric.find((column) => column.name.toLowerCase() === 'goals_p90')?.name ?? numeric[0]?.name ?? ''
  const defaultRelationshipY = numeric.find((column) => column.name.toLowerCase() === 'market_value_eur')?.name ?? numeric[1]?.name ?? numeric[0]?.name ?? ''

  const [view, setView] = useState<View>('ranking')
  const [measure, setMeasure] = useState(defaultMeasure)
  const [rankingMeasure, setRankingMeasure] = useState(defaultMeasure)
  const [rankingPreset, setRankingPreset] = useState<string>('finishing')
  const [xMetric, setXMetric] = useState(defaultRelationshipX)
  const [yMetric, setYMetric] = useState(defaultRelationshipY)
  const [group, setGroup] = useState(defaultGroup)
  const [aggregate, setAggregate] = useState<Aggregate>('median')
  const [filterColumn, setFilterColumn] = useState('')
  const [filterValue, setFilterValue] = useState('')
  const [thresholdColumn, setThresholdColumn] = useState(numeric.some((c) => c.name.toLowerCase() === 'minutes') ? 'minutes' : '')
  const [minimumValue, setMinimumValue] = useState(numeric.some((c) => c.name.toLowerCase() === 'minutes') ? '450' : '')

  const logX = xMetric.toLowerCase() === 'market_value_eur'
  const logY = yMetric.toLowerCase() === 'market_value_eur'
  const axisLabel = (value: number, logarithmic: boolean) => logarithmic ? compactMoney.format(10 ** value) : formatNumber(value)

  const filterOptions = useMemo(() => filterColumn
    ? [...new Set(rows.map((row) => row[filterColumn]).filter((value) => value !== null && value !== undefined && String(value) !== '').map(String))].sort().slice(0, 100)
    : [], [rows, filterColumn])

  const filtered = useMemo(() => rows.filter((row) => {
    const categoryMatch = !filterColumn || !filterValue || String(row[filterColumn] ?? '').toLocaleLowerCase('fr') === filterValue.toLocaleLowerCase('fr')
    const threshold = minimumValue === '' ? null : Number(minimumValue)
    const thresholdValue = thresholdColumn ? toNumber(row[thresholdColumn]) : null
    return categoryMatch && (threshold === null || (thresholdValue !== null && thresholdValue >= threshold))
  }), [rows, filterColumn, filterValue, thresholdColumn, minimumValue])

  const ranking = useMemo(() => {
    const result = filtered.map((row, index) => {
      const value = toNumber(row[rankingMeasure])
      if (value === null) return null
      return {
        index,
        name: playerName(row, index),
        value,
        club: row.club ? String(row.club) : row.current_club ? String(row.current_club) : '',
        position: row.sub_position ? String(row.sub_position) : row.position ? String(row.position) : row.positions ? String(row.positions) : '',
        minutes: toNumber(row.minutes),
      }
    }).filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
    const leader = result[0] ?? null
    const runnerUp = result[1] ?? null
    return { result, leader, runnerUp, gap: leader && runnerUp ? leader.value - runnerUp.value : 0 }
  }, [filtered, rankingMeasure])

  const grouped = useMemo(() => {
    const map = new Map<string, number[]>()
    for (const row of filtered) {
      const rawGroup = String(row[group] ?? '').trim()
      const names = ['position', 'positions', 'sub_position'].includes(group.toLowerCase())
        ? rawGroup.split(/[,;|]/).map((name) => name.trim()).filter(Boolean)
        : [rawGroup]
      const value = aggregate === 'count' ? 1 : toNumber(row[measure])
      if (!rawGroup || value === null) continue
      names.forEach((name) => map.set(name, [...(map.get(name) ?? []), value]))
    }
    const result = [...map].map(([name, list]) => {
      const sorted = [...list].sort((a, b) => a - b)
      const middle = Math.floor(sorted.length / 2)
      const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
      const q1 = quantile(sorted, 0.25), q3 = quantile(sorted, 0.75)
      const p10 = quantile(sorted, 0.1), p90 = quantile(sorted, 0.9)
      return { name, value: aggregate === 'count' ? list.length : median, median, n: list.length, q1, q3, p10, p90 }
    }).filter((entry) => aggregate === 'count' || entry.n >= 8)
      .sort((a, b) => b.value - a.value).slice(0, 12)
    const leader = result[0], low = result[result.length - 1]
    const domainMin = aggregate === 'count' ? 0 : Math.min(...result.map((entry) => entry.p10))
    const domainMax = aggregate === 'count' ? Math.max(...result.map((entry) => entry.value)) : Math.max(...result.map((entry) => entry.p90))
    const domainWidth = domainMax - domainMin || 1
    return { result, leader, low, gap: leader && low ? leader.value - low.value : 0,
      domainMin, domainMax, domainWidth,
      insight: leader ? `${leader.name} est le groupe en tête (${formatNumber(leader.value)} ; n=${leader.n}).${low && low.name !== leader.name ? ` ${low.name} est le plus bas (${formatNumber(low.value)} ; n=${low.n}).` : ''}` : 'Aucun groupe exploitable.' }
  }, [filtered, group, measure, aggregate])

  const points = useMemo(() => filtered.flatMap((row, index) => {
    const rawX = toNumber(row[xMetric]), rawY = toNumber(row[yMetric])
    if (rawX === null || rawY === null || (logX && rawX <= 0) || (logY && rawY <= 0)) return []
    const x = logX ? Math.log10(rawX) : rawX
    const y = logY ? Math.log10(rawY) : rawY
    const role = String(row.sub_position ?? row.position ?? row.positions ?? 'Rôle non renseigné').trim() || 'Rôle non renseigné'
    return [{ x, y, rawX, rawY, name: playerName(row, index), role, club: row.club ? String(row.club) : row.current_club ? String(row.current_club) : '' }]
  }), [filtered, xMetric, yMetric, logX, logY])

  const scatterSeries = useMemo(() => {
    const roleCounts = new Map<string, number>()
    points.forEach((point) => roleCounts.set(point.role, (roleCounts.get(point.role) ?? 0) + 1))
    const roles = [...roleCounts].sort((a, b) => b[1] - a[1]).slice(0, COLORS.length - 1).map(([role]) => role)
    return [
      ...roles.map((role, index) => ({ role, data: points.filter((point) => point.role === role), color: COLORS[index] })),
      { role: 'Autres rôles', data: points.filter((point) => !roles.includes(point.role)), color: COLORS[COLORS.length - 1] },
    ].filter((series) => series.data.length > 0)
  }, [points])

  const xLogScale = useMemo(() => logX ? logDomain(points.map((point) => point.x)) : null, [logX, points])
  const yLogScale = useMemo(() => logY ? logDomain(points.map((point) => point.y)) : null, [logY, points])
  const positionGroup = ['position', 'positions', 'sub_position'].includes(group.toLowerCase())

  const relationship = useMemo(() => {
    if (points.length < 2) return { r: null, direction: 'Au moins deux joueurs avec les deux mesures sont nécessaires.', standout: null, xMedian: null, yMedian: null }
    const mx = points.reduce((sum, point) => sum + point.x, 0) / points.length
    const my = points.reduce((sum, point) => sum + point.y, 0) / points.length
    const numerator = points.reduce((sum, point) => sum + (point.x - mx) * (point.y - my), 0)
    const dx = points.reduce((sum, point) => sum + (point.x - mx) ** 2, 0)
    const dy = points.reduce((sum, point) => sum + (point.y - my) ** 2, 0)
    const r = dx && dy ? numerator / Math.sqrt(dx * dy) : null
    const direction = r === null ? 'Corrélation indéfinie' : Math.abs(r) < 0.3 ? 'Association faible' : Math.abs(r) < 0.6 ? 'Association modérée' : 'Association forte'
    const slope = dx ? numerator / dx : 0
    const intercept = my - slope * mx
    const standout = r === null ? null : points.map((point) => ({ ...point, residual: point.y - (slope * point.x + intercept) })).sort((a, b) => a.residual - b.residual)[0] ?? null
    const sortedX = points.map((point) => point.x).sort((a, b) => a - b)
    const sortedY = points.map((point) => point.y).sort((a, b) => a - b)
    return { r, direction, standout, xMedian: quantile(sortedX, 0.5), yMedian: quantile(sortedY, 0.5) }
  }, [points])

  const profile = useMemo(() => {
    if (!ranking.leader) return { name: null, role: null, data: [], peerCount: 0 }
    const leaderRow = filtered[ranking.leader.index]
    if (!leaderRow) return { name: ranking.leader.name, role: null, data: [], peerCount: 0 }
    const roleOf = (row: Row) => String(row.sub_position ?? row.position ?? row.positions ?? '').trim()
    const role = roleOf(leaderRow)
    const peers = role ? filtered.filter((row) => roleOf(row) === role) : filtered
    const metrics = [
      ['goals_p90', 'Finition'], ['assists_p90', 'Création'], ['prog_passes_p90', 'Progression'],
      ['dribbles_p90', 'Déséquilibre'], ['tackles_p90', 'Tacles'], ['interceptions_p90', 'Interceptions'],
    ] as const
    const data = metrics.flatMap(([key, label]) => {
      const value = toNumber(leaderRow[key])
      if (value === null) return []
      const peerValues = peers.map((row) => toNumber(row[key])).filter((item): item is number => item !== null)
      if (peerValues.length < 2) return []
      const below = peerValues.filter((item) => item < value).length
      const tied = peerValues.filter((item) => item === value).length
      const percentile = Math.round(((below + (tied + 1) / 2) / (peerValues.length + 1)) * 100)
      return [{ metric: label, percentile: Math.max(1, Math.min(99, percentile)), value }]
    })
    return { name: ranking.leader.name, role: role || null, data, peerCount: peers.length }
  }, [filtered, ranking.leader])

  return (
    <section className="rounded-xl border border-line/15 bg-surface p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="sh-label">Atelier d’analyse</p><h2 className="mt-1 text-2xl font-bold">Explorer cette cohorte</h2><p className="mt-1 max-w-2xl text-sm text-muted">Repérez les leaders d’une aptitude, comparez les rôles et examinez le profil ou le contexte de valeur.</p></div>
        <span className="rounded-full bg-raised px-3 py-1 text-xs text-muted">{filtered.length.toLocaleString('fr-FR')} joueurs affichés / {totalRows.toLocaleString('fr-FR')}{complete ? '' : ' · extrait'}</span>
      </header>

      <div className="mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Choisir un graphique">
        {(['ranking', 'comparison', 'profile', 'relationship'] as View[]).map((value) => {
          const copy = { ranking: ['Classement des joueurs', 'Qui mène une aptitude précise ?'], comparison: ['Benchmarks par rôle', 'Quels rôles produisent le plus ?'], profile: ['Profil joueur', 'Lire les forces du leader par rôle'], relationship: ['Valeur vs production', 'La valeur de marché suit-elle la production ?'] }[value]
          return <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`rounded-xl border p-4 text-left transition ${view === value ? 'border-accent bg-accent/10' : 'border-line/15 bg-raised/25 hover:border-line/35'}`}>
            <span className={`block font-semibold ${view === value ? 'text-accent' : ''}`}>{copy[0]}</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted">{copy[1]}</span>
          </button>
        })}
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-line/10 bg-raised/20 p-4 sm:grid-cols-2 xl:grid-cols-4">
        {view === 'ranking' && (
          <div className="sm:col-span-2 xl:col-span-4"><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{RANKING_PRESETS.map((preset) => { const available = preset.metrics.filter((name) => numeric.some((column) => column.name.toLowerCase() === name)); return <button key={preset.key} type="button" disabled={!available.length} onClick={() => { setRankingPreset(preset.key); const match = available[0]; if (match) setRankingMeasure(numeric.find((column) => column.name.toLowerCase() === match)?.name ?? rankingMeasure) }} aria-pressed={rankingPreset === preset.key} className={`rounded-lg border p-3 text-left ${rankingPreset === preset.key ? 'border-accent/50 bg-accent/10' : 'border-line/10 bg-raised/20'} disabled:opacity-40`}><span className="block text-sm font-semibold">{preset.label}</span><span className="mt-1 block text-xs text-muted">{preset.description}</span></button> })}</div><div className="mt-3 max-w-sm"><Select label="Aptitude à classer" value={rankingMeasure} onChange={(value) => { setRankingMeasure(value); setRankingPreset(RANKING_PRESETS.find((preset) => preset.metrics.some((metric) => metric === value.toLowerCase()))?.key ?? 'custom') }} items={numeric.map((column) => column.name)} /></div></div>
        )}
        {view === 'comparison' && <><Select label="Benchmarker par" value={group} onChange={setGroup} items={categorical.map((column) => column.name)} />{aggregate === 'median' && <Select label="Aptitude du benchmark" value={measure} onChange={setMeasure} items={numeric.map((column) => column.name)} />}<label className="text-xs text-muted">Calcul<select className="sh-input mt-1" value={aggregate} onChange={(event) => setAggregate(event.target.value as Aggregate)}><option value="median">Valeur médiane</option><option value="count">Nombre de joueurs</option></select></label></>}
        {view === 'relationship' && <><Select label="Production observable (X)" value={xMetric} onChange={setXMetric} items={numeric.map((column) => column.name)} /><Select label="Valeur ou mesure marché (Y)" value={yMetric} onChange={setYMetric} items={numeric.map((column) => column.name)} /></>}
      </div>

      <details className="mt-3 rounded-xl border border-line/10 bg-raised/15 px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">Affiner les joueurs inclus{filterColumn || thresholdColumn ? ' · filtres actifs' : ''}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs text-muted">Garder une catégorie<select className="sh-input mt-1" value={filterColumn} onChange={(event) => { setFilterColumn(event.target.value); setFilterValue('') }}><option value="">Toutes les catégories</option>{categorical.map((column) => <option key={column.name} value={column.name}>{labelFor(column.name)}</option>)}</select></label>
          {filterColumn && <label className="text-xs text-muted">Valeur<select className="sh-input mt-1" value={filterValue} onChange={(event) => setFilterValue(event.target.value)}><option value="">Toutes</option>{filterOptions.map((value) => <option key={value}>{value}</option>)}</select></label>}
          {numeric.length > 0 && <label className="text-xs text-muted">Valeur minimum<select className="sh-input mt-1" value={thresholdColumn} onChange={(event) => { setThresholdColumn(event.target.value); setMinimumValue('') }}><option value="">Aucun seuil</option>{numeric.map((column) => <option key={column.name} value={column.name}>{labelFor(column.name)}</option>)}</select></label>}
          {thresholdColumn && <label className="text-xs text-muted">Minimum<input className="sh-input mt-1" type="number" value={minimumValue} onChange={(event) => setMinimumValue(event.target.value)} /></label>}
        </div>
      </details>

      {!numeric.length ? <p className="mt-6 rounded-lg bg-raised/50 p-5 text-muted">Aucune colonne numérique n’est disponible.</p> : view === 'ranking' ? (
        <>
          {ranking.result.length ? <>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <InsightCard label="Leader" value={ranking.leader?.name ?? '—'} detail={`${formatNumber(ranking.leader?.value)} · ${labelFor(rankingMeasure)}`} accent />
              <InsightCard label="Deuxième" value={ranking.runnerUp?.name ?? '—'} detail={ranking.runnerUp ? `${formatNumber(ranking.runnerUp.value)} · ${ranking.runnerUp.club || 'club inconnu'}` : 'Non disponible'} />
              <InsightCard label="Écart sur la tête" value={formatNumber(ranking.gap)} detail="leader moins dauphin" />
            </div>
            <div className="mt-3 h-[420px]"><ResponsiveContainer><BarChart data={[...ranking.result].reverse()} layout="vertical" margin={{ left: 8, right: 28 }}><CartesianGrid {...grid} horizontal={false} /><XAxis type="number" {...axis} /><YAxis type="category" dataKey="name" width={150} {...axis} tick={{ fill: 'rgba(213,224,236,.78)', fontSize: 11 }} /><Tooltip contentStyle={{ background: '#0b1120', border: '1px solid rgba(213,224,236,.2)', borderRadius: 10 }} formatter={(value: number, _name, item) => [`${formatNumber(value)} · ${item.payload.minutes == null ? 'minutes inconnues' : `${item.payload.minutes.toLocaleString('fr-FR')} min`} · ${item.payload.club || 'club inconnu'}`, labelFor(rankingMeasure)]} /><Bar dataKey="value" fill={COLORS[0]} radius={[0, 5, 5, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{ranking.result.map((player, index) => <div key={`${player.name}-${index}`} className="rounded-lg border border-line/10 bg-raised/20 px-3 py-2"><p className="text-xs text-muted">#{index + 1} · {player.position || 'Poste inconnu'}</p><p className="mt-1 truncate font-semibold" title={player.name}>{player.name}</p><p className="mt-1 text-xs text-muted">{formatNumber(player.value)} · {player.minutes == null ? 'minutes inconnues' : `${player.minutes.toLocaleString('fr-FR')} min`}</p></div>)}</div>
          </> : <p className="mt-6 rounded-lg bg-raised/50 p-5 text-muted">Aucun joueur ne possède une valeur exploitable pour cette aptitude et ces filtres.</p>}
        </>
      ) : view === 'comparison' ? (
        !categorical.length ? <p className="mt-6 text-muted">Ce fichier ne contient pas de colonne catégorielle pour établir des benchmarks.</p> : !grouped.result.length ? <p className="mt-6 text-muted">Aucun groupe ne contient assez de valeurs. Pour un benchmark de médiane, il faut au moins 8 joueurs par groupe.</p> : <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <InsightCard label="Groupe de tête" value={grouped.leader?.name ?? '—'} detail={grouped.leader ? `${formatNumber(grouped.leader.value)} · n=${grouped.leader.n}` : '—'} accent />
            <InsightCard label="Groupe le plus bas" value={grouped.low?.name ?? '—'} detail={grouped.low ? `${formatNumber(grouped.low.value)} · n=${grouped.low.n}` : '—'} />
            <InsightCard label="Écart entre médianes" value={formatNumber(grouped.gap)} detail={labelFor(measure)} />
          </div>
          <div className="mt-4 rounded-xl border border-line/10 bg-raised/15 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>{aggregate === 'median' ? `Médiane et dispersion centrale · ${labelFor(measure)}` : 'Effectif de chaque groupe'}</span>
              <span>n affiché{aggregate === 'count' ? '' : ' · groupes de moins de 8 exclus'}{positionGroup ? ' · postes multiples comptés dans chaque rôle' : ''}</span>
            </div>
            <div className="space-y-4">
              {grouped.result.map((entry) => {
                const start = (entry.p10 - grouped.domainMin) / grouped.domainWidth * 100
                const end = (entry.p90 - grouped.domainMin) / grouped.domainWidth * 100
                const q1 = (entry.q1 - grouped.domainMin) / grouped.domainWidth * 100
                const q3 = (entry.q3 - grouped.domainMin) / grouped.domainWidth * 100
                const median = (entry.value - grouped.domainMin) / grouped.domainWidth * 100
                const width = aggregate === 'count' ? entry.value / grouped.domainMax * 100 : Math.max(end - start, 1)
                return <div key={entry.name} className="grid grid-cols-[minmax(82px,130px)_1fr_auto] items-center gap-3" aria-label={`${entry.name}: ${formatNumber(entry.value)}, effectif ${entry.n}`}>
                  <span className="truncate text-xs font-medium" title={entry.name}>{entry.name}</span>
                  <div className="relative h-8 rounded bg-raised/40" aria-hidden="true">
                    {aggregate === 'count' ? <span className="absolute inset-y-1 left-0 rounded bg-accent/65" style={{ width: `${width}%` }} /> : <>
                      <span className="absolute top-1/2 h-px -translate-y-1/2 bg-accent/70" style={{ left: `${start}%`, width: `${Math.max(end - start, 1)}%` }} />
                      <span className="absolute top-1/2 h-4 -translate-y-1/2 rounded-sm bg-accent/35" style={{ left: `${q1}%`, width: `${Math.max(q3 - q1, 1)}%` }} />
                      <span className="absolute top-1/2 h-6 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-accent" style={{ left: `${median}%` }} />
                    </>}
                  </div>
                  <span className="w-24 text-right text-xs tabular-nums">{formatNumber(entry.value)} <span className="text-muted">· n={entry.n}</span></span>
                </div>
              })}
            </div>
            {aggregate === 'median' && <div className="mt-4 grid grid-cols-[minmax(82px,130px)_1fr_auto] gap-3 text-[10px] text-muted"><span /><span className="flex justify-between"><span>{formatNumber(grouped.domainMin)} · P10</span><span>P90 · {formatNumber(grouped.domainMax)}</span></span><span /></div>}
          </div>
          <p className="mt-3 text-xs text-muted">La ligne fine couvre P10–P90; le segment épais couvre Q1–Q3; le trait marque la médiane. Un taux élevé décrit le volume observé, pas à lui seul la qualité ou l’efficacité.</p>
        </>
      ) : view === 'profile' ? (
        !profile.data.length ? <p className="mt-6 rounded-lg bg-raised/50 p-5 text-muted">{profile.role && profile.peerCount < 2 ? `Pas assez de joueurs du même rôle (${profile.role}) dans la cohorte filtrée pour calculer des percentiles fiables.` : 'Aucun profil exploitable pour le joueur en tête.'}</p> : <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <InsightCard label="Joueur" value={profile.name ?? '—'} detail={profile.role ? `Rôle : ${profile.role}` : 'Rôle non renseigné'} accent />
            <InsightCard label="Axes observés" value={String(profile.data.length)} detail="mesures disponibles" />
            <InsightCard label="Référence" value={profile.role ?? 'Cohorte filtrée'} detail={`percentiles du même rôle · n=${profile.peerCount}`} />
          </div>
          <div className="mt-3 h-[420px]"><ResponsiveContainer><RadarChart data={profile.data} outerRadius="72%"><PolarGrid stroke="rgba(213,224,236,.18)" /><PolarAngleAxis dataKey="metric" tick={{ fill: 'rgba(213,224,236,.82)', fontSize: 12 }} /><PolarRadiusAxis domain={[0, 100]} tick={{ fill: 'rgba(213,224,236,.55)', fontSize: 10 }} /><Tooltip contentStyle={{ background: '#0b1120', border: '1px solid rgba(213,224,236,.2)', borderRadius: 10 }} formatter={(value: number, _name, item) => [`P${value} · ${formatNumber(item.payload.value)}`, 'Profil']} /><Radar name="Profil" dataKey="percentile" stroke="#42d392" fill="#42d392" fillOpacity={0.28} /></RadarChart></ResponsiveContainer></div>
        </>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <InsightCard label="Corrélation linéaire" value={relationship.r === null ? '—' : relationship.r.toFixed(2)} detail={logX || logY ? 'valeur marché en log · non causale' : 'cohortes mélangées · non causale'} accent />
            <InsightCard label="Joueurs comparés" value={points.length.toLocaleString('fr-FR')} detail="avec les deux mesures disponibles" />
            <InsightCard label="Association observée" value={relationship.direction} detail="dans cette cohorte filtrée" />
            <InsightCard label="Valeur sous la tendance" value={relationship.standout?.name ?? '—'} detail={relationship.standout ? `résidu le plus bas · ${relationship.standout.club || 'club inconnu'}` : 'dispersion insuffisante'} />
          </div>
          {points.length < 2 ? <p className="mt-4 rounded-lg border border-line/10 bg-raised/30 p-5 text-sm text-muted">{relationship.direction} Vérifiez les colonnes choisies, les filtres et les données manquantes.</p> : <>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><span>X : {labelFor(xMetric)} · Y : {labelFor(yMetric)}</span><span>Pointillés : médianes · Couleurs : rôles principaux</span></div>
            <div className="mt-1 h-[400px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                <ScatterChart margin={{ top: 14, right: 24, bottom: 24, left: 12 }}>
                  <CartesianGrid {...grid} />
                  <XAxis type="number" dataKey="x" name={labelFor(xMetric)} {...axis} domain={xLogScale?.domain} ticks={xLogScale?.ticks} tickFormatter={(value: number) => axisLabel(value, logX)} label={{ value: labelFor(xMetric), position: 'insideBottom', offset: -12, fill: 'rgba(213,224,236,.7)', fontSize: 11 }} />
                  <YAxis type="number" dataKey="y" name={labelFor(yMetric)} {...axis} width={78} domain={yLogScale?.domain} ticks={yLogScale?.ticks} tickFormatter={(value: number) => axisLabel(value, logY)} />
                  {relationship.xMedian !== null && <ReferenceLine x={relationship.xMedian} stroke="rgba(213,224,236,.42)" strokeDasharray="4 4" />}
                  {relationship.yMedian !== null && <ReferenceLine y={relationship.yMedian} stroke="rgba(213,224,236,.42)" strokeDasharray="4 4" />}
                  <Tooltip contentStyle={{ background: '#0b1120', border: '1px solid rgba(213,224,236,.2)', borderRadius: 10 }} formatter={(_value: number, name: string, item) => {
                    const isX = name === labelFor(xMetric)
                    const metric = isX ? xMetric : yMetric
                    const rawValue = isX ? item.payload.rawX : item.payload.rawY
                    const formatted = metric.toLowerCase() === 'market_value_eur' ? compactMoney.format(rawValue) : formatNumber(rawValue)
                    return [`${formatted} · ${item.payload.name}${item.payload.club ? ` · ${item.payload.club}` : ''} · ${item.payload.role}`, labelFor(metric)]
                  }} />
                  <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: 11 }} />
                  {scatterSeries.map((series) => <Scatter key={series.role} name={series.role} data={series.data} fill={series.color} fillOpacity={0.68} shape="circle" isAnimationActive={false} />)}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </>}
          <p className="mt-2 text-xs text-muted">{logX || logY ? 'La valeur de marché est affichée en échelle logarithmique; les valeurs nulles ou négatives ne figurent pas sur cet axe.' : ''} « Sous la tendance » compare uniquement aux joueurs présents dans cette vue; ce n’est pas une estimation de juste valeur ni une recommandation de transfert. Le classement par rôle aide à repérer les groupes confondants.</p>
        </>
      )}

      <p className="mt-4 rounded-lg border-l-2 border-accent bg-raised/35 px-4 py-3 text-sm" aria-live="polite"><span className="font-semibold">Résultat · </span>{view === 'ranking' ? ranking.leader ? `${ranking.leader.name} est en tête sur ${labelFor(rankingMeasure)} (${formatNumber(ranking.leader.value)}) dans la cohorte filtrée.${ranking.runnerUp ? ` Écart avec ${ranking.runnerUp.name} : ${formatNumber(ranking.gap)}.` : ''}` : 'Aucun joueur ne peut être classé.' : view === 'comparison' ? grouped.insight : view === 'profile' ? profile.name ? `${profile.name} présente un profil relatif${profile.role ? ` au rôle ${profile.role}` : ' à la cohorte'}. Les axes sont des percentiles, pas une note globale.` : 'Aucun profil joueur exploitable.' : `${relationship.direction}${relationship.r === null ? '' : ` (r = ${relationship.r.toFixed(2)}, n = ${points.length})`}. Une association ne montre pas une cause.`}</p>
      <p className="mt-2 text-xs text-muted">Les classements dépendent du rôle, des minutes et du championnat. Les valeurs manquantes sont ignorées. Aucun score global n’est inventé.</p>
    </section>
  )
}

function InsightCard({ label, value, detail, accent = false }: { label: string; value: string; detail: string; accent?: boolean }) {
  return <div className={`rounded-xl border px-4 py-3 ${accent ? 'border-accent/40 bg-accent/10' : 'border-line/10 bg-raised/20'}`}><p className="text-xs text-muted">{label}</p><p className="mt-1 break-words font-display text-xl font-bold">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></div>
}

function Select({ label, value, onChange, items }: { label: string; value: string; onChange: (value: string) => void; items: string[] }) {
  return <label className="text-xs text-muted">{label}<select className="sh-input mt-1" value={value} onChange={(event) => onChange(event.target.value)}>{items.map((item) => <option key={item} value={item}>{labelFor(item)}</option>)}</select></label>
}
