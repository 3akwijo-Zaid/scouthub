import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { day, num } from '@/lib/format'
import { ButtonLink, ErrorState, LoadingRows, PageHeader, Section, StatRow, cx } from '@/ui'
import { getFreshness, getQuality, type FreshnessReport, type QualityReport } from './api'

function scoreTone(pct: number) {
  if (pct >= 90) return 'text-up'
  if (pct >= 70) return 'text-warn'
  return 'text-down'
}

/** Provenance, fraîcheur et qualité des données : d'où vient chaque chiffre et ce qui manque. */
export function InsightsPage() {
  const [freshness, setFreshness] = useState<FreshnessReport | null>(null)
  const [quality, setQuality] = useState<QualityReport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true); setError('')
    Promise.all([getFreshness(), getQuality()])
      .then(([f, q]) => { setFreshness(f); setQuality(q) })
      .catch(() => setError('Les indicateurs de qualité n’ont pas pu être chargés.'))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  if (loading && !quality) return <LoadingRows rows={6} className="h-16" label="Chargement de la qualité des données" />
  if (error && !quality) return <ErrorState onRetry={load}>{error}</ErrorState>

  const missing = quality?.checks.filter((c) => c.pct < 100).sort((a, b) => a.pct - b.pct) ?? []

  return (
    <>
      <PageHeader title="Qualité et fraîcheur des données"
        lead="D’où viennent les chiffres affichés, quand ils ont été mis à jour et ce qui manque encore. Les pourcentages sont calculés sur toute la base."
        actions={<ButtonLink to="/glossaire" variant="secondary">Glossaire</ButtonLink>} />

      {quality && (
        <>
          <StatRow items={[
            { label: 'Score global', value: <span className={scoreTone(quality.overallScore)}>{quality.overallScore} %</span>, note: 'couverture des champs clés' },
            { label: 'Joueurs', value: num(quality.playerCount) },
            { label: 'Cohortes importées', value: num(quality.datasetCount), note: quality.averageDatasetScore != null ? `qualité moyenne ${Math.round(quality.averageDatasetScore)} %` : undefined },
            { label: 'Mis à jour', value: day(quality.generatedAt) },
          ]} />

          <Section title="Couverture des champs" className="mt-10"
            note="Chaque ligne indique la part des joueurs pour lesquels l’information est renseignée. Une couverture partielle n’est pas une erreur : elle dit simplement ce que la base ne permet pas encore de comparer.">
            <ul className="grid gap-3 md:grid-cols-2">
              {quality.checks.map((c) => (
                <li key={c.key} className="rounded-panel bg-mist p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{c.label}</span>
                    <span className={cx('font-display text-lg font-bold', scoreTone(c.pct))}>{Math.round(c.pct)} %</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg" role="img" aria-label={`${c.label} : ${Math.round(c.pct)} % couvert`}>
                    <div className={cx('h-full rounded-full', c.pct >= 90 ? 'bg-up' : c.pct >= 70 ? 'bg-warn' : 'bg-down')} style={{ width: `${Math.max(2, Math.min(100, c.pct))}%` }} />
                  </div>
                  <p className="mt-2 text-note text-muted">{num(c.covered)} sur {num(c.total)} joueurs · {c.hint}</p>
                </li>
              ))}
            </ul>
            {missing.length > 0 && (
              <p className="mt-4 max-w-[75ch] text-note text-muted">
                À combler en priorité : {missing.slice(0, 3).map((c) => c.label.toLowerCase()).join(', ')}. Les pages concernées affichent « non renseigné » plutôt qu’une valeur inventée.
              </p>
            )}
          </Section>
        </>
      )}

      {freshness && (
        <Section title="Fraîcheur des sources" className="mt-12"
          note="Date de dernière écriture pour chaque famille de données, et rythme de mise à jour attendu.">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fraîcheur des sources">
            <table className="sh-table min-w-[40rem]">
              <thead><tr><th scope="col">Source</th><th scope="col">Volume</th><th scope="col">Dernière mise à jour</th><th scope="col">Rythme</th></tr></thead>
              <tbody>
                {freshness.sources.map((s) => (
                  <tr key={s.key}>
                    <th scope="row" className="!font-semibold !text-fg">{s.label}<span className="mt-0.5 block text-note font-normal text-muted">{s.description}</span></th>
                    <td>{s.detail}</td>
                    <td className="whitespace-nowrap">{s.lastUpdated ? day(s.lastUpdated) : <span className="text-muted">jamais</span>}</td>
                    <td className="text-muted">{s.cadence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-note text-muted">
            Les données viennent de Transfermarkt, FBref et PitchAPI (5 championnats, saisons 2024–25 à 2026–27) et des imports de cohortes.{' '}
            <Link to="/datasets" className="sh-link">Voir les cohortes</Link> · <Link to="/glossaire" className="sh-link">Comprendre les chiffres</Link>
          </p>
        </Section>
      )}
      {error && <p className="mt-6 text-note text-warn">{error}</p>}
    </>
  )
}
