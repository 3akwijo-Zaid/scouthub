import { Link } from 'react-router-dom'
import {
  clusterFor,
  clusterName,
  clusterSummary,
  formatAge,
  formatMetric,
  formatMinutes,
  formatMoney,
  leagueLabel,
  positionLabel,
  positionMeta,
  subPositionLabel,
} from '../format'
import { METRICS, type GalaxyCluster, type GalaxyPlayer } from '../types'

interface PlayerDetailProps {
  player: GalaxyPlayer
  clusters: GalaxyCluster[]
  onClose: () => void
}

/** Context card for the pinned point: identity, cluster, exposure, value and the eight per-90 stats. */
export function PlayerDetail({ player, clusters, onClose }: PlayerDetailProps) {
  const meta = positionMeta(player.position)
  const subPosition = subPositionLabel(player.subPosition)
  const cluster = clusterFor(player, clusters)
  const isNoise = player.cluster === -1

  return (
    <section className="sh-card p-4 sm:p-5" aria-labelledby="galaxy-selected-player" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="sh-label">Profil épinglé</p>
          <h2 id="galaxy-selected-player" className="mt-1 break-words text-2xl font-bold leading-tight">{player.name}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-raised hover:text-fg"
          aria-label="Fermer le profil sélectionné"
          title="Fermer"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line/20 bg-raised/40 px-2.5 py-1 font-medium">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.hex }} aria-hidden="true" />
          {positionLabel(player.position)}
          {subPosition ? ` · ${subPosition}` : ''}
        </span>
        {isNoise && (
          <span className="rounded-full border border-line/20 px-2.5 py-1 text-muted">Profil atypique</span>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Club</dt>
          <dd className="mt-0.5 truncate" title={player.club ?? undefined}>{player.club ?? 'Non renseigné'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Championnat</dt>
          <dd className="mt-0.5 truncate">{leagueLabel(player.league)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted">Âge</dt>
          <dd className="mt-0.5">{formatAge(player.age)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-muted">Exposition</dt>
          <dd className="mt-0.5">{formatMinutes(player.minutes)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Valeur marchande</dt>
          <dd className="mt-0.5 truncate" title={player.marketValue != null ? formatMoney(player.marketValue) : undefined}>
            {formatMoney(player.marketValue)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-muted">Groupe</dt>
          <dd className="mt-0.5 truncate" title={cluster ? clusterSummary(cluster) : undefined}>
            {clusterName(player.cluster)}
          </dd>
        </div>
      </dl>

      {cluster && (
        <p className="mt-3 rounded-lg border border-line/10 bg-bg/40 px-3 py-2 text-xs text-muted">
          {clusterName(cluster.id)} · {clusterSummary(cluster)}
        </p>
      )}

      {isNoise && (
        <p className="mt-3 rounded-lg border border-line/10 bg-bg/40 px-3 py-2 text-xs leading-relaxed text-muted">
          HDBSCAN ne rattache pas ce joueur à un groupe dense : son profil est atypique dans la projection.
          Ce n’est pas un jugement de niveau.
        </p>
      )}

      <div className="mt-4 border-t border-line/10 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Statistiques par 90 minutes</h3>
        <dl className="mt-2.5 grid grid-cols-2 gap-2">
          {METRICS.map((metric) => (
            <div key={metric.key} className="min-w-0 rounded-lg border border-line/10 bg-bg/40 px-3 py-2">
              <dt className="truncate text-[11px] text-muted" title={metric.label}>{metric.shortLabel}</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{formatMetric(player[metric.key])}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/10 pt-4">
        <Link to={`/twins?player=${player.id}`} className="sh-link text-sm">
          Voir ses jumeaux statistiques →
        </Link>
        <span className="text-[11px] text-muted">Similarité sur 8 stats / 90</span>
      </div>
    </section>
  )
}
