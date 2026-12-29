import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { spotFor } from '@/features/players/roles'
import { inline, leagueLabel, num, plural, positionsLabel, roleLabel } from '@/lib/format'
import { EmptyState, Segmented, Select, cx } from '@/ui'
import { AXIS, GRID, SERIES, SHAPES, TOOLTIP } from '../chartStyle'
import { formatNumber, toNumber } from '../chartData'
import type { ColumnInfo, Row } from '../types'

type View = 'ranking' | 'comparison' | 'profile' | 'relationship'
type Aggregate = 'median' | 'count'

const FIELD_LABELS: Record<string, string> = {
  age: 'Âge', assists: 'Passes décisives', assists_p90: 'Passes décisives par 90 min', birth_date: 'Date de naissance',
  contract_expiration: 'Fin de contrat', current_club: 'Club actuel', current_league: 'Championnat actuel',
  dribbles_p90: 'Dribbles réussis par 90 min', height_cm: 'Taille (cm)', nationality: 'Nationalité',
  exposure_eligible: 'Au moins 450 min', foot: 'Pied préféré', goals: 'Buts', goals_p90: 'Buts par 90 min',
  interceptions: 'Interceptions', interceptions_p90: 'Interceptions par 90 min', leagues: 'Championnats',
  league: 'Championnat', market_value_eur: 'Valeur de marché (€)',
  minutes: 'Minutes jouées', position: 'Poste', positions: 'Postes', prog_carries_p90: 'Conduites progressives par 90 min',
  prog_passes_p90: 'Passes progressives par 90 min', progressive_carries: 'Conduites progressives',
  progressive_passes: 'Passes progressives', season: 'Saison', sub_position: 'Rôle détaillé',
  successful_dribbles: 'Dribbles réussis', tackles: 'Tacles', tackles_p90: 'Tacles par 90 min',
  xg: 'xG', xg_p90: 'xG par 90 min',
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

const compactMoney = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 })

