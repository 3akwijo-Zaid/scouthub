import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getPlayer } from '@/features/players/api'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { toApiError } from '@/lib/api'
import { day, num, plural } from '@/lib/format'
import { Alert, Button, Dialog, EmptyState, ErrorState, LoadingRows, PageHeader, Section, showToast } from '@/ui'
import { askCopilot, createReport, getReport, listReports, type CopilotAnswer, type ReportDetail, type ReportSummary } from './api'

const EXAMPLES = [
  'Quels joueurs sont décrits comme en progression ?',
  'Quelles limites reviennent le plus souvent ?',
  'Quels joueurs ont été vus plusieurs fois ?',
]

function errorText(error: unknown, fallback: string): string {
  const { status, message } = toApiError(error)
  if (status === null) return 'Le serveur est injoignable. Vérifiez votre connexion.'
  const known = message === 'Une erreur inattendue est survenue.' ? '' : message
  if (status === 503) return `${known || fallback} Le service de rédaction (Ollama) est peut-être arrêté : prévenez l’administrateur.`
  return known || fallback
}

/**
 * Questions over the scouting reports. The URL can open a report (?rapport=3) or the form
 * (?ecrire=1&player=12), so other pages can link straight to them.
 */
export function CopilotPage() {
  const [params, setParams] = useSearchParams()
  const [reports, setReports] = useState<ReportSummary[] | null>(null)
  const [total, setTotal] = useState(0)
  const [reportsError, setReportsError] = useState('')
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [answer, setAnswer] = useState<CopilotAnswer | null>(null)
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')

  const refresh = useCallback(async () => {
    setReportsError('')
    try {
      const page = await listReports()
      setReports(page.content)
      setTotal(page.totalItems)
    } catch (e) {
      setReportsError(errorText(e, 'Les rapports n’ont pas pu être chargés.'))
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = question.trim()
    if (!text || asking) return
    setAsking(true)
    setAskError('')
    setAnswer(null)
    setAsked(text)
    try {
      setAnswer(await askCopilot(text))
    } catch (err) {
      setAskError(errorText(err, 'La question n’a pas pu être traitée.'))
    } finally {
      setAsking(false)
    }
  }

  const reading = Number(params.get('rapport')) || null
  const writing = params.has('ecrire')
  const close = () => setParams({}, { replace: true })
  const empty = reports !== null && total === 0 && !reportsError

  return (
    <>
      <PageHeader title="Interroger les rapports"
        lead="Posez une question : Copilot répond uniquement avec ce que vos scouts ont écrit, et montre les passages utilisés."
        actions={<Button onClick={() => setParams({ ecrire: '1' })} variant="secondary">Écrire un rapport</Button>} />

      <div className="grid items-start gap-x-12 gap-y-11 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          {empty ? (
            <EmptyState title="Aucun rapport à interroger" action={<Button onClick={() => setParams({ ecrire: '1' })}>Écrire un rapport</Button>}>
              Écrivez une première observation, Copilot pourra ensuite y répondre.
            </EmptyState>
          ) : (
            <form onSubmit={submit}>
              <label htmlFor="question" className="sh-label mb-1.5 block">Votre question</label>
              <textarea id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} rows={3} className="sh-input resize-y !text-base"
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit() }} />
              <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                <div className="text-note">
                  <span className="text-muted">Par exemple :</span>
                  <ul>{EXAMPLES.map((t) => <li key={t}><button type="button" className="sh-link py-1 text-left" onClick={() => setQuestion(t)}>{t}</button></li>)}</ul>
                </div>
                <Button type="submit" loading={asking} disabled={!question.trim()}>{asking ? 'Lecture des rapports' : 'Poser la question'}</Button>
              </div>
            </form>
          )}

          <div className="mt-9" aria-live="polite" aria-busy={asking}>
            {askError && <Alert tone="danger">{askError}</Alert>}
            {asking && <LoadingRows rows={3} label="Recherche des passages et rédaction de la réponse" className="h-6" />}
            {answer && !asking && (
              <article>
                <h2 className="text-section">{asked}</h2>
                <p className="mt-3 max-w-[70ch] whitespace-pre-wrap text-[1.0625rem] leading-relaxed">{answer.answer}</p>
                {answer.sources.length > 0 ? (
                  <>
                    <h3 className="mt-7 font-sans text-body font-semibold">{plural(answer.sources.length, 'passage utilisé', 'passages utilisés')}</h3>
                    <ol className="mt-2 divide-y divide-line/20">
                      {answer.sources.map((s) => (
                        <li key={`${s.reportId}-${s.rank}`} className="grid grid-cols-[2rem_minmax(0,1fr)] py-3">
                          <span className="font-semibold text-accent">[{s.rank}]</span>
                          <div>
                            <button type="button" className="sh-link text-left" onClick={() => setParams({ rapport: String(s.reportId) })}>{s.title}</button>
                            <blockquote className="mt-1 max-w-[70ch] text-muted">« {s.excerpt} »</blockquote>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : <p className="mt-4 text-muted">Aucun rapport ne parle de ce sujet. Reformulez la question, ou écrivez une observation.</p>}
              </article>
            )}
          </div>
        </div>

        <Section id="rapports" title={total ? `Rapports (${num(total)})` : 'Rapports'}>
          {reportsError ? <ErrorState onRetry={() => void refresh()}>{reportsError}</ErrorState>
            : reports === null ? <LoadingRows rows={4} label="Chargement des rapports" />
              : reports.length === 0 ? <p className="text-note text-muted">Rien pour l’instant.</p> : (
                <ul className="divide-y divide-line/20">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setParams({ rapport: String(r.id) })} className="block w-full rounded px-1 py-2.5 text-left hover:bg-mist">
                        <span className="block font-semibold">{r.title}</span>
                        <span className="text-note text-muted">{day(r.createdAt)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          {reports !== null && total > reports.length && <p className="mt-2 text-note text-muted">Les {reports.length} plus récents.</p>}
        </Section>
      </div>

      {reading !== null && !writing && <ReportDialog key={reading} id={reading} onClose={close} />}
      {writing && <WriteDialog playerId={Number(params.get('player')) || null} onClose={close} onSaved={() => { close(); void refresh() }} />}
    </>
  )
}

function ReportDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const [report, setReport] = useState<ReportDetail | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    getReport(id).then((r) => live && setReport(r)).catch((e) => live && setError(errorText(e, 'Ce rapport n’a pas pu être ouvert.')))
    return () => { live = false }
  }, [id])
  return (
    <Dialog title={report?.title ?? 'Rapport'} onClose={onClose}>
      {error ? <Alert tone="danger">{error}</Alert> : !report ? <LoadingRows rows={4} label="Chargement du rapport" className="h-6" /> : (
        <>
          <p className="text-note text-muted">
            {day(report.createdAt)}{report.playerId ? <>, <Link className="sh-link" to={`/players/${report.playerId}`}>voir la fiche du joueur</Link></> : null}
          </p>
          <p className="mt-4 whitespace-pre-wrap leading-relaxed">{report.body}</p>
        </>
      )}
    </Dialog>
  )
}

function WriteDialog({ playerId, onClose, onSaved }: { playerId: number | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [player, setPlayer] = useState<{ id: number; name: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!playerId) return
    let live = true
    getPlayer(playerId).then((p) => live && setPlayer({ id: p.id, name: p.name })).catch(() => undefined)
    return () => { live = false }
  }, [playerId])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) {
      setError('Donnez un titre et écrivez votre observation.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await createReport(title.trim(), body.trim(), player?.id)
      showToast('Rapport enregistré. Copilot peut maintenant le citer.')
      onSaved()
    } catch (err) {
      setError(errorText(err, 'Le rapport n’a pas pu être enregistré.'))
      setSaving(false)
    }
  }

  return (
    <Dialog title="Écrire un rapport" onClose={onClose} locked={saving}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {player ? (
          <p className="flex items-center justify-between gap-3 rounded-control bg-mist px-3 py-2">
            <span>Joueur : <strong className="font-semibold">{player.name}</strong></span>
            <button type="button" className="sh-link text-note" onClick={() => setPlayer(null)}>Changer</button>
          </p>
        ) : <PlayerSearch label="Joueur observé (facultatif)" onPick={(p) => setPlayer({ id: p.id, name: p.name })} />}
        <label className="grid gap-1.5"><span className="sh-label">Titre</span>
          <input className="sh-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Match à domicile, 17e journée" /></label>
        <label className="grid gap-1.5"><span className="sh-label">Observation</span>
          <textarea className="sh-input min-h-44 resize-y" value={body} maxLength={50000} onChange={(e) => setBody(e.target.value)}
            placeholder="Le contexte du match, ce que le joueur a fait, ses points forts, ses limites, ce qu’il faut revoir." /></label>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" loading={saving}>Enregistrer le rapport</Button>
        </div>
      </form>
    </Dialog>
  )
}
