import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { formatNumber } from '../chartData'
import { TIERS } from '../tiers'
import type { DatasetSummary } from '../types'

function presentation(dataset: DatasetSummary) {
  const sourceName = `${dataset.title} ${dataset.fileName}`.toLocaleLowerCase('fr')
  if (/players?[_\s-]*season|players_season/.test(sourceName)) {
    return {
      title: 'Joueurs · saison 2024–25',
      kind: 'Cohorte joueur-saison',
      description: dataset.description ?? 'Production agrégée par joueur et saison, avec l’exposition et les indicateurs recalculés après rapprochement des stints.',
    }
  }
  if (/players\.csv|^players\b/.test(sourceName)) {
    return {
      title: 'Profils joueurs',
      kind: 'Référentiel joueur',
      description: dataset.description ?? 'Profils liés au référentiel ScoutHub pour la recherche et la comparaison des joueurs.',
    }
  }
  return { title: dataset.title, kind: dataset.category ?? 'Dataset importé', description: dataset.description }
}

/** A dataset card prioritizes cohort context and row coverage over a file-quality grade. */
export function DatasetCard({ dataset }: { dataset: DatasetSummary }) {
  const tier = TIERS[dataset.qualityGrade]
  const imported = new Date(dataset.importedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
  const info = presentation(dataset)

  return (
    <Link
      to={`/datasets/${dataset.id}`}
      className="sh-card group block h-full transition hover:border-[var(--flood)]"
      style={{ '--tier': tier.color } as CSSProperties}
      aria-label={`${info.title}, ${formatNumber(dataset.rowCount)} lignes`}
    >
      <article className="flex h-full flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-full border border-[var(--flood)]/25 bg-[rgba(64,210,139,0.08)] px-3 py-1 text-xs font-semibold text-[var(--flood)]">{info.kind}</span>
          <span className="text-xs text-[var(--chalk-dim)]">{imported}</span>
        </div>
        <h2 className="font-display mt-5 text-2xl font-bold leading-tight text-[var(--chalk)] group-hover:text-[var(--flood)]">{info.title}</h2>
        {info.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--chalk-dim)]">{info.description}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[var(--line)] bg-[rgba(13,42,34,0.45)] px-4 py-3">
            <p className="text-xs text-[var(--chalk-dim)]">Lignes</p>
            <p className="font-display mt-1 text-2xl font-bold">{formatNumber(dataset.rowCount)}</p>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[rgba(13,42,34,0.45)] px-4 py-3">
            <p className="text-xs text-[var(--chalk-dim)]">Mesures / champs</p>
            <p className="font-display mt-1 text-2xl font-bold">{dataset.columnCount}</p>
          </div>
        </div>
        <p className="mt-auto border-t border-[var(--line)] pt-4 text-xs text-[var(--chalk-dim)]" title="Le score décrit la structure du fichier, pas le niveau ni le potentiel des joueurs.">
          Contrôle de structure : <span style={{ color: tier.color }}>{tier.name} · {dataset.qualityScore.toFixed(1)}/100</span>
          <span className="ml-1">— pas une évaluation sportive</span>
        </p>
      </article>
    </Link>
  )
}
