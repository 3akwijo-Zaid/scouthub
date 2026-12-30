import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { MetricRadar, type RadarSeries } from '@/features/compare/MetricRadar'
import { METRICS as PLAYER_METRICS, type MetricKey as PlayerMetricKey } from '@/features/players/stats'
import { num } from '@/lib/format'
import { remember } from '@/lib/recent'
import { Button, EmptyState, ErrorState, LoadingRows, PageHeader, Section, Segmented, cx, showToast } from '@/ui'
import { errorMessage, twinsForPlayer, twinsForProfile } from './api'
import { downloadBlob, twinCardBlob } from './cardImage'
import { FiltersBar } from './components/FiltersBar'
import { MirrorCard } from './components/MirrorCard'
import { ScoutedForm } from './components/ScoutedForm'
import { TwinList } from './components/TwinList'
import type { ScoutedProfile, TwinFilters, TwinMatch, TwinResponse } from './types'

type Mode = 'player' | 'scouted'

const NO_FILTERS: TwinFilters = { excludeOwnClub: false }

/**
 * Statistical twin: players with the same per-90 profile as a target.
 * Target = a player of the base (?player=id, also usable as a link from a player page)
 * or a scouted player typed in by hand.
 */
export function TwinsPage() {
  const [params, setParams] = useSearchParams()
  const playerId = Number(params.get('player')) || undefined
  const [mode, setMode] = useState<Mode>('player')
  const [profile, setProfile] = useState<ScoutedProfile | null>(null)
  const [filters, setFilters] = useState<TwinFilters>(() => ({
    position: params.get('position') || undefined,
    maxAge: Number(params.get('maxAge')) || undefined,
    maxValue: Number(params.get('maxValue')) || undefined,
    excludeOwnClub: params.get('excludeOwnClub') === '1',
  }))
  const [result, setResult] = useState<TwinResponse | null>(null)
  const [selected, setSelected] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const ticket = useRef(0)
  const wanted = useRef(Number(params.get('twin')) || undefined)

  const run = useCallback((request: () => Promise<TwinResponse>) => {
    const t = ++ticket.current
    setLoading(true)
    setError(null)
    request()
      .then((r) => {
        if (t !== ticket.current) return
        setResult(r)
        // ?twin= opens on one face-to-face (link from a mission)
        setSelected(Math.max(0, r.twins.findIndex((t) => t.player.id === wanted.current)))
      })
      .catch((e) => {
        if (t !== ticket.current) return
        setResult(null)
        setError(errorMessage(e))
      })
      .finally(() => t === ticket.current && setLoading(false))
  }, [])

  useEffect(() => {
    if (mode === 'player' && playerId) run(() => twinsForPlayer(playerId, filters))
    else if (mode === 'scouted' && profile) run(() => twinsForProfile(profile, filters))
  }, [mode, playerId, profile, filters, run])

  const switchMode = (next: Mode) => {
    if (next === mode) return
    ticket.current++
    setMode(next)
    setResult(null)
    setError(null)
    setLoading(false)
  }

  const select = (index: number) => {
    setSelected(index)
    const twinId = result?.twins[index]?.player.id
    if (mode === 'player' && playerId) {
      const next: Record<string, string> = { player: String(playerId) }
      if (twinId) next.twin = String(twinId)
      if (filters.position) next.position = filters.position
      if (filters.maxAge) next.maxAge = String(filters.maxAge)
      if (filters.maxValue) next.maxValue = String(filters.maxValue)
      if (filters.excludeOwnClub) next.excludeOwnClub = '1'
      setParams(next, { replace: true })
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const share = async () => {
    if (!result || !match) return
    const q = new URLSearchParams()
    if (mode === 'player' && playerId) q.set('player', String(playerId))
    if (match.player.id) q.set('twin', String(match.player.id))
    if (filters.position) q.set('position', filters.position)
    if (filters.maxAge) q.set('maxAge', String(filters.maxAge))
    if (filters.maxValue) q.set('maxValue', String(filters.maxValue))
    if (filters.excludeOwnClub) q.set('excludeOwnClub', '1')
    const url = `${window.location.origin}/twins?${q}`
    try { await navigator.clipboard.writeText(url); showToast('Lien du Statistical Twin copié.') }
    catch { showToast('Copie impossible : sélectionnez l’adresse de la page.'); }
  }

  useEffect(() => {
    if (mode === 'player' && result?.target.id) {
      remember({ kind: 'twins', to: `/twins?player=${result.target.id}`, label: result.target.name, detail: 'Statistical Twin' })
    }
  }, [mode, result])

  const download = async () => {
    if (!result) return
    const match = result.twins[selected]
    setDownloading(true)
    try {
      const blob = await twinCardBlob(result.target, match, result.peers)
      downloadBlob(blob, `statistical-twin-${slug(result.target.name)}-${slug(match.player.name)}.png`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'L’image n’a pas pu être créée.')
    } finally {
      setDownloading(false)
    }
  }

  const match = result?.twins[selected]

  return (
    <>
      <PageHeader title="Statistical Twin"
        lead="Partez d’un joueur : nous cherchons celui qui fait le même métier, avec les mêmes forces. Aussi pour un joueur que vous avez observé et qui n’est pas dans la base." />

      <div className="rounded-panel bg-mist p-5 sm:p-6">
        <Segmented label="Point de départ" value={mode} onChange={switchMode} options={[
          { value: 'player', label: 'Un joueur de la base' },
          { value: 'scouted', label: 'Un joueur observé' },
        ]} />
        <div className="mt-5">
          {mode === 'player'
            ? <div className="max-w-md"><PlayerSearch label="Joueur de départ" value={result?.target.name ?? ''} onPick={(p) => setParams({ player: String(p.id) })} /></div>
            : <ScoutedForm loading={loading} onSubmit={setProfile} />}
        </div>
        <div className="mt-6"><FiltersBar value={filters} onChange={setFilters} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Filtres rapides">
          <span className="text-note text-muted">Raccourcis :</span>
          {[
            { label: 'Moins de 23 ans · ≤ 20 M€', f: { ...filters, maxAge: 23, maxValue: 20_000_000 } },
            { label: 'Moins de 25 ans · ≤ 40 M€', f: { ...filters, maxAge: 25, maxValue: 40_000_000 } },
            { label: 'Sans limite d’âge ni de budget', f: { ...filters, maxAge: undefined, maxValue: undefined } },
          ].map((p) => (
            <button key={p.label} type="button" onClick={() => setFilters(p.f)}
              className="rounded-full bg-bg px-3 py-1 text-note font-semibold hover:bg-raised">{p.label}</button>
          ))}
        </div>
      </div>

      <div className="mt-8" aria-live="polite" aria-busy={loading}>
        {error && <ErrorState>{error}</ErrorState>}

        {!error && !result && !loading && (
          <EmptyState title={mode === 'player' ? 'Choisissez un joueur de départ' : 'Décrivez le joueur observé'}>
            {mode === 'player' ? 'Tapez son nom ci-dessus, ou ouvrez cette page depuis sa fiche.' : 'Saisissez au moins trois statistiques, puis lancez la recherche.'}
          </EmptyState>
        )}

        {loading && !result && <LoadingRows rows={4} className="h-16" label="Comparaison des profils" />}

        {result && match && (
          <div className={cx('grid gap-10 transition-opacity', loading && 'opacity-60')}>
            <MirrorCard result={result} match={match} onDownload={download} downloading={downloading} onShare={() => void share()} />
            <TwinRadar result={result} match={match} />
            <Section id="similaires" title={`Les ${result.twins.length} profils les plus proches`}
              note={`Sur ${num(result.candidates)} joueurs de son poste ou d’un poste voisin, avec au moins dix matchs complets.`}>
              <TwinList twins={result.twins} selected={selected} onSelect={select} />
            </Section>
          </div>
        )}

        {result && !match && !error && (
          <EmptyState title={result.setAside > 0 ? `Personne ne fait ce que fait ${result.target.name}` : 'Personne ne passe ces filtres'} action={<Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>Effacer les filtres</Button>}>
            {result.setAside > 0 && `${num(result.setAside)} joueurs passent ces filtres, mais aucun n’atteint la moitié de ses chiffres là où il est fort. `}Augmentez le budget ou l’âge, ou cherchez à tous les postes.
          </EmptyState>
        )}
      </div>
    </>
  )
}


function TwinRadar({ result, match }: { result: TwinResponse; match: TwinMatch }) {
  const rows = match.breakdown
  const empty = Object.fromEntries(PLAYER_METRICS.map((m) => [m.key, null])) as Record<PlayerMetricKey, number | null>
  const valuesFor = (which: 'target' | 'twin'): Record<PlayerMetricKey, number | null> => {
    const row = { ...empty }
    for (const r of rows) row[r.key as PlayerMetricKey] = which === 'target' ? r.targetPercentile : r.twinPercentile
    return row
  }
  const series: RadarSeries[] = [
    { id: 'target', name: result.target.name, color: '#8fb0f5', values: valuesFor('target') },
    { id: 'twin', name: match.player.name, color: '#22c55e', values: valuesFor('twin') },
  ]
  return (
    <Section id="radar" title="Les deux profils en percentiles"
      note={`Chaque axe va de 1 à 100 : le rang parmi les ${result.peers}. Plus les deux surfaces se recouvrent, plus les joueurs se ressemblent.`}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-center">
        <div className="rounded-panel bg-mist p-2 sm:p-4">
          <MetricRadar series={series} metrics={PLAYER_METRICS} height={360} />
        </div>
        <div className="grid gap-3">
          {match.breakdown.map((b) => (
            <div key={b.key} className="rounded-xl bg-mist p-3">
              <p className="flex items-baseline justify-between gap-2 font-semibold">
                <span>{b.label}</span>
                <span className="text-note font-normal text-muted">écart {Math.abs(b.targetPercentile - b.twinPercentile)} pts</span>
              </p>
              <p className="mt-1 text-note text-muted">{result.target.name} : {b.targetPercentile}<sup>e</sup> · {match.player.name} : {b.twinPercentile}<sup>e</sup>{b.lost > 0 && <> · coûte {b.lost} pts au score</>}</p>
            </div>
          ))}
        </div>
      </div>
    </Section>
  )
}

function slug(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
