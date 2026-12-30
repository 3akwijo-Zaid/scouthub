import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import { downloadCsv, slugify } from '@/lib/csv'
import { day, num, plural } from '@/lib/format'
import { remember } from '@/lib/recent'
import {
  Alert, Button, Dialog, ErrorState, Facts, Icon, InfoTip, LoadingRows, PageHeader, Section, StatRow, TabPanel, Tabs, Tag, cx, showToast,
} from '@/ui'
import { deleteDataset, errorMessage, getAnalysisRows, getDataset } from './api'
import { formatNumber, formatPercent } from './chartData'
import { ChartWorkbench } from './components/ChartWorkbench'
import { RecommendedChart } from './components/RecommendedChart'
import { RowsTable } from './components/RowsTable'
import { canDeleteDataset } from './permissions'
import { QUALITY } from './quality'
import type { ColumnInfo, ColumnType, DatasetDetail, QualityReport, Row } from './types'

type Tab = 'analyse' | 'graphiques' | 'donnees' | 'colonnes' | 'qualite'

const TYPE_LABELS: Record<ColumnType, string> = {
  INTEGER: 'Entier',
  DECIMAL: 'Nombre',
  BOOLEAN: 'Oui / non',
  DATE: 'Date',
  CATEGORY: 'Catégorie',
  TEXT: 'Texte',
}

const BACK = { to: '/datasets', label: 'Cohortes' }