/** Roles, positions and league codes in French; anything else as written in the file. */
const show = (value: string) => leagueLabel(roleLabel(value))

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
  const [profiled, setProfiled] = useState<number | null>(null)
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
    return { result, leader, runnerUp }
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
    return { result, leader, low,
      domainMin, domainMax, domainWidth }
  }, [filtered, group, measure, aggregate])

  const points = useMemo(() => filtered.flatMap((row, index) => {
    const rawX = toNumber(row[xMetric]), rawY = toNumber(row[yMetric])
    if (rawX === null || rawY === null || (logX && rawX <= 0) || (logY && rawY <= 0)) return []
    const x = logX ? Math.log10(rawX) : rawX
    const y = logY ? Math.log10(rawY) : rawY
    const role = String(row.sub_position ?? row.position ?? row.positions ?? 'Rôle non renseigné').trim() || 'Rôle non renseigné'
    const line = spotFor(role)?.line ?? (row.position ? String(row.position) : role)
    return [{ x, y, rawX, rawY, name: playerName(row, index), role, line, club: row.club ? String(row.club) : row.current_club ? String(row.current_club) : '' }]
  }), [filtered, xMetric, yMetric, logX, logY])

  // four lines of play at most: more colours could not be told apart
  const scatterSeries = useMemo(() => {
    const names = [...new Set(points.map((p) => p.line))].sort((a, b) => points.filter((p) => p.line === b).length - points.filter((p) => p.line === a).length)
    const kept = names.length > SERIES.length ? names.slice(0, SERIES.length - 1) : names
    const series = kept.map((line, i) => ({ name: positionsLabel(line), data: points.filter((p) => p.line === line), color: SERIES[i], shape: SHAPES[i] }))
    const rest = points.filter((p) => !kept.includes(p.line))
    return rest.length ? [...series, { name: 'Autres', data: rest, color: SERIES[SERIES.length - 1], shape: SHAPES[SERIES.length - 1] }] : series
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
    const direction = r === null ? 'pas de lien mesurable' : Math.abs(r) < 0.3 ? 'peu de lien' : Math.abs(r) < 0.6 ? 'un lien modéré' : 'un lien fort'
    const slope = dx ? numerator / dx : 0
    const intercept = my - slope * mx
    const standout = r === null ? null : points.map((point) => ({ ...point, residual: point.y - (slope * point.x + intercept) })).sort((a, b) => a.residual - b.residual)[0] ?? null
    const sortedX = points.map((point) => point.x).sort((a, b) => a - b)
    const sortedY = points.map((point) => point.y).sort((a, b) => a - b)
    return { r, direction, standout, xMedian: quantile(sortedX, 0.5), yMedian: quantile(sortedY, 0.5) }
  }, [points])

  const profile = useMemo(() => {
    const chosen = ranking.result.find((r) => r.index === profiled) ?? ranking.leader
    const row = chosen && filtered[chosen.index]
    if (!chosen || !row) return { index: -1, name: null, role: null, data: [], peerCount: 0 }
    const roleOf = (row: Row) => String(row.sub_position ?? row.position ?? row.positions ?? '').trim()
    const role = roleOf(row)
    const peers = role ? filtered.filter((r) => roleOf(r) === role) : filtered
    const metrics = [
      ['goals_p90', 'Buts'], ['assists_p90', 'Passes décisives'], ['prog_passes_p90', 'Passes progressives'],
      ['dribbles_p90', 'Dribbles réussis'], ['tackles_p90', 'Tacles'], ['interceptions_p90', 'Interceptions'],
    ] as const
    const data = metrics.flatMap(([key, label]) => {
      const value = toNumber(row[key])
      if (value === null) return []
      const peerValues = peers.map((r) => toNumber(r[key])).filter((item): item is number => item !== null)
      if (peerValues.length < 2) return []
      const below = peerValues.filter((item) => item < value).length
      const tied = peerValues.filter((item) => item === value).length
      const percentile = Math.round(((below + (tied + 1) / 2) / (peerValues.length + 1)) * 100)
      return [{ metric: label, percentile: Math.max(1, Math.min(99, percentile)), value }]
    })
    return { index: chosen.index, name: chosen.name, role: role || null, data, peerCount: peers.length }
  }, [filtered, ranking, profiled])

  if (!numeric.length) {
    return <EmptyState title="Rien à calculer dans ce fichier">Il ne contient aucune colonne de nombres. Vous pouvez parcourir ses lignes dans l’onglet Lignes.</EmptyState>
  }

  const names = (columns: ColumnInfo[]) => columns.map((c) => <option key={c.name} value={c.name}>{labelFor(c.name)}</option>)
  const measured = inline(labelFor(rankingMeasure))
  const amount = (value: number, metric: string) => (metric.toLowerCase() === 'market_value_eur' ? compactMoney.format(value) : /_p90$/i.test(metric) ? num(value, 2) : formatNumber(value))

  const finding = view === 'ranking'
    ? (ranking.leader ? `${ranking.leader.name} est premier en ${measured}` : 'Aucun joueur à classer')
    : view === 'comparison'
      ? (grouped.leader ? (aggregate === 'count'
        ? `${show(grouped.leader.name)} est le groupe le plus nombreux`
        : `${show(grouped.leader.name)} a la médiane la plus haute en ${inline(labelFor(measure))}`) : 'Aucun groupe assez grand')
      : view === 'profile'
        ? (profile.name ? `Profil de ${profile.name}` : 'Aucun profil à afficher')
        : `${labelFor(xMetric)} et ${inline(labelFor(yMetric))} : ${relationship.direction}`

  return (
    <div>
      <Segmented label="Type d’analyse" value={view} onChange={setView} options={[
        { value: 'ranking', label: 'Classer les joueurs' },
        { value: 'comparison', label: 'Comparer les groupes' },
        { value: 'profile', label: 'Lire un profil' },
        { value: 'relationship', label: 'Relier deux mesures' },
      ]} />

      <div className="mt-5 flex flex-wrap items-end gap-4">
        {(view === 'ranking' || view === 'profile') && (
          <>
            <Segmented label="Aptitude" showLabel value={rankingPreset} onChange={(key) => {
              setRankingPreset(key)
              const metric = RANKING_PRESETS.find((r) => r.key === key)?.metrics.map((m) => numeric.find((c) => c.name.toLowerCase() === m)?.name).find(Boolean)
              if (metric) setRankingMeasure(metric)
            }} options={RANKING_PRESETS.filter((r) => r.metrics.some((m) => numeric.some((c) => c.name.toLowerCase() === m))).map((r) => ({ value: r.key as string, label: r.label }))} />
            <Select label="Mesure" className="w-full sm:w-64" value={rankingMeasure} onChange={(value) => {
              setRankingMeasure(value)
              setRankingPreset(RANKING_PRESETS.find((r) => r.metrics.some((m) => m === value.toLowerCase()))?.key ?? '')
            }}>{names(numeric)}</Select>
          </>
        )}
        {view === 'profile' && ranking.result.length > 0 && (
          <Select label="Joueur, parmi les dix premiers" className="w-full sm:w-64" value={profile.index} onChange={(v) => setProfiled(Number(v))}>
            {ranking.result.map((r) => <option key={r.index} value={r.index}>{r.name}</option>)}
          </Select>
        )}
        {view === 'comparison' && (
          <>
            <Select label="Groupes" className="w-full sm:w-52" value={group} onChange={setGroup}>{names(categorical)}</Select>
            <Select label="Calcul" className="w-full sm:w-52" value={aggregate} onChange={(v) => setAggregate(v as Aggregate)}>
              <option value="median">Valeur médiane</option>
              <option value="count">Nombre de joueurs</option>
            </Select>
            {aggregate === 'median' && <Select label="Mesure" className="w-full sm:w-64" value={measure} onChange={setMeasure}>{names(numeric)}</Select>}
          </>
        )}
        {view === 'relationship' && (
          <>
            <Select label="Axe horizontal" className="w-full sm:w-64" value={xMetric} onChange={setXMetric}>{names(numeric)}</Select>
            <Select label="Axe vertical" className="w-full sm:w-64" value={yMetric} onChange={setYMetric}>{names(numeric)}</Select>
          </>
        )}
      </div>

      <details className="mt-4 rounded-panel bg-mist px-4 py-3">
        <summary className="cursor-pointer rounded font-medium">
          Joueurs pris en compte : {num(filtered.length)} sur {num(totalRows)}
          {thresholdColumn && minimumValue !== '' && `, ${inline(labelFor(thresholdColumn))} à partir de ${minimumValue}`}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Select label="Garder une catégorie" value={filterColumn} onChange={(v) => { setFilterColumn(v); setFilterValue('') }}>
            <option value="">Toutes</option>{names(categorical)}
          </Select>
          {filterColumn && (
            <Select label={labelFor(filterColumn)} value={filterValue} onChange={setFilterValue}>
              <option value="">Toutes les valeurs</option>{filterOptions.map((v) => <option key={v} value={v}>{show(v)}</option>)}
            </Select>
          )}
          <Select label="Exiger un minimum de" value={thresholdColumn} onChange={(v) => { setThresholdColumn(v); setMinimumValue('') }}>
            <option value="">Aucun minimum</option>{names(numeric)}
          </Select>
          {thresholdColumn && <label className="grid gap-1.5"><span className="sh-label">Minimum</span><input className="sh-input" type="number" value={minimumValue} onChange={(e) => setMinimumValue(e.target.value)} /></label>}
        </div>
        {!complete && <p className="mt-3 text-note text-muted">Fichier très long : l’analyse porte sur les {num(rows.length)} premières lignes.</p>}
      </details>

      <h2 className="mt-9 text-section" aria-live="polite">{finding}</h2>

      {view === 'ranking' && (ranking.result.length === 0 ? <Nothing>Personne n’a de valeur pour cette mesure avec ces filtres.</Nothing> : (
        <ol className="mt-4 grid gap-1">
          {ranking.result.map((r, i) => (
            <li key={r.index} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-1.5 sm:grid-cols-[1.5rem_16rem_minmax(0,1fr)_4.5rem]">
              <span className="text-right text-muted">{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block truncate text-note text-muted">{[show(r.position), r.club, r.minutes == null ? '' : `${num(r.minutes)} min`].filter(Boolean).join(', ')}</span>
              </span>
              <span className="order-last col-span-3 h-3 bg-raised sm:order-none sm:col-span-1" aria-hidden="true">
                <span className={cx('block h-full', i === 0 ? 'bg-claret' : 'bg-blue')} style={{ width: `${Math.max(1, (r.value / (ranking.leader?.value || 1)) * 100)}%` }} />
              </span>
              <span className="text-right font-semibold">{amount(r.value, rankingMeasure)}</span>
            </li>
          ))}
        </ol>
      ))}

      {view === 'comparison' && (grouped.result.length === 0
        ? <Nothing>{categorical.length ? 'Il faut au moins 8 joueurs par groupe pour comparer des médianes.' : 'Ce fichier n’a pas de colonne qui permette de former des groupes.'}</Nothing> : (
          <>
            <ul className="mt-4 grid gap-2.5">
              {grouped.result.map((g) => {
                const at = (v: number) => ((v - grouped.domainMin) / grouped.domainWidth) * 100
                return (
                  <li key={g.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_minmax(0,1fr)_8rem]">
                    <span className="truncate font-medium">{show(g.name)}</span>
                    <span className="relative order-last col-span-2 h-7 bg-mist sm:order-none sm:col-span-1" aria-hidden="true">
                      {aggregate === 'count' ? <span className="absolute inset-y-1.5 left-0 bg-blue" style={{ width: `${(g.value / grouped.domainMax) * 100}%` }} /> : (
                        <>
                          <span className="absolute top-1/2 h-px bg-blue" style={{ left: `${at(g.p10)}%`, width: `${Math.max(at(g.p90) - at(g.p10), 1)}%` }} />
                          <span className="absolute inset-y-1.5 bg-sky" style={{ left: `${at(g.q1)}%`, width: `${Math.max(at(g.q3) - at(g.q1), 0.8)}%` }} />
                          <span className="absolute inset-y-0.5 w-1 -translate-x-1/2 bg-claret" style={{ left: `${at(g.value)}%` }} />
                        </>
                      )}
                    </span>
                    <span className="text-right"><strong className="font-semibold">{aggregate === 'count' ? num(g.value) : amount(g.value, measure)}</strong>{aggregate === 'median' && <span className="ml-2 text-note text-muted">{plural(g.n, 'joueur')}</span>}</span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 max-w-[72ch] text-note text-muted">
              {aggregate === 'median' && 'Trait bordeaux : médiane. Bande bleue : la moitié centrale des joueurs. Ligne fine : 80 % des joueurs. Groupes de moins de 8 joueurs exclus. '}
              {positionGroup && 'Un joueur à plusieurs postes compte dans chacun.'}
            </p>
          </>
        ))}

      {view === 'profile' && (profile.data.length === 0
        ? <Nothing>{profile.role ? `Il n’y a pas assez de joueurs au poste « ${inline(show(profile.role))} » pour comparer.` : 'Ce fichier n’a pas les statistiques par 90 minutes nécessaires.'}</Nothing> : (
          <>
            <p className="mt-1 text-note text-muted">Comparé à {plural(profile.peerCount, 'joueur')}{profile.role ? ` au poste « ${inline(show(profile.role))} »` : ''}.</p>
            <ul className="mt-4 grid max-w-3xl gap-3">
              {profile.data.map((d) => (
                <li key={d.metric} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_minmax(0,1fr)_9rem]">
                  <span className="font-medium">{d.metric}</span>
                  <span className="relative order-last col-span-2 h-3 bg-raised sm:order-none sm:col-span-1" aria-hidden="true">
                    <span className="block h-full bg-claret" style={{ width: `${d.percentile}%` }} />
                    <span className="absolute -inset-y-1 left-1/2 border-l border-dashed border-fg/60" />
                  </span>
                  <span className="text-right"><strong className="font-semibold">{num(d.value, 2)}</strong><span className="ml-2 text-note text-muted">devant {d.percentile} %</span></span>
                </li>
              ))}
            </ul>
          </>
        ))}

      {view === 'relationship' && (points.length < 2
        ? <Nothing>Il faut au moins deux joueurs avec les deux mesures. Vérifiez les colonnes et les filtres.</Nothing> : (
          <>
            <p className="mt-1 max-w-[72ch] text-note text-muted">
              {plural(points.length, 'joueur')}{relationship.r !== null && `, corrélation de ${num(relationship.r, 2)}`}. Deux mesures liées ne veut pas dire que l’une cause l’autre.
              {relationship.standout && ` Le plus loin sous la tendance : ${relationship.standout.name}${relationship.standout.club ? ` (${relationship.standout.club})` : ''}.`}
            </p>
            <div className="mt-4 h-[26rem] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                <ScatterChart margin={{ top: 8, right: 16, bottom: 24, left: 4 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis type="number" dataKey="x" name={labelFor(xMetric)} {...AXIS} domain={xLogScale?.domain} ticks={xLogScale?.ticks} tickFormatter={(v: number) => axisLabel(v, logX)}
                    label={{ value: labelFor(xMetric), position: 'insideBottom', offset: -14, fill: '#61545c', fontSize: 12 }} />
                  <YAxis type="number" dataKey="y" name={labelFor(yMetric)} {...AXIS} width={72} domain={yLogScale?.domain} ticks={yLogScale?.ticks} tickFormatter={(v: number) => axisLabel(v, logY)} />
                  {relationship.xMedian !== null && <ReferenceLine x={relationship.xMedian} stroke="#61545c" strokeDasharray="4 4" />}
                  {relationship.yMedian !== null && <ReferenceLine y={relationship.yMedian} stroke="#61545c" strokeDasharray="4 4" />}
                  <Tooltip cursor={TOOLTIP.cursor} content={({ payload }) => {
                    const p = payload?.[0]?.payload as (typeof points)[number] | undefined
                    return p ? (
                      <div className="rounded-control border border-line/35 bg-surface px-3 py-2 text-note">
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-muted">{[show(p.role), p.club].filter(Boolean).join(', ')}</p>
                        <p>{labelFor(xMetric)} : {amount(p.rawX, xMetric)}</p>
                        <p>{labelFor(yMetric)} : {amount(p.rawY, yMetric)}</p>
                      </div>
                    ) : null
                  }} />
                  <Legend verticalAlign="top" align="left" height={34} wrapperStyle={{ fontSize: 13 }} formatter={(v: string) => <span className="text-fg">{v}</span>} />
                  {scatterSeries.map((s) => <Scatter key={s.name} name={s.name} data={s.data} fill={s.color} fillOpacity={0.6} shape={s.shape} legendType={s.shape} isAnimationActive={false} />)}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-note text-muted">Pointillés : médianes.{(logX || logY) && ' La valeur est sur une échelle où chaque graduation multiplie par dix.'}</p>
          </>
        ))}
    </div>
  )
}

function Nothing({ children }: { children: string }) {
  return <p className="mt-3 text-muted">{children}</p>
}
