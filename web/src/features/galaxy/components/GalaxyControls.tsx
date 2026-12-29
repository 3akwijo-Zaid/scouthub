import { Button, cx } from '@/ui'
import {
  clusterColor,
  clusterName,
  clusterSummary,
  formatCount,
  leagueLabel,
  NOISE_META,
  POSITION_META,
  POSITION_ORDER,
  positionLabel,
} from '../format'
import type { GalaxyPlayer, GalaxyResponse } from '../types'

export interface GalaxyFilters {
  position: string
  league: string
  cluster: number | null
  query: string
}

interface GalaxyControlsProps {
  data: GalaxyResponse
  filters: GalaxyFilters
  shownCount: number
  searchMatches: GalaxyPlayer[]
  onPatch: (patch: Partial<GalaxyFilters>) => void
  onReset: () => void
  onPickPlayer: (player: GalaxyPlayer) => void
}

/** Search, role/league filters and HDBSCAN group chips for the Galaxy map. */
export function GalaxyControls({
  data,
  filters,
  shownCount,
  searchMatches,
  onPatch,
  onReset,
  onPickPlayer,
}: GalaxyControlsProps) {
  const clusters = [...data.clusters].sort((a, b) => a.id - b.id)
  const noiseCount = data.noiseCount
  const positions = POSITION_ORDER.filter((position) => data.players.some((player) => player.position === position))
  const leagues = Array.from(
    data.players.reduce((counts, player) => {
      if (!player.league) return counts
      counts.set(player.league, (counts.get(player.league) ?? 0) + 1)
      return counts
    }, new Map<string, number>()),
  ).sort(([a], [b]) => a.localeCompare(b))
  const active = Boolean(filters.position || filters.league || filters.cluster !== null || filters.query.trim())
  const showMatches = filters.query.trim().length >= 2

  return (
    <section className="sh-card p-4 sm:p-5" aria-label="Filtres de la carte">
      <div className="grid gap-4 lg:grid-cols-[minmax(230px,1.25fr)_auto_minmax(170px,.75fr)_auto] lg:items-end">
        <label className="relative block">
          <span className="sh-label mb-1.5 block">Rechercher un joueur</span>
          <input
            type="search"
            className="sh-input h-10 py-0"
            placeholder="Nom, club, poste…"
            value={filters.query}
            onChange={(event) => onPatch({ query: event.target.value })}
            autoComplete="off"
            aria-label="Rechercher un joueur par nom, club ou poste"
          />
          {showMatches && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-line/20 bg-surface shadow-xl shadow-black/40">
              {searchMatches.length > 0 ? (
                <>
                  <p className="px-3 pt-2.5 text-[11px] uppercase tracking-wider text-muted">Joueurs correspondants</p>
                  <ul className="max-h-64 overflow-y-auto py-1">
                    {searchMatches.map((player) => (
                      <li key={player.id}>
                        <button
                          type="button"
                          onClick={() => onPickPlayer(player)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-raised focus-visible:bg-raised"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{player.name}</span>
                            <span className="block truncate text-xs text-muted">
                              {positionLabel(player.position)} · {player.club ?? 'Club non renseigné'}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-muted">{clusterName(player.cluster)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {searchMatches.length >= 6 && (
                    <p className="border-t border-line/10 px-3 py-2 text-[11px] text-muted">
                      Affinez la recherche pour voir plus de joueurs.
                    </p>
                  )}
                </>
              ) : (
                <p className="px-3 py-3 text-sm text-muted">Aucun joueur ne correspond à cette recherche.</p>
              )}
            </div>
          )}
        </label>

        <div role="group" aria-label="Poste">
          <span className="sh-label mb-1.5 block">Poste</span>
          <div className="inline-flex flex-wrap rounded-lg bg-bg p-1">
            <button
              type="button"
              aria-pressed={filters.position === ''}
              onClick={() => onPatch({ position: '' })}
              className={cx(
                'rounded-md px-3 py-1.5 text-sm font-semibold transition',
                filters.position === '' ? 'bg-raised text-fg' : 'text-muted hover:text-fg',
              )}
            >
              Tous
            </button>
            {positions.map((position) => {
              const meta = POSITION_META[position]
              return (
                <button
                  key={position}
                  type="button"
                  aria-pressed={filters.position === position}
                  onClick={() => onPatch({ position })}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition',
                    filters.position === position ? 'bg-raised text-fg' : 'text-muted hover:text-fg',
                  )}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.hex }} aria-hidden="true" />
                  {positionLabel(position)}
                </button>
              )
            })}
          </div>
        </div>

        <label className="block">
          <span className="sh-label mb-1.5 block">Championnat</span>
          <select
            className="sh-input h-10 py-0"
            value={filters.league}
            onChange={(event) => onPatch({ league: event.target.value })}
            aria-label="Filtrer par championnat"
          >
            <option value="">Tous les championnats</option>
            {leagues.map(([code, count]) => (
              <option key={code} value={code}>
                {leagueLabel(code)} · {formatCount(count)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <p className="text-xs text-muted lg:hidden" aria-live="polite">
            {formatCount(shownCount)} joueur{shownCount > 1 ? 's' : ''} affiché{shownCount > 1 ? 's' : ''}
          </p>
          <Button variant="secondary" size="sm" onClick={onReset} disabled={!active}>
            Réinitialiser
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/10 pt-4">
        <div>
          <h2 className="text-sm font-semibold">Groupes détectés</h2>
          <p className="text-xs text-muted">Zones denses de la carte, sans classement entre groupes.</p>
        </div>
        <p className="hidden text-xs text-muted lg:block" aria-live="polite">
          {formatCount(shownCount)} joueur{shownCount > 1 ? 's' : ''} affiché{shownCount > 1 ? 's' : ''} sur {formatCount(data.players.length)}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Groupes HDBSCAN">
        <button
          type="button"
          aria-pressed={filters.cluster === null}
          onClick={() => onPatch({ cluster: null })}
          title="Afficher tous les groupes"
          className={cx(
            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition',
            filters.cluster === null
              ? 'border-accent/60 bg-accent/10 text-fg'
              : 'border-line/15 bg-bg/40 text-muted hover:border-line/35 hover:text-fg',
          )}
        >
          Tous
          <span className="tabular-nums text-muted">{formatCount(data.players.length)}</span>
        </button>
        {clusters.map((cluster) => {
          const meta = clusterColor(cluster)
          const selected = filters.cluster === cluster.id
          return (
            <button
              key={cluster.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onPatch({ cluster: selected ? null : cluster.id })}
              title={`${clusterName(cluster.id)} · ${clusterSummary(cluster)}`}
              className={cx(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                selected
                  ? 'border-accent/60 bg-accent/10 text-fg'
                  : 'border-line/15 bg-bg/40 text-muted hover:border-line/35 hover:text-fg',
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.hex }} aria-hidden="true" />
              {clusterName(cluster.id)}
              <span className="tabular-nums text-muted">{formatCount(cluster.size)}</span>
            </button>
          )
        })}
        {noiseCount > 0 && (
          <button
            type="button"
            aria-pressed={filters.cluster === -1}
            onClick={() => onPatch({ cluster: filters.cluster === -1 ? null : -1 })}
            title="Joueurs que HDBSCAN ne rattache pas à un groupe dense"
            className={cx(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition',
              filters.cluster === -1
                ? 'border-accent/60 bg-accent/10 text-fg'
                : 'border-line/15 bg-bg/40 text-muted hover:border-line/35 hover:text-fg',
            )}
          >
            <span
              className="h-2 w-2 rounded-full border"
              style={{ borderColor: NOISE_META.hex, backgroundColor: `${NOISE_META.hex}44` }}
              aria-hidden="true"
            />
            {NOISE_META.label}
            <span className="tabular-nums text-muted">{formatCount(noiseCount)}</span>
          </button>
        )}
      </div>
    </section>
  )
}
