import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Badge, Button, Spinner } from '@/ui'
import { galaxyErrorMessage, getGalaxy } from './api'
import { GalaxyControls, type GalaxyFilters } from './components/GalaxyControls'
import { GalaxyMap } from './components/GalaxyMap'
import { PlayerDetail } from './components/PlayerDetail'
import {
  clusterColor,
  clusterName,
  clusterSummary,
  formatCount,
  leagueLabel,
  MUTED_META,
  NOISE_META,
  positionLabel,
  subPositionLabel,
} from './format'
import type { GalaxyCluster, GalaxyPlayer, GalaxyResponse } from './types'
import './galaxy.css'

const EMPTY_FILTERS: GalaxyFilters = { position: '', league: '', cluster: null, query: '' }

/** Player Galaxy: UMAP + HDBSCAN similarity map, filters and focused player context. */
export function GalaxyPage() {
  const [data, setData] = useState<GalaxyResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [filters, setFilters] = useState<GalaxyFilters>(EMPTY_FILTERS)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [focusRequest, setFocusRequest] = useState<{ playerId: number; nonce: number } | null>(null)
  const detailRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    getGalaxy(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return
        setData(next)
        setSelectedId(null)
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        setError(galaxyErrorMessage(reason))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reload])

  const players = data?.players ?? []

  const baseFiltered = useMemo(() => players.filter((player) => (
    (!filters.position || player.position === filters.position)
    && (!filters.league || player.league === filters.league)
    && (filters.cluster === null || player.cluster === filters.cluster)
  )), [players, filters.position, filters.league, filters.cluster])

  const filtered = useMemo(() => {
    const query = filters.query.trim().toLowerCase()
    if (!query) return baseFiltered
    return baseFiltered.filter((player) => matchesQuery(player, query))
  }, [baseFiltered, filters.query])

  const searchMatches = useMemo(() => {
    const query = filters.query.trim().toLowerCase()
    if (query.length < 2) return []
    return baseFiltered
      .filter((player) => matchesQuery(player, query))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .slice(0, 6)
  }, [baseFiltered, filters.query])

  const selectedPlayer = useMemo(
    () => (selectedId == null ? null : players.find((player) => player.id === selectedId) ?? null),
    [players, selectedId],
  )
  const selectedCluster = filters.cluster === null
    ? null
    : data?.clusters.find((cluster) => cluster.id === filters.cluster) ?? null

  useEffect(() => {
    if (selectedId == null || !detailRef.current) return
    if (window.matchMedia('(max-width: 1279px)').matches) {
      detailRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedId])

  const patchFilters = (patch: Partial<GalaxyFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }))
    setSelectedId(null)
  }

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS)
    setSelectedId(null)
  }

  const pickPlayer = (player: GalaxyPlayer) => {
    setFilters((previous) => ({ ...previous, query: '' }))
    setSelectedId(player.id)
    setFocusRequest({ playerId: player.id, nonce: Date.now() })
  }

  const selectPlayer = (player: GalaxyPlayer | null) => {
    setSelectedId(player?.id ?? null)
  }

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sh-label text-info">Exploration · similarité statistique</p>
          <h1 className="mt-1 text-4xl font-bold">Player Galaxy</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
            Chaque point est un joueur de champ projeté selon ses statistiques par 90 minutes. Deux points proches
            ont un profil statistique proche : la carte sert à explorer des similarités, pas à classer les joueurs
            ni à prédire leur niveau ou leur valeur.
          </p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2">
            <Badge className="border-info/40 text-info">UMAP + HDBSCAN</Badge>
            <Badge>{data.modelVersion}</Badge>
            <Badge>{data.players.length} joueurs</Badge>
          </div>
        )}
      </header>

      {loading && !data && (
        <p className="flex items-center gap-3 py-10 text-muted" role="status">
          <Spinner className="h-5 w-5" /> Chargement de la projection Galaxy…
        </p>
      )}

      {error && !data && (
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>
              Réessayer
            </Button>
          </div>
        </Alert>
      )}

      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Repères de la projection">
            <StatCard value={formatCount(data.players.length)} label="Joueurs projetés" detail="joueurs de champ dans la carte" />
            <StatCard value={formatCount(data.clusters.length)} label="Groupes détectés" detail="zones denses repérées par HDBSCAN" />
            <StatCard value={formatCount(data.noiseCount)} label="Profils atypiques" detail="hors groupe dense, ni meilleurs ni moins bons" />
            <StatCard value={`${data.minMinutes} min`} label="Exposition minimale" detail="et 8 statistiques par 90 complètes" />
          </section>

          <GalaxyControls
            data={data}
            filters={filters}
            shownCount={filtered.length}
            searchMatches={searchMatches}
            onPatch={patchFilters}
            onReset={resetFilters}
            onPickPlayer={pickPlayer}
          />

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
            <div className="min-w-0">
              <GalaxyMap
                players={filtered}
                allPlayers={data.players}
                selectedId={selectedId}
                focusRequest={focusRequest}
                onSelect={selectPlayer}
                onReset={resetFilters}
              />
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Les axes et les distances sont une approximation pour explorer les profils : ils n’ont pas de
                signification football et ne mesurent pas la qualité. Les gardiens sont exclus de la projection.
              </p>
            </div>

            <aside ref={detailRef} className="grid min-w-0 gap-5">
              {selectedPlayer ? (
                <PlayerDetail player={selectedPlayer} clusters={data.clusters} onClose={() => setSelectedId(null)} />
              ) : selectedCluster ? (
                <ClusterInfo
                  cluster={selectedCluster}
                  count={filtered.length}
                  onShowAll={() => patchFilters({ cluster: null })}
                />
              ) : filters.cluster === -1 ? (
                <NoiseInfo count={filtered.length} onShowAll={() => patchFilters({ cluster: null })} />
              ) : (
                <HowToRead data={data} />
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}

function matchesQuery(player: GalaxyPlayer, query: string): boolean {
  return [
    player.name,
    player.club,
    player.position,
    positionLabel(player.position),
    player.subPosition,
    subPositionLabel(player.subPosition),
    player.league,
    leagueLabel(player.league),
  ].some((value) => value?.toLowerCase().includes(query))
}

function StatCard({ value, label, detail }: { value: string; label: string; detail: string }) {
  return (
    <div className="sh-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1.5 font-display text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </div>
  )
}

function ClusterInfo({ cluster, count, onShowAll }: { cluster: GalaxyCluster; count: number; onShowAll: () => void }) {
  const meta = clusterColor(cluster)
  return (
    <section className="sh-card p-4 sm:p-5" aria-label="Groupe sélectionné">
      <p className="sh-label">Groupe HDBSCAN</p>
      <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: meta.hex }} aria-hidden="true" />
        {clusterName(cluster.id)}
      </h2>
      <p className="mt-1 text-sm text-muted">{clusterSummary(cluster)}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-line/10 bg-bg/40 px-3 py-2">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Effectif</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatCount(cluster.size)}</dd>
        </div>
        <div className="rounded-lg border border-line/10 bg-bg/40 px-3 py-2">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Après filtres</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatCount(count)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Un groupe est une zone dense de la carte, nommé d’après le poste majoritaire et les deux statistiques
        les plus marquées de ses membres. Il n’y a ni ordre ni hiérarchie entre les groupes.
      </p>
      <button type="button" onClick={onShowAll} className="sh-link mt-3 text-sm">
        Afficher tous les groupes →
      </button>
    </section>
  )
}

