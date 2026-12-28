import { useEffect, useState, type FormEvent } from 'react'
import { toApiError } from '@/lib/api'
import { Alert, Button, Spinner, cx } from '@/ui'
import {
  askCopilot,
  createReport,
  getReport,
  listReports,
  type CopilotAnswer,
  type ReportDetail,
  type ReportSummary,
} from './api'

const SUGGESTIONS = [
  'Quels rapports décrivent le potentiel de progression ?',
  'Quelles forces et limites reviennent dans les observations ?',
  'Quels joueurs ont été observés dans plusieurs rapports ?',
]

function errorText(error: unknown, fallback: string): string {
  const { status, message } = toApiError(error)
  if (status === null) return 'Serveur injoignable. Vérifiez votre connexion.'
  if (status === 503) {
    const detail = message === 'Une erreur inattendue est survenue.' ? '' : `${message} `
    return `${detail}Vérifiez que le service Ollama est démarré et que les modèles requis sont disponibles.`
  }
  return message === 'Une erreur inattendue est survenue.' ? fallback : message
}

function reportDate(date: string): string {
  const parsed = new Date(date)
  return Number.isNaN(parsed.getTime()) ? 'Date inconnue' : parsed.toLocaleDateString('fr-FR')
}

export function CopilotPage() {
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [total, setTotal] = useState(0)
  const [reportsLoading, setReportsLoading] = useState(true)
  const [reportsError, setReportsError] = useState('')

  const [question, setQuestion] = useState('')
  const [askedQuestion, setAskedQuestion] = useState('')
  const [answer, setAnswer] = useState<CopilotAnswer | null>(null)
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')

  const [reportTitle, setReportTitle] = useState('')
  const [reportBody, setReportBody] = useState('')
  const [reportPlayerId, setReportPlayerId] = useState('')
  const [saving, setSaving] = useState(false)
  const [reportFormError, setReportFormError] = useState('')
  const [notice, setNotice] = useState('')

  const [openReport, setOpenReport] = useState<ReportDetail | null>(null)
  const [reportLoadingId, setReportLoadingId] = useState<number | null>(null)
  const [reportDetailError, setReportDetailError] = useState('')

  async function refreshReports() {
    setReportsLoading(true)
    setReportsError('')
    try {
      const page = await listReports()
      setReports(page.content)
      setTotal(page.totalItems)
    } catch (error) {
      setReportsError(errorText(error, 'Impossible de charger les rapports.'))
    } finally {
      setReportsLoading(false)
    }
  }

  useEffect(() => {
    void refreshReports()
  }, [])

  async function submitQuestion(event: FormEvent) {
    event.preventDefault()
    const trimmed = question.trim()
    if (!trimmed || asking) return
    setAsking(true)
    setAskError('')
    setAnswer(null)
    setAskedQuestion(trimmed)
    try {
      setAnswer(await askCopilot(trimmed))
    } catch (error) {
      setAskError(errorText(error, 'Le Copilot n’a pas pu répondre.'))
    } finally {
      setAsking(false)
    }
  }

  async function submitReport(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const title = reportTitle.trim()
    const body = reportBody.trim()
    const playerIdText = reportPlayerId.trim()
    setReportFormError('')
    setNotice('')
    if (!title || !body) {
      setReportFormError('Le titre et le contenu du rapport sont obligatoires.')
      return
    }

    let playerId: number | undefined
    if (playerIdText) {
      const parsed = Number(playerIdText)
      if (!Number.isInteger(parsed) || parsed <= 0) {
        setReportFormError('L’identifiant du joueur doit être un entier strictement positif.')
        return
      }
      playerId = parsed
    }

    setSaving(true)
    try {
      const created = await createReport(title, body, playerId)
      setReportTitle('')
      setReportBody('')
      setReportPlayerId('')
      setNotice(
        `Rapport « ${created.title} » enregistré et indexé en ${created.chunks} extrait${created.chunks === 1 ? '' : 's'}. Le Copilot peut maintenant le citer.`,
      )
      await refreshReports()
    } catch (error) {
      setReportFormError(errorText(error, 'Impossible d’indexer le rapport.'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleReport(id: number) {
    if (reportLoadingId !== null) return
    if (openReport?.id === id) {
      setOpenReport(null)
      return
    }
    setReportDetailError('')
    setReportLoadingId(id)
    try {
      setOpenReport(await getReport(id))
    } catch (error) {
      setReportDetailError(errorText(error, 'Impossible de lire ce rapport.'))
    } finally {
      setReportLoadingId(null)
    }
  }

  const noReports = !reportsLoading && !reportsError && total === 0

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header>
        <p className="sh-label">Rapports · recherche avec sources</p>
        <h1 className="mt-1 text-4xl font-bold sm:text-5xl">Scout Copilot</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Interrogez les observations indexées. La réponse doit s’appuyer sur les extraits affichés ; zéro source
          pertinente signifie zéro conclusion.
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <section className="sh-card p-5 sm:p-6" aria-labelledby="copilot-ask-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="copilot-ask-title" className="text-xl font-semibold">Poser une question</h2>
            <span className="text-sm text-muted">
              {reportsLoading
                ? 'Chargement…'
                : reportsError
                  ? '—'
                  : `${total.toLocaleString('fr-FR')} rapport${total === 1 ? '' : 's'} indexé${total === 1 ? '' : 's'}`}
            </span>
          </div>

          {noReports && (
            <p className="mt-4 rounded-lg border border-warn/20 bg-warn/5 p-3 text-sm">
              Aucun rapport n’est indexé. Ajoutez une observation avant de demander une synthèse.
            </p>
          )}

          <form onSubmit={submitQuestion} className="mt-4 space-y-3">
            <label htmlFor="copilot-question" className="sr-only">Question au Copilot</label>
            <textarea
              id="copilot-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Ex. Quels éléments soutiennent le potentiel de progression de ce joueur ?"
              aria-describedby="copilot-question-hint"
              className="sh-input resize-y"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span id="copilot-question-hint" className="text-xs text-muted">
                Réponse fondée uniquement sur les rapports indexés · {question.length.toLocaleString('fr-FR')} / 2 000
              </span>
              <Button
                type="submit"
                loading={asking}
                disabled={!question.trim() || noReports}
              >
                {asking ? 'Recherche des sources…' : 'Chercher dans les rapports'}
              </Button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => setQuestion(text)}
                className="rounded-full border border-line/15 px-3 py-1.5 text-left text-xs text-muted hover:border-accent/40 hover:text-fg"
              >
                {text}
              </button>
            ))}
          </div>

          {askError && <Alert tone="danger" className="mt-4">{askError}</Alert>}

          {asking && (
            <div className="mt-6 flex items-center gap-3 border-t border-line/10 pt-5 text-sm text-muted" role="status">
              <Spinner className="h-4 w-4" />
              Recherche des extraits pertinents et rédaction de la réponse…
            </div>
          )}

          {answer && !asking && (
            <article
              className="mt-6 border-t border-line/10 pt-5"
              aria-labelledby="copilot-answer-title"
              aria-live="polite"
            >
              <p className="sh-label">Question</p>
              <p className="mt-1 text-sm text-muted">{askedQuestion}</p>
              <h3 id="copilot-answer-title" className="mt-4 text-xs font-semibold uppercase tracking-wider text-accent">
                Synthèse
              </h3>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed">{answer.answer}</p>
              <div className="mt-5">
                <h4 className="text-sm font-semibold">Sources utilisées ({answer.sources.length})</h4>
                {answer.sources.length > 0 ? (
                  <ol className="mt-2 space-y-2">
                    {answer.sources.map((source) => (
                      <li
                        key={`${source.reportId}-${source.rank}`}
                        className="rounded-lg border border-line/10 bg-raised/40 p-3"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium">[{source.rank}] {source.title}</span>
                          <span
                            className="text-xs tabular-nums text-muted"
                            title="Similarité cosinus entre la question et l’extrait"
                          >
                            Similarité {(source.score * 100).toFixed(0)} %
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-muted">{source.excerpt}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-muted">
                    Aucun rapport assez pertinent n’a été trouvé. Reformulez ou ajoutez une observation.
                  </p>
                )}
              </div>
            </article>
          )}
        </section>

        <div className="space-y-5">
          <section className="sh-card p-5" aria-labelledby="copilot-report-title">
            <h2 id="copilot-report-title" className="text-xl font-semibold">Ajouter un rapport</h2>
            <p className="mt-1 text-sm text-muted">
              Les observations qualitatives complètent les statistiques et alimentent la recherche sémantique.
            </p>
            <form onSubmit={submitReport} noValidate className="mt-4 space-y-3">
              <label className="block text-xs text-muted">
                Titre
                <input
                  className="sh-input mt-1"
                  value={reportTitle}
                  maxLength={200}
                  onChange={(event) => setReportTitle(event.target.value)}
                  placeholder="Observation · joueur · match"
                />
              </label>
              <label className="block text-xs text-muted">
                ID Transfermarkt du joueur (optionnel)
                <input
                  className="sh-input mt-1"
                  type="number"
                  min="1"
                  step="1"
                  value={reportPlayerId}
                  onChange={(event) => setReportPlayerId(event.target.value)}
                  placeholder="Ex. 123456"
                />
              </label>
              <label className="block text-xs text-muted">
                <span className="flex items-baseline justify-between gap-2">
                  <span>Contenu du rapport</span>
                  <span className="text-[10px]">{reportBody.length.toLocaleString('fr-FR')} / 50 000</span>
                </span>
                <textarea
                  className="sh-input mt-1 min-h-40 resize-y"
                  value={reportBody}
                  maxLength={50000}
                  onChange={(event) => setReportBody(event.target.value)}
                  placeholder="Contexte du match, rôle, actions observées, points forts, limites et questions à vérifier…"
                />
              </label>
              <Button
                type="submit"
                variant="secondary"
                className="w-full"
                loading={saving}
                disabled={!reportTitle.trim() || !reportBody.trim()}
              >
                {saving ? 'Indexation…' : 'Enregistrer et indexer'}
              </Button>
              {reportFormError && <Alert tone="danger">{reportFormError}</Alert>}
              {notice && <Alert tone="success">{notice}</Alert>}
            </form>
          </section>

          <section className="sh-card p-5" aria-labelledby="copilot-recent-title">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="copilot-recent-title" className="text-lg font-semibold">Rapports récents</h2>
              <span className="text-xs text-muted">
                {reportsLoading ? '…' : reportsError ? '—' : `${total.toLocaleString('fr-FR')} au total`}
              </span>
            </div>

            {reportsLoading && (
              <p className="mt-3 flex items-center gap-2 text-sm text-muted" role="status">
                <Spinner className="h-4 w-4" />
                Chargement des rapports…
              </p>
            )}

            {!reportsLoading && reportsError && (
              <Alert tone="danger" className="mt-3">
                <p>{reportsError}</p>
                <button
                  type="button"
                  onClick={() => void refreshReports()}
                  className="mt-2 text-xs font-medium underline underline-offset-4"
                >
                  Réessayer
                </button>
              </Alert>
            )}

            {!reportsLoading && !reportsError && reports.length === 0 && (
              <p className="mt-3 text-sm text-muted">Pas encore de rapport.</p>
            )}

            {!reportsLoading && !reportsError && reports.length > 0 && (
              <>
                <ul className="mt-3 divide-y divide-line/10">
                  {reports.map((report) => {
                    const isOpen = openReport?.id === report.id
                    const isLoading = reportLoadingId === report.id
                    return (
                      <li key={report.id} className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words font-medium">{report.title}</p>
                            <p className="mt-1 text-xs text-muted">
                              {reportDate(report.createdAt)} · {report.chunks} extrait{report.chunks === 1 ? '' : 's'} indexé{report.chunks === 1 ? '' : 's'}
                              {report.playerId ? ` · joueur #${report.playerId}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void toggleReport(report.id)}
                            aria-expanded={isOpen}
                            disabled={reportLoadingId !== null}
                            className={cx(
                              'shrink-0 text-xs font-medium text-accent hover:underline disabled:opacity-50',
                            )}
                          >
                            {isLoading ? 'Chargement…' : isOpen ? 'Fermer' : 'Lire'}
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {total > reports.length && (
                  <p className="mt-2 text-xs text-muted">
                    {reports.length} rapports les plus récents affichés sur {total.toLocaleString('fr-FR')}.
                  </p>
                )}
                {reportDetailError && <Alert tone="danger" className="mt-3">{reportDetailError}</Alert>}
                {openReport && (
                  <article className="mt-3 rounded-lg border border-line/10 bg-raised/30 p-3" aria-label={`Rapport ${openReport.title}`}>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="break-words font-sans text-sm font-semibold">{openReport.title}</h3>
                      <button
                        type="button"
                        onClick={() => setOpenReport(null)}
                        className="shrink-0 text-xs font-medium text-muted hover:text-fg"
                      >
                        Fermer
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {reportDate(openReport.createdAt)} · {openReport.chunks} extrait{openReport.chunks === 1 ? '' : 's'} indexé{openReport.chunks === 1 ? '' : 's'}
                      {openReport.playerId ? ` · joueur #${openReport.playerId}` : ''}
                    </p>
                    <p className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-sm leading-relaxed">
                      {openReport.body}
                    </p>
                  </article>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
