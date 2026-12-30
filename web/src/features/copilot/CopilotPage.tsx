import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import { getPlayer } from '@/features/players/api'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { toApiError } from '@/lib/api'
import { day, num, plural } from '@/lib/format'
import { Alert, Button, Dialog, EmptyState, ErrorState, Icon, LoadingRows, PageHeader, Section, cx, showToast } from '@/ui'
import {
  askCopilot, createReport, deleteReport, getReport, listReports, updateReport,
  type CopilotAnswer, type ReportDetail, type ReportSummary,
} from './api'

const EXAMPLES = [
  'Quels joueurs sont décrits comme en progression ?',
  'Quelles limites reviennent le plus souvent ?',
  'Quels joueurs ont été vus plusieurs fois ?',
]
const FOLLOW_UPS = [
  'Quelles limites sont citées pour ces joueurs ?',
  'Quels passages parlent de la vitesse ou du duel ?',
  'Quels joueurs sont à revoir en priorité ?',
]

interface Message { q: string; a: CopilotAnswer }
interface Thread { id: string; title: string; createdAt: string; messages: Message[] }

const THREADS_KEY = 'scouthub.copilot.threads.v1'
const SAVED_KEY = 'scouthub.copilot.questions.v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return (raw as T) ?? fallback
  } catch { return fallback }
}
function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode */ }
}

function errorText(error: unknown, fallback: string): string {
  const { status, message } = toApiError(error)
  if (status === null) return 'Le serveur est injoignable. Vérifiez votre connexion.'
  const known = message === 'Une erreur inattendue est survenue.' ? '' : message
  if (status === 503) return `${known || fallback} Le service de rédaction (Ollama) est peut-être arrêté : prévenez l’administrateur.`
  return known || fallback
}

/**
 * Questions over the scouting reports, with conversation threads, inline citations,
 * report search and report editing. The URL can open a report (?rapport=3), the form
 * (?ecrire=1&player=12&modele=analyse) or a new conversation (?fil=nouveau).
 */