/** One cohort: analysis first, then suggested charts, rows, column statistics and file quality. */
export function DatasetDetailPage() {
  const datasetId = Number(useParams().id)
  const navigate = useNavigate()
  const user = useSession((s) => s.user)
  const [detail, setDetail] = useState<DatasetDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<{ rows: Row[]; complete: boolean } | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get('onglet')
    return t === 'analyse' || t === 'graphiques' || t === 'donnees' || t === 'colonnes' || t === 'qualite' ? t : 'analyse'
  })
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!Number.isFinite(datasetId)) return
    let live = true
    setDetail(null)
    setError(null)
    setAnalysis(null)
    setAnalysisError(null)
    getDataset(datasetId)
      .then((d) => {
        if (!live) return
        setDetail(d)
        remember({ kind: 'cohort', to: `/datasets/${datasetId}`, label: d.dataset.title, detail: plural(d.dataset.rowCount, 'ligne') })
        getAnalysisRows(datasetId, d.dataset.rowCount)
          .then((a) => live && setAnalysis(a))
          .catch((e) => live && setAnalysisError(errorMessage(e)))
      })
      .catch((e) => live && setError(errorMessage(e)))
    return () => { live = false }
  }, [datasetId])

  if (error) return <><PageHeader title="Cohorte introuvable" back={BACK} /><ErrorState>{error}</ErrorState></>
  if (!detail) return <LoadingRows rows={5} className="h-16" label="Chargement de la cohorte" />

  const { dataset, quality, columns } = detail
  const recommendations = detail.recommendations ?? []

  async function remove() {
    setDeleting(true)
    try {
      await deleteDataset(datasetId)
      showToast(`« ${dataset.title} » est supprimée.`)
      navigate('/datasets')
    } catch (e) {
      setDeleting(false)
      setConfirming(false)
      showToast(errorMessage(e))
    }
  }

  const changeTab = (next: Tab) => {
    setTab(next)
    const url = new URL(window.location.href)
    if (next === 'analyse') url.searchParams.delete('onglet'); else url.searchParams.set('onglet', next)
    window.history.replaceState(null, '', url)
  }

  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); showToast('Lien de la cohorte copié.') }
    catch { showToast('Copie impossible : sélectionnez l’adresse de la page.'); }
  }

  const exportCsv = () => {
    if (!analysis || analysis.rows.length === 0) { showToast('Aucune ligne à exporter pour l’instant.'); return }
    const names = columns.map((c) => c.name)
    downloadCsv(`${slugify(dataset.title)}-${analysis.rows.length}-lignes.csv`, names.map((n) => ({ key: n, label: n })), analysis.rows)
    showToast(`${plural(analysis.rows.length, 'ligne exportée', 'lignes exportées')}.${analysis.complete ? '' : ' Export limité aux premières lignes chargées.'}`)
  }

  const waiting = analysisError
    ? <ErrorState>Les lignes n’ont pas pu être chargées. {analysisError}</ErrorState>
    : <LoadingRows rows={6} label="Chargement des lignes" />

  return (
    <>
      <PageHeader title={dataset.title} back={BACK}
        lead={dataset.description ?? `Fichier ${dataset.fileName}`}
        actions={<>
          <Button variant="secondary" onClick={() => void share()}>Partager</Button>
          <Button variant="secondary" onClick={exportCsv}><Icon name="download" className="h-4 w-4" />Exporter CSV</Button>
        </>} />

      <p className="-mt-3 mb-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
        <span>{plural(dataset.rowCount, 'ligne')}, {plural(dataset.columnCount, 'colonne')}</span>
        <button type="button" onClick={() => setTab('qualite')} className="rounded" aria-label={`Qualité du fichier : ${QUALITY[quality.grade].label}, voir le détail`}>
          <Tag tone={QUALITY[quality.grade].tone}>{QUALITY[quality.grade].label}, {num(quality.score, 0)} sur 100</Tag>
        </button>
      </p>

      <Tabs id="cohorte" label="Sections de la cohorte" value={tab} onChange={(v) => changeTab(v as Tab)} options={[
        { value: 'analyse', label: 'Analyser' },
        ...(recommendations.length ? [{ value: 'graphiques' as const, label: 'Graphiques conseillés' }] : []),
        { value: 'donnees', label: 'Lignes' },
        { value: 'colonnes', label: 'Colonnes' },
        { value: 'qualite', label: 'Qualité du fichier' },
      ]} />

      <TabPanel id="cohorte" value={tab} className="pt-7">
        {tab === 'analyse' && (analysis
          ? <ChartWorkbench rows={analysis.rows} columns={columns} totalRows={dataset.rowCount} complete={analysis.complete} />
          : waiting)}
        {tab === 'graphiques' && (analysis ? (
          <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2 [&>*]:min-w-0">
            {[...recommendations].sort((a, b) => a.priority - b.priority).map((r) => <RecommendedChart key={`${r.chart}-${r.columns.join()}`} recommendation={r} rows={analysis.rows} columns={columns} />)}
          </div>
        ) : waiting)}
        {tab === 'donnees' && <RowsTable datasetId={datasetId} columns={columns} />}
        {tab === 'colonnes' && <ColumnsTable columns={columns} rowCount={dataset.rowCount} />}
        {tab === 'qualite' && <Quality detail={detail} quality={quality} onDelete={canDeleteDataset(user, dataset.ownerEmail) ? () => setConfirming(true) : undefined} />}
      </TabPanel>

      {confirming && (
        <Dialog title={`Supprimer « ${dataset.title} » ?`} onClose={() => setConfirming(false)} locked={deleting}>
          <p className="text-muted">Le fichier et ses {num(dataset.rowCount)} lignes seront supprimés pour toute l’équipe. Cette action est définitive.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting}>Garder la cohorte</Button>
            <Button variant="danger" onClick={() => void remove()} loading={deleting}>Supprimer la cohorte</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

function Quality({ detail, quality, onDelete }: { detail: DatasetDetail; quality: QualityReport; onDelete?: () => void }) {
  const { dataset } = detail
  return (
    <div className="grid gap-10">
      <Section id="controle" title="Contrôle du fichier" note="Ce score juge le fichier, pas les joueurs : il ne dit rien de leur niveau ni de l’exactitude de la source.">
        <StatRow items={[
          { label: 'Cellules remplies', value: formatPercent(quality.completeness) },
          { label: 'Lignes uniques', value: formatPercent(quality.uniqueness), note: detail.duplicateRows > 0 ? plural(detail.duplicateRows, 'doublon') : undefined },
          { label: 'Valeurs du bon type', value: formatPercent(quality.validity) },
          { label: 'Lignes au bon format', value: formatPercent(quality.consistency) },
        ]} />
      </Section>
      <Section id="verifier" title="À vérifier">
        {quality.issues.length === 0 ? <Alert tone="success">Aucun problème trouvé dans ce fichier.</Alert> : (
          <ul className="grid max-w-3xl list-disc gap-1.5 pl-5 marker:text-warn">{quality.issues.map((i) => <li key={i}>{i}</li>)}</ul>
        )}
      </Section>
      <Section id="legende" title="Lire les colonnes" note="Chaque statistique est calculée sur les lignes du fichier importé, pas sur la base ScoutHub.">
        <p className="text-note text-muted">Survolez ou ouvrez les « i » dans l’onglet Colonnes pour la définition de chaque indicateur. Les valeurs aberrantes sont signalées sans être supprimées.</p>
      </Section>
      <Section id="origine" title="Origine">
        <Facts className="max-w-3xl" items={[
          { label: 'Fichier', value: dataset.fileName },
          { label: 'Catégorie', value: dataset.category },
          { label: 'Source', value: dataset.source },
          { label: 'Importée le', value: day(dataset.importedAt) },
          { label: 'Par', value: dataset.ownerEmail },
        ]} />
        {onDelete && <Button variant="danger" className="mt-7" onClick={onDelete}>Supprimer la cohorte</Button>}
      </Section>
    </div>
  )
}

const COLUMN_HELP: Record<string, string> = {
  Manquantes: 'Cellules vides ou non renseignées dans cette colonne.',
  Distinctes: 'Nombre de valeurs différentes observées.',
  Invalides: 'Valeurs qui ne correspondent pas au type de la colonne (par exemple du texte dans une colonne numérique).',
  Minimum: 'Plus petite valeur numérique de la colonne.',
  Moyenne: 'Somme des valeurs divisée par leur nombre (sensible aux valeurs extrêmes).',
  Médiane: 'Valeur qui coupe la colonne en deux : la moitié des lignes est en dessous, l’autre au-dessus.',
  Maximum: 'Plus grande valeur numérique de la colonne.',
  Aberrantes: 'Valeurs très éloignées du reste de la colonne (règle de l’écart interquartile). À vérifier, pas forcément fausses.',
  'Valeurs fréquentes': 'Les valeurs qui reviennent le plus souvent dans la colonne.',
}

function ColumnsTable({ columns, rowCount }: { columns: ColumnInfo[]; rowCount: number }) {
  const num1 = ['Manquantes', 'Distinctes', 'Invalides', 'Minimum', 'Moyenne', 'Médiane', 'Maximum', 'Aberrantes']
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Statistiques des colonnes">
      <table className="sh-table">
        <thead>
          <tr><th scope="col">Colonne</th><th scope="col">Type</th>{num1.map((h) => <th key={h} scope="col" className="text-right"><span className="inline-flex items-center gap-1">{h}<InfoTip label={h}>{COLUMN_HELP[h]}</InfoTip></span></th>)}<th scope="col"><span className="inline-flex items-center gap-1">Valeurs fréquentes<InfoTip label="Valeurs fréquentes">{COLUMN_HELP['Valeurs fréquentes']}</InfoTip></span></th></tr>
        </thead>
        <tbody>
          {columns.map(({ name, profile: p }) => (
            <tr key={name} className="[&>td]:whitespace-nowrap">
              <th scope="row" className="!border-line/15 !text-body !font-semibold !text-fg">{name}</th>
              <td className="text-muted">{TYPE_LABELS[p.type]}</td>
              <td className="text-right">{formatNumber(p.missing)}{p.missing > 0 && <span className="ml-1.5 text-note text-muted">{formatPercent(rowCount ? p.missing / rowCount : 0)}</span>}</td>
              <td className="text-right">{formatNumber(p.distinct)}</td>
              <td className={cx('text-right', p.invalid > 0 && 'font-semibold text-down')}>{formatNumber(p.invalid)}</td>
              <td className="text-right">{p.type === 'DATE' ? p.minDate ?? '–' : formatNumber(p.min)}</td>
              <td className="text-right">{formatNumber(p.mean)}</td>
              <td className="text-right">{formatNumber(p.median)}</td>
              <td className="text-right">{p.type === 'DATE' ? p.maxDate ?? '–' : formatNumber(p.max)}</td>
              <td className={cx('text-right', !!p.outliers && 'font-semibold text-warn')}>{p.outliers ?? '–'}</td>
              <td className="max-w-64 truncate text-note text-muted">{p.topValues?.slice(0, 3).map((v) => `${v.value} (${v.count})`).join(', ') ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