function NoiseInfo({ count, onShowAll }: { count: number; onShowAll: () => void }) {
  return (
    <section className="sh-card p-4 sm:p-5" aria-label="Profils atypiques">
      <p className="sh-label">Hors groupe dense</p>
      <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold">
        <span
          className="h-3 w-3 rounded-full border"
          style={{ borderColor: NOISE_META.hex, backgroundColor: `${NOISE_META.hex}44` }}
          aria-hidden="true"
        />
        {NOISE_META.label}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        HDBSCAN ne rattache pas ces {formatCount(count)} joueur{count > 1 ? 's' : ''} à une zone assez dense.
        Leur profil est atypique dans la projection, ce qui n’est ni un défaut ni un avantage.
      </p>
      <button type="button" onClick={onShowAll} className="sh-link mt-3 text-sm">
        Afficher tous les groupes →
      </button>
    </section>
  )
}

function HowToRead({ data }: { data: GalaxyResponse }) {
  const featureCount = data.features.length || 8
  return (
    <section className="sh-card p-4 sm:p-5" aria-label="Comment lire la carte">
      <p className="sh-label">Lecture</p>
      <h2 className="mt-1 text-2xl font-bold">Comment lire la carte</h2>
      <ul className="mt-4 space-y-3 text-sm text-muted">
        <li className="flex gap-3">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-info/15 text-[11px] font-semibold text-info">1</span>
          <span>
            <strong className="text-fg">Proximité = profil proche.</strong> La position rapproche les joueurs dont les
            {' '}{featureCount} statistiques par 90 minutes se ressemblent : buts, passes décisives, xG, passes
            progressives, conduites progressives, tacles, interceptions et dribbles réussis.
          </span>
        </li>
        <li className="flex gap-3">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-info/15 text-[11px] font-semibold text-info">2</span>
          <span>
            <strong className="text-fg">Les axes ne veulent rien dire.</strong> UMAP projette les profils en deux
            dimensions et HDBSCAN repère les zones denses. Aucune direction ne signifie « meilleur » ou « plus cher ».
          </span>
        </li>
        <li className="flex gap-3">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-info/15 text-[11px] font-semibold text-info">3</span>
          <span>
            <strong className="text-fg">La valeur marchande est un contexte.</strong> Elle est affichée sur un joueur
            épinglé mais n’entre jamais dans la projection. Aucune note de potentiel, de salaire ou de tendance n’est calculée ici.
          </span>
        </li>
      </ul>
      <div className="mt-4 space-y-1.5 border-t border-line/10 pt-4 text-xs leading-relaxed text-muted">
        <p>
          <span className="font-medium text-fg">Méthode :</span> {data.method} · {data.modelVersion} · log1p puis
          standardisation · {featureCount} variables.
        </p>
        <p>
          <span className="font-medium text-fg">Périmètre :</span> joueurs de champ avec au moins {data.minMinutes} minutes
          et des statistiques complètes. Les gardiens sont exclus faute de statistiques spécifiques dans la base.
        </p>
        <p>
          <span className="font-medium text-fg">Groupes :</span> zones denses HDBSCAN. Les profils atypiques restent
          affichés en retrait ; ils ne sont pas moins bons.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/10 pt-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: MUTED_META.hex }} aria-hidden="true" />
          Sélectionnez un point ou recherchez un joueur
        </span>
        <span className="text-muted/80">{positionLabel('Attack')} · {positionLabel('Midfield')} · {positionLabel('Defender')}</span>
      </div>
    </section>
  )
}
