import { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Scatter,
  ScatterChart, Tooltip, XAxis, YAxis, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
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

function playerName(row: Row, index: number): string {
  const key = ['name', 'player_name', 'full_name', 'player'].find((candidate) => String(row[candidate] ?? '').trim())
  return key ? String(row[key]) : `Joueur ${index + 1}`
}

const COLORS = ['#42d392', '#82b7ff', '#e9b44c', '#e1786a', '#b59af4']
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
  const defaultGroup = ['sub_position', 'position', 'league', 'current_league', 'season', 'leagues', 'positions']
    .map((preferred) => categorical.find((c) => c.name.toLowerCase() === preferred))
    .find((column) => column && rows.slice(0, 50).every((row) => !String(row[column.name] ?? '').includes(';')))
    ?.name
    ?? categorical[0]?.name ?? ''
  const defaultRelationshipX = numeric.find((column) => column.name.toLowerCase() === 'goals_p90')?.name ?? numeric[0]?.name ?? ''
  const defaultRelationshipY = numeric.find((column) => column.name.toLowerCase() === 'market_value_eur')?.name ?? numeric[1]?.name ?? numeric[0]?.name ?? ''

  const [view, setView] = useState<View>('ranking')
  const [measure, setMeasure] = useState(defaultMeasure)
  const [rankingMeasure, setRankingMeasure] = useState(defaultMeasure)
  const [rankingPreset, setRankingPreset] = useState<typeof RANKING_PRESETS[number]['key']>('finishing')
  const [xMetric, setXMetric] = useState(defaultRelationshipX)
  const [yMetric, setYMetric] = useState(defaultRelationshipY)
  const [group, setGroup] = useState(defaultGroup)
  const [aggregate, setAggregate] = useState<Aggregate>('median')
  const [filterColumn, setFilterColumn] = useState('')
  const [filterValue, setFilterValue] = useState('')
  const [thresholdColumn, setThresholdColumn] = useState(numeric.some((c) => c.name.toLowerCase() === 'minutes') ? 'minutes' : '')
  const [minimumValue, setMinimumValue] = useState(numeric.some((c) => c.name.toLowerCase() === 'minutes') ? '450' : '')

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
      const name = String(row[group] ?? '').trim()
      const value = aggregate === 'count' ? 1 : toNumber(row[measure])
      if (!name || value === null) continue
      map.set(name, [...(map.get(name) ?? []), value])
    }
    const result = [...map].map(([name, list]) => {
      const sorted = [...list].sort((a, b) => a - b)
      const middle = Math.floor(sorted.length / 2)
      const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
      const q1 = quantile(sorted, 0.25), q3 = quantile(sorted, 0.75)
      return { name, value: aggregate === 'count' ? list.length : median, n: list.length, q1, q3 }
    }).sort((a, b) => b.value - a.value).slice(0, 16)
    const leader = result[0], low = result[result.length - 1]
    return { result, leader, low, gap: leader && low ? leader.value - low.value : 0,
      insight: leader ? `${leader.name} est le groupe en tête (${formatNumber(leader.value)} ; n=${leader.n}).${low && low.name !== leader.name ? ` ${low.name} est le plus bas (${formatNumber(low.value)} ; n=${low.n}).` : ''}` : 'Aucun groupe exploitable.' }
  }, [filtered, group, measure, aggregate])

  const points = useMemo(() => filtered.flatMap((row, index) => {
    const x = toNumber(row[xMetric]), y = toNumber(row[yMetric])
    return x === null || y === null ? [] : [{ x, y, name: playerName(row, index), club: row.club ? String(row.club) : row.current_club ? String(row.current_club) : '' }]
  }), [filtered, xMetric, yMetric])

  const relationship = useMemo(() => {
    if (points.length < 2) return { r: null, direction: 'Données insuffisantes', standout: null }
    const mx = points.reduce((sum, point) => sum + point.x, 0) / points.length
    const my = points.reduce((sum, point) => sum + point.y, 0) / points.length
    const numerator = points.reduce((sum, point) => sum + (point.x - mx) * (point.y - my), 0)
    const dx = points.reduce((sum, point) => sum + (point.x - mx) ** 2, 0)
    const dy = points.reduce((sum, point) => sum + (point.y - my) ** 2, 0)
    const r = dx && dy ? numerator / Math.sqrt(dx * dy) : null
    const direction = r === null ? 'Corrélation indéfinie' : Math.abs(r) < 0.3 ? 'Association faible' : Math.abs(r) < 0.6 ? 'Association modérée' : 'Association forte'
    const slope = dx ? numerator / dx : 0
    const intercept = my - slope * mx
    const standout = points.map((point) => ({ ...point, residual: point.y - (slope * point.x + intercept) })).sort((a, b) => a.residual - b.residual)[0] ?? null
    return { r, direction, standout }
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
        <div><p className="sh-label">Atelier d’analyse</p><h2 className="mt-1 text-2xl font-bold">Explorer cette cohorte</h2><p className="mt-1 max-w-2xl text-sm text-muted">Classez les joueurs, puis comparez les distributions et les relations entre aptitudes.</p></div>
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
          <div className="sm:col-span-2 xl:col-span-4"><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{RANKING_PRESETS.map((preset) => { const available = preset.metrics.filter((name) => numeric.some((column) => column.name.toLowerCase() === name)); return <button key={preset.key} type="button" disabled={!available.length} onClick={() => { setRankingPreset(preset.key); const match = available[0]; if (match) setRankingMeasure(numeric.find((column) => column.name.toLowerCase() === match)?.name ?? rankingMeasure) }} aria-pressed={rankingPreset === preset.key} className={`rounded-lg border p-3 text-left ${rankingPreset === preset.key ? 'border-accent/50 bg-accent/10' : 'border-line/10 bg-raised/20'} disabled:opacity-40`}><span className="block text-sm font-semibold">{preset.label}</span><span className="mt-1 block text-xs text-muted">{preset.description}</span></button> })}</div><div className="mt-3 max-w-sm"><Select label="Aptitude à classer" value={rankingMeasure} onChange={setRankingMeasure} items={numeric.map((column) => column.name)} /></div></div>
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
        !categorical.length ? <p className="mt-6 text-muted">Ce fichier ne contient pas de catégorie.</p> : <><div className="mt-4 grid gap-3 sm:grid-cols-3"><InsightCard label="Groupe en tête" value={grouped.leader?.name ?? '—'} detail={grouped.leader ? `${formatNumber(grouped.leader.value)} · n=${grouped.leader.n}` : '—'} accent /><InsightCard label="Groupe le plus bas" value={grouped.low?.name ?? '—'} detail={grouped.low ? `${formatNumber(grouped.low.value)} · n=${grouped.low.n}` : '—'} /><InsightCard label="Écart observé" value={formatNumber(grouped.gap)} detail={aggregate === 'median' ? labelFor(measure) : 'nombre de joueurs'} /></div><div className="mt-3 h-[360px]"><ResponsiveContainer><BarChart data={grouped.result} layout="vertical" margin={{ left: 8, right: 24 }}><CartesianGrid {...grid} horizontal={false} /><XAxis type="number" {...axis} /><YAxis type="category" dataKey="name" width={135} {...axis} /><Tooltip contentStyle={{ background: '#0b1120', border: '1px solid rgba(213,224,236,.2)', borderRadius: 10 }} formatter={(value: number, _name, item) => [`${formatNumber(value)} · n=${item.payload.n}`, aggregate === 'count' ? 'Joueurs' : labelFor(measure)]} /><Bar dataKey="value" fill={COLORS[0]} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div></>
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
        <><div className="mt-4 grid gap-3 sm:grid-cols-3"><InsightCard label="Coefficient r" value={relationship.r === null ? '—' : relationship.r.toFixed(2)} detail="corrélation linéaire" accent /><InsightCard label="Paires utilisées" value={points.length.toLocaleString('fr-FR')} detail="joueurs avec les deux valeurs" /><InsightCard label="Lecture" value={relationship.direction} detail="association, pas causalité" /><InsightCard label="Écart notable" value={relationship.standout?.name ?? '—'} detail={relationship.standout ? `Sous la tendance · ${relationship.standout.club || 'club inconnu'}` : 'Données insuffisantes'} /></div><div className="mt-3 h-72"><ResponsiveContainer><ScatterChart margin={{ top: 10, right: 18, bottom: 12, left: 2 }}><CartesianGrid {...grid} /><XAxis type="number" dataKey="x" name={labelFor(xMetric)} {...axis} /><YAxis type="number" dataKey="y" name={labelFor(yMetric)} {...axis} /><Tooltip contentStyle={{ background: '#0b1120', border: '1px solid rgba(213,224,236,.2)', borderRadius: 10 }} formatter={(value: number, name: string, item) => [`${formatNumber(value)} · ${item.payload.name}${item.payload.club ? ` · ${item.payload.club}` : ''}`, labelFor(name)]} /><Scatter data={points} fill={COLORS[1]} fillOpacity={0.65} /></ScatterChart></ResponsiveContainer></div></>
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
