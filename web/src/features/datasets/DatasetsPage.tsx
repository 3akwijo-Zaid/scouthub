import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import { errorMessage, listDatasets } from './api'
import { DatasetCard } from './components/DatasetCard'
import { ImportDatasetDialog } from './components/ImportDatasetDialog'
import { ripple } from './hooks/ripple'
import { canImportDatasets } from './permissions'
import type { DatasetSummary } from './types'
import './datasets.css'

/** Football scouting cohorts and secondary datasets, with search and custom analysis. */
export function DatasetsPage() {
  const navigate = useNavigate()
  const canImport = canImportDatasets(useSession((s) => s.user))
  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const load = useCallback(async (q: string, cat: string) => {
    setLoading(true)
    try {
      setDatasets(await listDatasets(q, cat))
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void load(search, category), 250)
    return () => clearTimeout(timer)
  }, [search, category, load])

  const categories = [...new Set(datasets.map((d) => d.category).filter((c): c is string => !!c))].sort()
  const isEmpty = !loading && datasets.length === 0 && !error && !search && !category
  const totalRows = datasets.reduce((sum, dataset) => sum + dataset.rowCount, 0)

  return (
    <div className="sh-datasets">
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8">
        <header className="sh-pitch-head mb-8 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="sh-label">Atelier de scouting · cohortes</p>
            <h1 className="font-display mt-2 text-5xl font-extrabold leading-none sm:text-6xl">Données & analyses</h1>
            <p className="mt-3 text-[var(--chalk-dim)]">
              Choisissez une cohorte pour répondre à une question de recrutement. Comparez distributions, groupes et relations entre statistiques; gardez les filtres, les minutes et les effectifs visibles.
            </p>
          </div>
          {canImport && (
            <button onPointerDown={ripple} onClick={() => setImporting(true)} className="sh-btn sh-ripple">
              Importer une cohorte
            </button>
          )}
        </header>

        {!loading && datasets.length > 0 && (
          <section className="mb-8 grid gap-3 sm:grid-cols-3" aria-label="Vue d’ensemble des jeux de données">
            <OverviewStat label="Cohortes et fichiers" value={datasets.length.toLocaleString('fr-FR')} detail="dans la sélection affichée" />
            <OverviewStat label="Lignes analysables" value={totalRows.toLocaleString('fr-FR')} detail="avant filtres et seuils d’exposition" />
            <div className="rounded-2xl border border-[var(--line)] bg-[rgba(13,42,34,0.6)] px-4 py-3">
              <p className="text-xs text-[var(--chalk-dim)]">Interprétation</p>
              <p className="mt-1 text-sm font-medium">La qualité du fichier mesure sa structure, pas le niveau ni le potentiel d’un joueur.</p>
            </div>
          </section>
        )}

        {!isEmpty && (
          <div className="mb-8 grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une cohorte ou un dataset"
              aria-label="Rechercher une cohorte ou un dataset" className="sh-field" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie"
              className="sh-field">
              <option value="">Toutes les catégories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}

        {error && <p role="alert" className="mb-6 rounded-xl border border-[var(--red)] bg-[rgba(229,72,77,0.12)] px-4 py-3">{error}</p>}

        {isEmpty && canImport ? (
          <button onPointerDown={ripple} onClick={() => setImporting(true)}
            className="sh-drop sh-ripple w-full py-16 text-[var(--chalk-dim)] transition hover:text-[var(--chalk)]">
            <span className="font-display block text-3xl font-bold text-[var(--chalk)]">Aucune cohorte chargée</span>
            <span className="mt-2 block">Ajoutez un fichier CSV pour l’explorer, le filtrer et construire une comparaison.</span>
          </button>
        ) : isEmpty ? (
          <div className="sh-drop w-full py-16 text-center text-[var(--chalk-dim)]">
            <span className="font-display block text-3xl font-bold text-[var(--chalk)]">Aucune cohorte chargée</span>
            <span className="mt-2 block">Les jeux de joueurs importés par un analyste apparaîtront ici.</span>
          </div>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {loading && datasets.length === 0
              ? [0, 1, 2].map((i) => <li key={i} className="sh-skeleton h-72" />)
              : datasets.map((d) => (
                <li key={d.id}><DatasetCard dataset={d} /></li>
              ))}
          </ul>
        )}

        {!loading && datasets.length === 0 && !isEmpty && !error && (
          <p className="mt-10 text-center text-[var(--chalk-dim)]">Aucun dataset ne correspond à cette recherche.</p>
        )}
      </div>

      {importing && canImport && (
        <ImportDatasetDialog
          onClose={() => setImporting(false)}
          onImported={(created) => {
            setImporting(false)
            navigate(`/datasets/${created.id}`)
          }}
        />
      )}
    </div>
  )
}

function OverviewStat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[rgba(13,42,34,0.6)] px-4 py-3">
      <p className="text-xs text-[var(--chalk-dim)]">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold">{value}</p>
      <p className="mt-1 text-xs text-[var(--chalk-dim)]">{detail}</p>
    </div>
  )
}
