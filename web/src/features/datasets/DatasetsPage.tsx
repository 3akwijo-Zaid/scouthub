import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import { day, num, plural } from '@/lib/format'
import { useSaved } from '@/lib/saved'
import { Button, DataTable, EmptyState, ErrorState, FilterBar, Icon, LoadingRows, PageHeader, Select, Tag, type Column, showToast } from '@/ui'
import { errorMessage, listDatasets } from './api'
import { ImportDatasetDialog } from './components/ImportDatasetDialog'
import { canImportDatasets } from './permissions'
import { QUALITY } from './quality'
import type { DatasetSummary } from './types'

const COLUMNS: Column<DatasetSummary>[] = [
  { key: 'title', label: 'Cohorte', card: 'title', className: 'max-w-md', render: (d) => (
    <>
      <Link to={`/datasets/${d.id}`} className="font-semibold hover:underline">{d.title}</Link>
      <span className="block text-note text-muted">{d.description ?? d.fileName}</span>
    </>
  ) },
  { key: 'category', label: 'Catégorie', render: (d) => d.category ?? <span className="text-muted">Aucune</span> },
  { key: 'rows', label: 'Lignes', numeric: true, render: (d) => num(d.rowCount) },
  { key: 'columns', label: 'Colonnes', numeric: true, render: (d) => d.columnCount },
  { key: 'quality', label: 'Qualité du fichier', render: (d) => <Tag tone={QUALITY[d.qualityGrade].tone}>{QUALITY[d.qualityGrade].label}</Tag> },
  { key: 'date', label: 'Importée le', numeric: true, card: 'hidden', render: (d) => <span className="text-muted">{day(d.importedAt)}</span> },
]

/** The imported files, with search. Analysts and admins can add one. */
export function DatasetsPage() {
  const navigate = useNavigate()
  const canImport = canImportDatasets(useSession((s) => s.user))
  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [known, setKnown] = useState<string[]>([])
  const [initial] = useState(() => new URLSearchParams(window.location.search))
  const [search, setSearch] = useState(initial.get('q') ?? '')
  const [category, setCategory] = useState(initial.get('cat') ?? '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const saved = useSaved((s) => s.items)
  const saveView = useSaved((s) => s.save)
  const removeSaved = useSaved((s) => s.remove)
  const myViews = saved.filter((v) => v.kind === 'dataset')

  const load = useCallback(async (q: string, cat: string) => {
    setLoading(true)
    try {
      const list = await listDatasets(q, cat)
      setDatasets(list)
      setKnown((k) => [...new Set([...k, ...list.map((d) => d.category).filter((c): c is string => !!c)])].sort())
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

  const active = (search ? 1 : 0) + (category ? 1 : 0)
  const reset = () => { setSearch(''); setCategory('') }
  const none = !loading && !error && datasets.length === 0

  return (
    <>
      <PageHeader title="Explorer une cohorte"
        lead="Une cohorte est un fichier de joueurs importé. Ouvrez-la pour classer les joueurs, comparer les postes et contrôler les données."
        actions={canImport && <Button onClick={() => setImporting(true)}>Importer une cohorte</Button>} />

      {!(none && active === 0) && (
        <FilterBar active={active} onReset={reset} summary={!loading && !error ? plural(datasets.length, 'cohorte') : undefined}
          search={<label className="block"><span className="sh-label mb-1.5 block">Rechercher</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre ou description" className="sh-input" /></label>}>
          <Select label="Catégorie" className="md:w-48" value={category} onChange={setCategory}>
            <option value="">Toutes</option>
            {known.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </FilterBar>
      )}

      {(active > 0 || myViews.length > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" disabled={active === 0} onClick={() => {
            const label = [search.trim() && `« ${search.trim()} »`, category].filter(Boolean).join(' · ') || 'Toutes les cohortes'
            saveView({ kind: 'dataset', label: `Cohortes · ${label}`, path: `/datasets?${new URLSearchParams({ ...(search ? { q: search } : {}), ...(category ? { cat: category } : {}) })}` })
            showToast('Vue de cohortes enregistrée.')
          }}>Enregistrer cette vue</Button>
          {myViews.map((v) => (
            <span key={v.id} className="inline-flex items-center gap-1 rounded-full bg-mist py-1 pl-3 pr-1 text-note">
              <Link to={v.path} className="hover:underline">{v.label}</Link>
              <button type="button" aria-label={`Supprimer ${v.label}`} onClick={() => removeSaved(v.id)} className="grid h-5 w-5 place-items-center rounded-full hover:bg-raised"><Icon name="close" className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}

      {error ? <ErrorState onRetry={() => void load(search, category)}>{error}</ErrorState>
        : loading && datasets.length === 0 ? <LoadingRows label="Chargement des cohortes" className="h-14" />
          : none ? (active > 0 ? (
            <EmptyState title="Aucune cohorte ne correspond" action={<Button variant="secondary" onClick={reset}>Effacer les filtres</Button>}>Essayez un autre mot ou une autre catégorie.</EmptyState>
          ) : (
            <EmptyState title="Aucune cohorte pour l’instant" action={canImport && <Button onClick={() => setImporting(true)}>Importer une cohorte</Button>}>
              {canImport ? 'Importez un fichier CSV de joueurs pour l’analyser ici.' : 'Les fichiers importés par un analyste apparaîtront ici.'}
            </EmptyState>
          )) : <DataTable label="Cohortes" columns={COLUMNS} rows={datasets} rowKey={(d) => d.id} className={loading ? 'opacity-60' : ''} />}

      {importing && canImport && (
        <ImportDatasetDialog onClose={() => setImporting(false)}
          onImported={(created) => { setImporting(false); navigate(`/datasets/${created.id}`) }} />
      )}
    </>
  )
}