export function CopilotPage() {
  const [params, setParams] = useSearchParams()
  const [reports, setReports] = useState<ReportSummary[] | null>(null)
  const [total, setTotal] = useState(0)
  const [reportsError, setReportsError] = useState('')
  const [reportQuery, setReportQuery] = useState('')
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const [threads, setThreads] = useState<Thread[]>(() => readJson<Thread[]>(THREADS_KEY, []))
  const [threadId, setThreadId] = useState<string | null>(null)
  const [saved, setSaved] = useState<string[]>(() => readJson<string[]>(SAVED_KEY, []))
  const threadEnd = useRef<HTMLDivElement>(null)

  useEffect(() => { writeJson(THREADS_KEY, threads.slice(0, 20)) }, [threads])
  useEffect(() => { writeJson(SAVED_KEY, saved) }, [saved])

  const refresh = useCallback(async (q = reportQuery) => {
    setReportsError('')
    try {
      const page = await listReports(q)
      setReports(page.content)
      setTotal(page.totalItems)
    } catch (e) {
      setReportsError(errorText(e, 'Les rapports n’ont pas pu être chargés.'))
    }
  }, [reportQuery])
  useEffect(() => {
    const t = setTimeout(() => { void refresh(reportQuery) }, reportQuery ? 250 : 0)
    return () => clearTimeout(t)
  }, [refresh, reportQuery])

  const thread = threads.find((t) => t.id === threadId) ?? null
  const messages = thread?.messages ?? []

  const ask = async (text: string) => {
    const clean = text.trim()
    if (!clean || asking) return
    setAsking(true); setAskError('')
    try {
      const answer = await askCopilot(clean)
      const existing = threadId ? threads.find((t) => t.id === threadId) : null
      const id = existing?.id ?? `t${Date.now()}`
      const title = existing?.title && existing.messages.length > 0 ? existing.title : clean.slice(0, 60)
      const next: Thread = existing
        ? { ...existing, messages: [...existing.messages, { q: clean, a: answer }] }
        : { id, title, createdAt: new Date().toISOString(), messages: [{ q: clean, a: answer }] }
      setThreads((prev) => [next, ...prev.filter((t) => t.id !== id)].slice(0, 20))
      setThreadId(id)
      setQuestion('')
      setTimeout(() => threadEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60)
    } catch (err) {
      setAskError(errorText(err, 'La question n’a pas pu être traitée.'))
    } finally { setAsking(false) }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    await ask(question)
  }

  const newThread = () => {
    setThreadId(null)
    setAskError('')
    setQuestion('')
    setParams(params.has('ecrire') ? { ecrire: '1' } : {}, { replace: true })
  }
  const deleteThread = (id: string) => {
    const before = threads
    setThreads((prev) => prev.filter((t) => t.id !== id))
    if (threadId === id) setThreadId(null)
    showToast('Conversation supprimée.', { label: 'Annuler', run: () => setThreads(before) })
  }

  const reading = Number(params.get('rapport')) || null
  const writing = params.has('ecrire')
  const close = () => setParams({}, { replace: true })
  const empty = reports !== null && total === 0 && !reportsError && !reportQuery
  const editingId = Number(params.get('modifier')) || null

  return (
    <>
      <PageHeader title="Interroger les rapports"
        lead="Posez une question : Copilot répond uniquement avec ce que vos scouts ont écrit, cite les passages et garde vos conversations."
        actions={<><Button onClick={newThread} variant="secondary">Nouvelle conversation</Button><Button onClick={() => setParams({ ecrire: '1' })} variant="secondary">Écrire un rapport</Button></>} />

      <div className="grid items-start gap-x-12 gap-y-11 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          {empty ? (
            <EmptyState title="Aucun rapport à interroger" action={<Button onClick={() => setParams({ ecrire: '1' })}>Écrire un rapport</Button>}>
              Écrivez une première observation, Copilot pourra ensuite y répondre.
            </EmptyState>
          ) : (
            <form onSubmit={submit}>
              <label htmlFor="question" className="sh-label mb-1.5 block">Votre question{thread && messages.length > 0 ? ` · ${thread.title}` : ''}</label>
              <textarea id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} rows={3} className="sh-input resize-y !text-base"
                placeholder={messages.length > 0 ? 'Poser une question de suivi…' : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit() }} />
              <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                <div className="text-note">
                  <span className="text-muted">Par exemple :</span>
                  <ul>{EXAMPLES.map((t) => <li key={t}><button type="button" className="sh-link py-1 text-left" onClick={() => setQuestion(t)}>{t}</button></li>)}</ul>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="secondary" disabled={!question.trim()} onClick={() => {
                    const t = question.trim(); if (!t) return
                    setSaved((prev) => prev.includes(t) ? prev : [t, ...prev].slice(0, 12))
                    showToast('Question enregistrée.')
                  }}>Enregistrer la question</Button>
                  <Button type="submit" loading={asking} disabled={!question.trim()}>{asking ? 'Lecture des rapports' : 'Poser la question'}</Button>
                </div>
              </div>
            </form>
          )}

          {saved.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Questions enregistrées">
              <span className="text-note text-muted">Vos questions :</span>
              {saved.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-mist py-1 pl-3 pr-1 text-note">
                  <button type="button" className="max-w-[16rem] truncate text-left hover:text-accent" onClick={() => { setQuestion(s); void ask(s) }}>{s}</button>
                  <button type="button" aria-label={`Supprimer la question ${s}`} onClick={() => setSaved((prev) => prev.filter((x) => x !== s))} className="grid h-5 w-5 place-items-center rounded-full text-muted hover:text-fg"><Icon name="close" className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}

          <div className="mt-9" aria-live="polite" aria-busy={asking}>
            {messages.length > 1 && <h2 className="mb-3 text-section">Conversation</h2>}
            {messages.map((m, i) => (
              <AnswerBlock key={`${i}-${m.q}`} message={m} onAsk={(t) => { setQuestion(t); void ask(t) }} onOpen={(id) => setParams({ rapport: String(id) })} />
            ))}
            {asking && <LoadingRows rows={3} label="Recherche des passages et rédaction de la réponse" className="h-6" />}
            {askError && <Alert tone="danger">{askError}</Alert>}
            <div ref={threadEnd} />
          </div>
        </div>

        <aside className="grid gap-9">
          {threads.length > 0 && (
            <Section id="fils" title={`Conversations (${threads.length})`}>
              <ul className="divide-y divide-line/20">
                {threads.map((t) => (
                  <li key={t.id} className="flex items-center gap-1">
                    <button type="button" onClick={() => { setThreadId(t.id); setAskError('') }}
                      className={cx('min-w-0 flex-1 rounded px-1 py-2.5 text-left hover:bg-mist', threadId === t.id && 'text-accent')}>
                      <span className="block truncate font-semibold">{t.title}</span>
                      <span className="text-note text-muted">{day(t.createdAt)} · {plural(t.messages.length, 'question')}</span>
                    </button>
                    <button type="button" aria-label={`Supprimer la conversation ${t.title}`} onClick={() => deleteThread(t.id)} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-fg"><Icon name="close" className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section id="rapports" title={total ? `Rapports (${num(total)})` : 'Rapports'}>
            <label className="relative mb-3 block">
              <span className="sr-only">Chercher dans les rapports</span>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input type="search" className="sh-input !h-9 !pl-9 !text-note" placeholder="Chercher titre ou contenu…" value={reportQuery} onChange={(e) => setReportQuery(e.target.value)} />
            </label>
            {reportsError ? <ErrorState onRetry={() => void refresh()}>{reportsError}</ErrorState>
              : reports === null ? <LoadingRows rows={4} label="Chargement des rapports" />
                : reports.length === 0 ? <p className="text-note text-muted">{reportQuery ? 'Aucun rapport ne correspond.' : 'Rien pour l’instant.'}</p> : (
                  <ul className="divide-y divide-line/20">
                    {reports.map((r) => (
                      <li key={r.id} className="flex items-start gap-1">
                        <button type="button" onClick={() => setParams({ rapport: String(r.id) })} className="min-w-0 flex-1 rounded px-1 py-2.5 text-left hover:bg-mist">
                          <span className="block truncate font-semibold">{r.title}</span>
                          <span className="text-note text-muted">{day(r.updatedAt ?? r.createdAt)}{r.authorEmail ? ` · ${r.authorEmail.split('@')[0]}` : ''}{r.updatedAt && r.updatedAt !== r.createdAt ? ' · modifié' : ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
            {reports !== null && total > reports.length && <p className="mt-2 text-note text-muted">Les {reports.length} plus récents.</p>}
          </Section>
        </aside>
      </div>

      {reading !== null && !writing && <ReportDialog key={reading} id={reading} onClose={close} onChanged={() => void refresh()} />}
      {writing && <WriteDialog reportId={editingId} playerId={Number(params.get('player')) || null} modele={params.get('modele') ?? ''}
        onClose={close} onSaved={() => { close(); void refresh() }} />}
    </>
  )
}

function AnswerBlock({ message: m, onAsk, onOpen }: { message: Message; onAsk: (q: string) => void; onOpen: (id: number) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const parts = m.a.answer.split(/(\[\d+\])/g)
  return (
    <article className="mb-10 border-b border-line/15 pb-8 last:border-0">
      <h2 className="text-section">{m.q}</h2>
      <p className="mt-3 max-w-[70ch] whitespace-pre-wrap text-[1.0625rem] leading-relaxed">
        {parts.map((part, i) => {
          const match = /^\[(\d+)\]$/.exec(part)
          if (!match) return <span key={i}>{part}</span>
          const rank = Number(match[1])
          const src = m.a.sources.find((s) => s.rank === rank)
          if (!src) return <span key={i}>{part}</span>
          return (
            <button key={i} type="button" onClick={() => setExpanded(expanded === rank ? null : rank)}
              aria-label={`Source ${rank} : ${src.title}`} aria-expanded={expanded === rank}
              className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-accent/20 px-1 align-baseline text-note font-bold text-accent hover:bg-accent hover:text-bg">[{rank}]</button>
          )
        })}
      </p>
      {expanded != null && (() => { const s = m.a.sources.find((x) => x.rank === expanded); return s ? (
        <div className="mt-3 max-w-[70ch] rounded-panel bg-mist p-3 text-note">
          <div className="flex items-baseline justify-between gap-3">
            <button type="button" className="sh-link text-left font-semibold" onClick={() => onOpen(s.reportId)}>{s.title}</button>
            <span className="text-muted">pertinence {Math.round(s.score * 100)} %</span>
          </div>
          <blockquote className="mt-1 text-fg/90">« {s.excerpt} »</blockquote>
        </div>
      ) : null })()}
      {m.a.sources.length > 0 ? (
        <>
          <h3 className="mt-6 font-sans text-body font-semibold">{plural(m.a.sources.length, 'passage utilisé', 'passages utilisés')}</h3>
          <ol className="mt-2 divide-y divide-line/20">
            {m.a.sources.map((s) => (
              <li key={`${s.reportId}-${s.rank}`} className="grid grid-cols-[2rem_minmax(0,1fr)] py-2.5">
                <span className="font-semibold text-accent">[{s.rank}]</span>
                <div>
                  <button type="button" className="sh-link text-left" onClick={() => onOpen(s.reportId)}>{s.title}</button>
                  <blockquote className="mt-1 max-w-[70ch] text-muted">« {s.excerpt} »</blockquote>
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : <p className="mt-4 text-muted">Aucun rapport ne parle de ce sujet. Reformulez la question, ou écrivez une observation.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-note text-muted">Continuer :</span>
        {(m.a.sources.length > 0 ? FOLLOW_UPS : EXAMPLES).map((f) => (
          <button key={f} type="button" onClick={() => onAsk(f)} className="rounded-full bg-mist px-3 py-1.5 text-note text-fg hover:bg-raised">{f}</button>
        ))}
      </div>
    </article>
  )
}

function ReportDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const user = useSession((s) => s.user)
  const [report, setReport] = useState<ReportDetail | null>(null)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  useEffect(() => {
    let live = true
    getReport(id).then((r) => live && setReport(r)).catch((e) => live && setError(errorText(e, 'Ce rapport n’a pas pu être ouvert.')))
    return () => { live = false }
  }, [id])

  const canEdit = !!report && !!user && (user.role === 'ADMIN' || (!!report.authorEmail && report.authorEmail === user.email))

  const remove = async () => {
    if (!report || removing) return
    setRemoving(true)
    try {
      await deleteReport(report.id)
      onChanged()
      showToast('Rapport supprimé.', {
        label: 'Annuler',
        run: () => { void createReport(report.title, report.body, report.playerId ?? undefined).then(() => onChanged()).catch(() => showToast('Le rapport n’a pas pu être restauré.')) },
      })
      onClose()
    } catch (e) {
      setError(errorText(e, 'Le rapport n’a pas pu être supprimé.'))
      setRemoving(false)
    }
  }

  return (
    <Dialog title={report?.title ?? 'Rapport'} onClose={onClose}>
      {error ? <Alert tone="danger">{error}</Alert> : !report ? <LoadingRows rows={4} label="Chargement du rapport" className="h-6" /> : (
        <>
          <p className="text-note text-muted">
            {day(report.createdAt)}{report.authorEmail ? ` · ${report.authorEmail}` : ''}{report.updatedAt && report.updatedAt !== report.createdAt ? ` · modifié le ${day(report.updatedAt)}` : ''}
            {report.playerId ? <> · <Link className="sh-link" to={`/players/${report.playerId}`}>voir la fiche du joueur</Link></> : null}
          </p>
          <p className="mt-4 whitespace-pre-wrap leading-relaxed">{report.body}</p>
          {canEdit && (
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line/20 pt-4">
              <Link to={`?ecrire=1&modifier=${report.id}${report.playerId ? `&player=${report.playerId}` : ''}`} className="sh-btn inline-flex h-9 items-center rounded-full border border-line/45 px-3.5 text-note font-bold hover:border-accent">Modifier</Link>
              <Button size="sm" variant="danger" loading={removing} onClick={() => void remove()}>Supprimer</Button>
              <span className="text-note text-muted">Vous êtes l’auteur de ce rapport.</span>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}

const TEMPLATES: { key: string; label: string; title: string; body: (name: string) => string }[] = [
  { key: 'analyse', label: 'Analyse complète', title: 'Analyse complète', body: (n) => `Contexte du match\n\nPoints forts de ${n}\n- \n\nPoints à revoir\n- \n\nConclusion\n` },
  { key: 'match', label: 'Match observé', title: 'Compte rendu de match', body: (n) => `Match : \nAdversaire : \n\nObservations sur ${n}\n- Avec le ballon : \n- Sans le ballon : \n- Attitude : \n\nÀ revoir : \n` },
  { key: 'limites', label: 'Points forts et limites', title: 'Points forts et limites', body: (n) => `Points forts de ${n}\n- \n\nLimites observées\n- \n\nVerdict\n` },
  { key: 'gardien', label: 'Rapport gardien', title: 'Rapport gardien', body: (n) => `Jeu au pied de ${n}\n- \n\nSorties et jeu aérien\n- \n\nArrêts et placements\n- \n\nVerdict\n` },
  { key: 'jeune', label: 'Jeune à suivre', title: 'Jeune à suivre', body: (n) => `Pourquoi ${n} sort du lot\n- \n\nMarge de progression\n- \n\nProchaine étape\n` },
]

function WriteDialog({ reportId, playerId, modele, onClose, onSaved }: { reportId: number | null; playerId: number | null; modele: string; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [player, setPlayer] = useState<{ id: number; name: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(reportId !== null)
  const [original, setOriginal] = useState<{ playerId?: number | null } | null>(null)
  const [activeTemplate, setActiveTemplate] = useState<string | null>(null)

  useEffect(() => {
    if (!playerId) return
    let live = true
    getPlayer(playerId).then((p) => live && setPlayer({ id: p.id, name: p.name })).catch(() => undefined)
    return () => { live = false }
  }, [playerId])

  useEffect(() => {
    if (reportId === null) return
    let live = true
    getReport(reportId).then((r) => {
      if (!live) return
      setTitle(r.title); setBody(r.body); setOriginal({ playerId: r.playerId })
      if (r.playerId && !player) {
        getPlayer(r.playerId).then((p) => live && setPlayer({ id: p.id, name: p.name })).catch(() => undefined)
      }
      setLoading(false)
    }).catch((e) => { if (live) { setError(errorText(e, 'Le rapport n’a pas pu être chargé.')); setLoading(false) } })
    return () => { live = false }
    // once per report
  }, [reportId])

  // prefill a template once the player is known (only for a new report)
  const prefilled = useRef(false)
  useEffect(() => {
    if (reportId !== null || prefilled.current || !player) return
    const tpl = TEMPLATES.find((t) => t.key === modele)
    if (!tpl) return
    prefilled.current = true
    setActiveTemplate(tpl.key)
    setTitle(`${tpl.title} — ${player.name}`)
    setBody(tpl.body(player.name))
  }, [modele, player, reportId])

  const applyTemplate = (key: string) => {
    const tpl = TEMPLATES.find((t) => t.key === key)
    if (!tpl) return
    if ((title.trim() || body.trim()) && activeTemplate === null && !window.confirm('Remplacer le texte actuel par ce modèle ?')) return
    const name = player?.name ?? 'le joueur'
    setActiveTemplate(key)
    setTitle(`${tpl.title} — ${name}`)
    setBody(tpl.body(name))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) { setError('Donnez un titre et écrivez votre observation.'); return }
    setSaving(true); setError('')
    try {
      const pid = player?.id ?? original?.playerId ?? undefined
      if (reportId !== null) await updateReport(reportId, title.trim(), body.trim(), pid)
      else await createReport(title.trim(), body.trim(), pid)
      showToast(reportId !== null ? 'Rapport mis à jour et ré-indexé.' : 'Rapport enregistré. Copilot peut maintenant le citer.')
      onSaved()
    } catch (err) {
      setError(errorText(err, 'Le rapport n’a pas pu être enregistré.'))
      setSaving(false)
    }
  }

  return (
    <Dialog title={reportId !== null ? 'Modifier le rapport' : 'Écrire un rapport'} onClose={onClose} locked={saving}>
      {loading ? <LoadingRows rows={4} label="Chargement du rapport" className="h-6" /> : (
        <form onSubmit={submit} noValidate className="grid gap-4">
          {reportId === null && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Modèles de rapport">
              <span className="mr-1 text-note text-muted">Modèle :</span>
              {TEMPLATES.map((t) => (
                <button key={t.key} type="button" onClick={() => applyTemplate(t.key)} aria-pressed={activeTemplate === t.key}
                  className={cx('rounded-full px-3 py-1 text-note font-semibold', activeTemplate === t.key ? 'bg-accent text-bg' : 'bg-mist text-fg hover:bg-raised')}>{t.label}</button>
              ))}
            </div>
          )}
          {player ? (
            <p className="flex items-center justify-between gap-3 rounded-control bg-mist px-3 py-2">
              <span>Joueur : <strong className="font-semibold">{player.name}</strong></span>
              {reportId === null && <button type="button" className="sh-link text-note" onClick={() => setPlayer(null)}>Changer</button>}
            </p>
          ) : <PlayerSearch label="Joueur observé (facultatif)" onPick={(p) => setPlayer({ id: p.id, name: p.name })} />}
          <label className="grid gap-1.5"><span className="sh-label">Titre</span>
            <input className="sh-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Match à domicile, 17e journée" /></label>
          <label className="grid gap-1.5"><span className="sh-label">Observation</span>
            <textarea className="sh-input min-h-44 resize-y" value={body} maxLength={50000} onChange={(e) => setBody(e.target.value)}
              placeholder="Le contexte du match, ce que le joueur a fait, ses points forts, ses limites, ce qu’il faut revoir." /></label>
          <p className="-mt-1 text-note text-muted">Le rapport est indexé pour le Copilot dès l’enregistrement. Les citations renvoient vers ce texte.</p>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
            <Button type="submit" loading={saving}>{reportId !== null ? 'Enregistrer les modifications' : 'Enregistrer le rapport'}</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
