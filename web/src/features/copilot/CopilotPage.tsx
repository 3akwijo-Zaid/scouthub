import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import { getPlayer, type Player, type PlayerHit } from '@/features/players/api'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { toApiError } from '@/lib/api'
import { day, num, playerLine, plural } from '@/lib/format'
import { Alert, Button, cx, Dialog, EmptyState, ErrorState, Icon, LoadingRows, PageHeader, PlayerPhoto, showToast } from '@/ui'
import {
  askCopilot, createReport, deleteReport, getCopilotProvider, getReport, listReports, setCopilotProvider, updateReport,
  type CopilotAnswer, type CopilotProvider, type CopilotSource, type ReportDetail, type ReportSummary,
} from './api'
import { mentionedPlayers } from './mentions'
import { PlayerCard } from './PlayerCard'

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

interface Message { q: string; a: CopilotAnswer; players?: PlayerHit[] }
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
  if (status === 503) return `${known || fallback} Le service de rédaction (modèle) est peut-être arrêté : prévenez l’administrateur.`
  return known || fallback
}

/**
 * Scout Copilot, chat-first: the conversation is the page, the report library lives in a
 * drawer, and reports can be read, written and imported from PDF. The URL can still open a
 * report (?rapport=3), the form (?ecrire=1&player=12&modele=analyse) or the library (?rapports=1).
 */
export function CopilotPage() {
  const [params, setParams] = useSearchParams()
  const [reportCount, setReportCount] = useState<number | null>(null)
  const [countError, setCountError] = useState('')
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const [threads, setThreads] = useState<Thread[]>(() => readJson<Thread[]>(THREADS_KEY, []))
  const [threadId, setThreadId] = useState<string | null>(null)
  const [saved, setSaved] = useState<string[]>(() => readJson<string[]>(SAVED_KEY, []))
  const threadEnd = useRef<HTMLDivElement>(null)

  useEffect(() => { writeJson(THREADS_KEY, threads.slice(0, 20)) }, [threads])
  useEffect(() => { writeJson(SAVED_KEY, saved) }, [saved])

  const refreshCount = useCallback(async () => {
    setCountError('')
    try {
      const page = await listReports()
      setReportCount(page.totalItems)
    } catch (e) {
      setCountError(errorText(e, 'Les rapports n’ont pas pu être chargés.'))
    }
  }, [])
  useEffect(() => { void refreshCount() }, [refreshCount])

  const thread = threads.find((t) => t.id === threadId) ?? null
  const messages = thread?.messages ?? []

  const ask = async (text: string) => {
    const clean = text.trim()
    if (!clean || asking) return
    setAsking(true); setAskError('')
    try {
      const detected = await mentionedPlayers(clean).catch(() => [] as PlayerHit[])
      const answer = await askCopilot(clean, detected[0]?.id)
      const existing = threadId ? threads.find((t) => t.id === threadId) : null
      const id = existing?.id ?? `t${Date.now()}`
      const title = existing?.title && existing.messages.length > 0 ? existing.title : clean.slice(0, 60)
      const next: Thread = existing
        ? { ...existing, messages: [...existing.messages, { q: clean, a: answer, players: detected }] }
        : { id, title, createdAt: new Date().toISOString(), messages: [{ q: clean, a: answer, players: detected }] }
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
    const n = new URLSearchParams()
    if (params.has('ecrire')) n.set('ecrire', '1')
    if (params.has('rapports')) n.set('rapports', '1')
    setParams(n, { replace: true })
  }
  const deleteThread = (id: string) => {
    const before = threads
    setThreads((prev) => prev.filter((t) => t.id !== id))
    if (threadId === id) setThreadId(null)
    showToast('Conversation supprimée.', { label: 'Annuler', run: () => setThreads(before) })
  }

  const reading = Number(params.get('rapport')) || null
  const writing = params.has('ecrire')
  const reportsOpen = params.has('rapports')
  const close = () => setParams({}, { replace: true })
  const openReports = () => setParams({ rapports: '1' }, { replace: true })
  // params compose: the drawer stays open under a report, a report closes back to it
  const openReport = (id: number) => { const n = new URLSearchParams(params); n.set('rapport', String(id)); setParams(n) }
  const closeReport = () => { const n = new URLSearchParams(params); n.delete('rapport'); setParams(n, { replace: true }) }
  const empty = reportCount === 0 && !countError
  const editingId = Number(params.get('modifier')) || null

  return (
    <>
      <PageHeader title="Copilot" lead="Posez une question : il répond uniquement avec ce que vos scouts ont écrit, cite les passages et garde vos conversations."
        actions={<>
          <ProviderButton />
          <Button variant="secondary" onClick={openReports}>Rapports{reportCount ? ` (${num(reportCount)})` : ''}</Button>
          <Button variant="secondary" onClick={() => setParams({ ecrire: '1' })}>Écrire un rapport</Button>
        </>} />

      {empty ? (
        <EmptyState title="Aucun rapport à interroger" action={<Button onClick={() => setParams({ ecrire: '1' })}>Écrire un rapport</Button>}>
          {countError || 'Écrivez une première observation, ou importez un PDF : Copilot pourra ensuite y répondre.'}
        </EmptyState>
      ) : reportCount === null && !countError ? (
        <LoadingRows rows={3} label="Chargement des rapports" className="h-6" />
      ) : (
        <div className="mx-auto w-full max-w-3xl">
          {threads.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Conversations">
              <button type="button" onClick={newThread}
                className="rounded-full border border-dashed border-line/50 px-3 py-1.5 text-note font-semibold text-muted hover:border-accent hover:text-fg">
                + Nouvelle
              </button>
              {threads.map((t) => (
                <span key={t.id} className="group inline-flex items-center gap-0.5 rounded-full bg-mist">
                  <button type="button" onClick={() => { setThreadId(t.id); setAskError('') }} aria-current={threadId === t.id || undefined}
                    className={cx('max-w-[14rem] truncate rounded-full px-3 py-1.5 text-note font-semibold', threadId === t.id ? 'bg-accent text-bg' : 'text-fg hover:bg-raised')}>
                    {t.title}
                  </button>
                  <button type="button" aria-label={`Supprimer la conversation ${t.title}`} onClick={() => deleteThread(t.id)}
                    className="mr-0.5 grid h-5 w-5 place-items-center rounded-full text-muted opacity-0 hover:text-fg focus-visible:opacity-100 group-hover:opacity-100"><Icon name="close" className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}

          {messages.length === 0 && !asking && (
            <div className="mt-10">
              <p className="text-note font-semibold uppercase tracking-[0.14em] text-muted">Essayez de demander</p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {EXAMPLES.map((t) => (
                  <button key={t} type="button" onClick={() => void ask(t)}
                    className="rounded-panel border border-line/25 bg-surface p-4 text-left text-note font-medium leading-snug text-fg/90 transition-colors hover:border-accent hover:text-fg">
                    {t}
                  </button>
                ))}
              </div>
              {saved.length > 0 && <SavedChips saved={saved} onPick={(s) => { setQuestion(s); void ask(s) }} onRemove={(s) => setSaved((prev) => prev.filter((x) => x !== s))} />}
            </div>
          )}

          <div className="mt-2" aria-live="polite" aria-busy={asking}>
            {messages.map((m, i) => (
              <div key={`${i}-${m.q}`} className="mt-8 first:mt-4">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-raised px-4 py-2.5 text-[0.95rem] font-medium leading-snug">{m.q}</p>
                <AnswerBlock message={m} onAsk={(t) => { setQuestion(t); void ask(t) }} onOpen={openReport} />
              </div>
            ))}
            {asking && (
              <div className="mt-6 flex items-center gap-3 text-note text-muted" role="status">
                <span className="flex gap-1" aria-hidden="true">
                  <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.3s]" />
                  <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.15s]" />
                  <i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent" />
                </span>
                Lecture des rapports et rédaction de la réponse…
              </div>
            )}
            {askError && <div className="mt-4"><Alert tone="danger">{askError}</Alert></div>}
            <div ref={threadEnd} />
          </div>

          {countError && <div className="mt-4"><Alert tone="danger">{countError}</Alert></div>}

          <form onSubmit={submit} className="sticky bottom-20 z-10 mt-8 rounded-panel border border-line/30 bg-surface/95 p-3 shadow-[0_16px_40px_rgb(0_0_0/.35)] backdrop-blur-md md:bottom-4">
            <label htmlFor="question" className="sr-only">Votre question{thread ? `, conversation ${thread.title}` : ''}</label>
            <textarea id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} rows={2}
              className="w-full resize-none border-0 bg-transparent text-base leading-relaxed outline-none placeholder:text-muted"
              placeholder={messages.length > 0 ? 'Poser une question de suivi…' : 'Posez votre question sur les rapports…'}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit() }} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {saved.length === 0 && question.trim() && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => {
                    const t = question.trim()
                    setSaved((prev) => prev.includes(t) ? prev : [t, ...prev].slice(0, 12))
                    showToast('Question enregistrée.')
                  }}>Enregistrer</Button>
                )}
                <span className="hidden text-note text-muted sm:inline">⌘/Ctrl + Entrée pour envoyer</span>
              </div>
              <Button type="submit" size="sm" loading={asking} disabled={!question.trim()}>{asking ? 'Réflexion…' : 'Demander'}</Button>
            </div>
          </form>
        </div>
      )}

      {reportsOpen && <ReportsDrawer onClose={close} onOpenReport={openReport} />}
      {reading !== null && !writing && <ReportDialog key={reading} id={reading} onClose={closeReport} onChanged={() => void refreshCount()} onOpenReport={openReport} />}
      {writing && <WriteDialog reportId={editingId} playerId={Number(params.get('player')) || null} modele={params.get('modele') ?? ''}
        onClose={close} onSaved={() => { close(); void refreshCount() }} />}
    </>
  )
}

/** Toggles the chat provider for everyone until the backend restarts: local Ollama or Groq. */
function ProviderButton() {
  const [state, setState] = useState<CopilotProvider | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    getCopilotProvider().then((p) => { if (live) setState(p) }).catch(() => {})
    return () => { live = false }
  }, [])
  if (!state) return null
  const groq = state.provider === 'groq'
  const next = groq ? 'ollama' : 'groq'
  const blocked = !groq && !state.groqAvailable
  return (
    <Button variant="secondary" loading={busy} disabled={blocked}
      title={blocked ? 'Groq nécessite GROQ_API_KEY côté serveur' : `Modèle de réponse : ${groq ? 'Groq' : 'local (Ollama)'} — cliquer pour changer jusqu’au prochain redémarrage`}
      onClick={async () => {
        setBusy(true)
        try {
          setState(await setCopilotProvider(next))
        } catch (e) {
          showToast(errorText(e, 'Le fournisseur n’a pas pu être changé.'))
        } finally {
          setBusy(false)
        }
      }}>
      {groq ? 'IA : Groq' : 'IA : Local'}
    </Button>
  )
}

function SavedChips({ saved, onPick, onRemove }: { saved: string[]; onPick: (s: string) => void; onRemove: (s: string) => void }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Questions enregistrées">
      <span className="text-note text-muted">Vos questions :</span>
      {saved.map((s) => (
        <span key={s} className="inline-flex items-center gap-1 rounded-full bg-mist py-1 pl-3 pr-1 text-note">
          <button type="button" className="max-w-[16rem] truncate text-left hover:text-accent" onClick={() => onPick(s)}>{s}</button>
          <button type="button" aria-label={`Supprimer la question ${s}`} onClick={() => onRemove(s)} className="grid h-5 w-5 place-items-center rounded-full text-muted hover:text-fg"><Icon name="close" className="h-3 w-3" /></button>
        </span>
      ))}
    </div>
  )
}

function AnswerBlock({ message: m, onAsk, onOpen }: { message: Message; onAsk: (q: string) => void; onOpen: (id: number) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const parts = m.a.answer.split(/(\[\d+\])/g)
  return (
    <article className="mt-3 max-w-[70ch]">
      {m.players != null && m.players.length > 0 && (
        <div className="mb-3">
          <h3 className="text-note font-bold uppercase tracking-[0.12em] text-muted">{plural(m.players.length, 'Joueur repéré', 'Joueurs repérés')}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {m.players.map((p) => <div key={p.id} className="w-56 max-w-full"><PlayerCard player={p} compact /></div>)}
          </div>
        </div>
      )}
      <p className="whitespace-pre-wrap text-[1.0625rem] leading-relaxed">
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
      {expanded != null && (() => { const s = m.a.sources.find((x) => x.rank === expanded); return s ? <SourceCard source={s} onOpen={onOpen} /> : null })()}
      {m.a.sources.length > 0 ? (
        <>
          <h3 className="mt-6 text-note font-bold uppercase tracking-[0.12em] text-muted">{plural(m.a.sources.length, 'passage cité', 'passages cités')}</h3>
          <ol className="mt-3 grid gap-2">
            {m.a.sources.map((s) => <li key={`${s.reportId}-${s.rank}`}><SourceCard source={s} onOpen={onOpen} /></li>)}
          </ol>
        </>
      ) : <p className="mt-4 text-muted">Aucun rapport ne parle de ce sujet. Reformulez la question, ou écrivez une observation.</p>}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="text-note text-muted">Continuer :</span>
        {(m.a.sources.length > 0 ? FOLLOW_UPS : EXAMPLES).map((f) => (
          <button key={f} type="button" onClick={() => onAsk(f)} className="rounded-full bg-mist px-3 py-1.5 text-note text-fg hover:bg-raised">{f}</button>
        ))}
      </div>
    </article>
  )
}

function SourceCard({ source: s, onOpen }: { source: CopilotSource; onOpen: (id: number) => void }) {
  return (
    <div className="rounded-panel border border-line/20 bg-mist/40 p-3.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-sm font-black text-accent">[{s.rank}]</span>
        <button type="button" className="sh-link text-left font-semibold" onClick={() => onOpen(s.reportId)}>{s.title}</button>
        <span className="ml-auto text-note text-muted">perinence {Math.round(s.score * 100)} %</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-note text-muted">
        <button type="button" className="sh-link" onClick={() => onOpen(s.reportId)}>Ouvrir le rapport</button>
      </div>
      {s.playerId != null && <div className="mt-2 max-w-xs"><SourcePlayerCard id={s.playerId} /></div>}
      <blockquote className="mt-2 border-l-2 border-accent/40 pl-3 text-[0.95rem] leading-relaxed text-fg/85">« {s.excerpt} »</blockquote>
    </div>
  )
}

/** Full player behind a citation, fetched once per session then shown as a card. */
const players = new Map<number, Promise<Player>>()
function fetchPlayer(id: number): Promise<Player> {
  let p = players.get(id)
  if (!p) {
    p = getPlayer(id)
    p.catch(() => players.delete(id))
    players.set(id, p)
  }
  return p
}

function SourcePlayerCard({ id }: { id: number }) {
  const [player, setPlayer] = useState<Player | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetchPlayer(id).then((p) => { if (live) setPlayer(p) }).catch(() => { if (live) setPlayer(null) })
    return () => { live = false }
  }, [id])
  if (player === undefined) return <div className="h-[3.25rem] animate-pulse rounded-xl bg-mist/60" aria-hidden="true" />
  if (player === null) return <Link to={`/players/${id}`} className="sh-link text-note">Voir la fiche joueur</Link>
  return <PlayerCard player={player} compact />
}

/** The report library as a slide-over: search, then the list. Opens a report on top of it. */
function ReportsDrawer({ onClose, onOpenReport }: { onClose: () => void; onOpenReport: (id: number) => void }) {
  const [q, setQ] = useState('')
  const [reports, setReports] = useState<ReportSummary[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => {
      setError('')
      listReports(q).then((p) => { setReports(p.content); setTotal(p.totalItems) })
        .catch((e) => setError(errorText(e, 'Les rapports n’ont pas pu être chargés.')))
    }, q ? 250 : 0)
    return () => clearTimeout(t)
  }, [q, retry])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40">
      <button type="button" aria-label="Fermer la bibliothèque de rapports" onClick={onClose} className="sh-fade absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
      <aside aria-label="Rapports" className="sh-drawer absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line/30 bg-surface shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-line/20 px-5 py-4">
          <div>
            <h2 className="text-section">Rapports</h2>
            <p className="text-note text-muted">{total ? `${num(total)} au total` : 'La mémoire du Copilot'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-10 w-10 place-items-center rounded-control text-muted hover:bg-mist hover:text-fg"><Icon name="close" /></button>
        </div>
        <div className="border-b border-line/20 px-5 py-3">
          <label className="relative block">
            <span className="sr-only">Chercher dans les rapports</span>
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input type="search" className="sh-input !h-9 !pl-9 !text-note" placeholder="Chercher titre ou contenu…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {error ? <div className="p-3"><ErrorState onRetry={() => setRetry((r) => r + 1)}>{error}</ErrorState></div>
            : reports === null ? <LoadingRows rows={6} label="Chargement des rapports" className="h-6" />
              : reports.length === 0 ? <p className="p-4 text-note text-muted">{q ? 'Aucun rapport ne correspond.' : 'Rien pour l’instant.'}</p> : (
                <ul className="divide-y divide-line/15">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => onOpenReport(r.id)} className="w-full rounded-control px-2 py-3 text-left hover:bg-mist">
                        <span className="block truncate font-semibold">{r.title}</span>
                        <span className="mt-0.5 block text-note text-muted">
                          {day(r.updatedAt ?? r.createdAt)}{r.authorEmail ? ` · ${r.authorEmail.split('@')[0]}` : ''} · {plural(r.chunks, 'passage indexé', 'passages indexés')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          {reports !== null && total > reports.length && <p className="px-3 py-3 text-note text-muted">Les {reports.length} plus récents.</p>}
        </div>
      </aside>
    </div>
  )
}

function ReportDialog({ id, onClose, onChanged, onOpenReport }: { id: number; onClose: () => void; onChanged: () => void; onOpenReport: (id: number) => void }) {
  const user = useSession((s) => s.user)
  const [report, setReport] = useState<ReportDetail | null>(null)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const [related, setRelated] = useState<ReportSummary[]>([])
  useEffect(() => {
    let live = true
    getReport(id).then((r) => live && setReport(r)).catch((e) => live && setError(errorText(e, 'Ce rapport n’a pas pu être ouvert.')))
    return () => { live = false }
  }, [id])
  // other reports on the same player, for context around this one
  useEffect(() => {
    if (report?.playerId == null) { setRelated([]); return }
    let live = true
    listReports(undefined, report.playerId)
      .then((p) => live && setRelated(p.content.filter((r) => r.id !== report.id).slice(0, 6)))
      .catch(() => live && setRelated([]))
    return () => { live = false }
  }, [report?.id, report?.playerId])

  const canEdit = !!report && !!user && (user.role === 'ADMIN' || (!!report.authorEmail && report.authorEmail === user.email))
  const sections = report ? reportSections(report.body) : []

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
    <Dialog wide title={report?.title ?? 'Rapport'} onClose={onClose}>
      {error ? <Alert tone="danger">{error}</Alert> : !report ? <LoadingRows rows={4} label="Chargement du rapport" className="h-6" /> : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-note text-muted">
            <span>{day(report.createdAt)}{report.updatedAt && report.updatedAt !== report.createdAt ? ` · modifié le ${day(report.updatedAt)}` : ''}</span>
            {report.authorEmail && <span>par {report.authorEmail.split('@')[0]}</span>}
            <span>{plural(report.chunks, 'passage indexé', 'passages indexés')}</span>
          </div>
          {report.playerId != null && <ReportPlayerCard id={report.playerId} />}
          {sections.length > 1 && (
            <nav aria-label="Sommaire du rapport" className="mt-4 flex flex-wrap gap-1.5">
              {sections.map((s) => (
                <button key={s.anchor} type="button" onClick={() => document.getElementById(s.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="rounded-full bg-mist px-2.5 py-1 text-note font-semibold text-muted transition-colors hover:bg-raised hover:text-fg">
                  {s.text}
                </button>
              ))}
            </nav>
          )}
          <ReportBody body={report.body} />
          {related.length > 0 && (
            <div className="mt-7 border-t border-line/20 pt-4">
              <p className="text-note font-bold uppercase tracking-[0.12em] text-muted">Aussi sur ce joueur</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {related.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => onOpenReport(r.id)} className="rounded-full bg-mist px-3 py-1.5 text-note font-semibold text-fg/90 hover:bg-raised">{r.title}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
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

const playerCache = new Map<number, Player | null>()

/** The player a report is about, as a showcase card: photo, name, role, club, age. */
function ReportPlayerCard({ id }: { id: number }) {
  const [p, setP] = useState<Player | null | undefined>(() => playerCache.get(id))
  useEffect(() => {
    if (p !== undefined) return
    let live = true
    getPlayer(id).then((r) => { playerCache.set(id, r); if (live) setP(r) })
      .catch(() => { playerCache.set(id, null); if (live) setP(null) })
    return () => { live = false }
  }, [id, p])
  if (p === undefined) return <div className="mt-3 h-20 animate-pulse rounded-panel bg-mist/60" />
  if (p === null) return <p className="mt-3 text-note"><Link className="sh-link" to={`/players/${id}`}>Voir la fiche du joueur</Link></p>
  return (
    <Link to={`/players/${id}`} className="mt-3 flex w-fit items-center gap-3 rounded-panel border border-line/25 bg-mist/50 py-2 pl-2 pr-4 transition-colors hover:border-accent">
      <PlayerPhoto id={p.id} name={p.name} size="lg" />
      <span className="min-w-0">
        <span className="block truncate font-display text-lg font-bold leading-tight">{p.name}</span>
        <span className="block truncate text-note text-muted">{playerLine(p) || 'Voir la fiche'}</span>
      </span>
      <Icon name="next" className="h-4 w-4 shrink-0 text-muted" />
    </Link>
  )
}

const IMAGE_LINE = /^!\[[^\]]*\]\([^)]*\)\s*$/
const IMAGE_ANY = /!\[([^\]]*)\]\(([^)]*)\)/g

/** Labels the report builder writes; rendered as section headings when they stand alone. */
const SECTION_LABELS = () => new Set([...AREAS.map((a) => a.label), 'Captures'])

/** A short line with no closing punctuation, followed by list items or quotes, is a heading. */
function looksLikeHeading(line: string, rest: string[], labels: Set<string>): boolean {
  if (labels.has(line)) return true
  if (line.length > 48 || /[.!?…:]$/.test(line) || line.split(' ').length > 9) return false
  return rest.length > 0 && rest.every((l) => l.startsWith('- ') || l.startsWith('«'))
}

function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h3 id={id} className="flex scroll-mt-6 items-center gap-2.5 text-note font-bold uppercase tracking-[0.14em] text-muted">
      <span aria-hidden="true" className="h-3.5 w-1 rounded-full bg-accent" />
      {children}
    </h3>
  )
}

interface ReportBlock { heading: string | null; anchor: string; lines: string[] }

/** Splits a report body into blocks, detecting the heading each block may start with. */
function reportBlocks(body: string): ReportBlock[] {
  const labels = SECTION_LABELS()
  return body.split(/\n{2,}/).flatMap((block, i) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    if (lines.length === 0) return []
    const heading = looksLikeHeading(lines[0], lines.slice(1), labels) ? lines[0] : null
    return [{ heading, anchor: `rsec-${i}`, lines: heading ? lines.slice(1) : lines }]
  })
}

/** The sections of a report, for the index shown above it. */
function reportSections(body: string): { anchor: string; text: string }[] {
  return reportBlocks(body).flatMap((b) => (b.heading ? [{ anchor: b.anchor, text: b.heading }] : []))
}

/** Renders the report's structure: section headings, paragraphs, "- " runs as lists,
 *  "« …" runs as quotes, and ![...](...) lines — including attached screenshots — as images. */
function ReportBody({ body }: { body: string }) {
  const out: ReactNode[] = []
  reportBlocks(body).forEach((block, i) => {
    const { heading, anchor, lines } = block
    const key = i
    if (heading) out.push(<SectionTitle key={`h${key}`} id={anchor}>{heading}</SectionTitle>)
    if (lines.length === 0) return
    if (lines.every((l) => IMAGE_LINE.test(l))) {
      out.push(
        <div key={key} className="grid gap-3 sm:grid-cols-2">
          {lines.map((l, j) => {
            const src = /\(([^)]*)\)/.exec(l)?.[1] ?? ''
            return <img key={j} src={src} alt="Capture jointe au rapport" className="w-full rounded-panel border border-line/25 object-cover" />
          })}
        </div>,
      )
    } else if (lines.every((l) => l.startsWith('- '))) {
      out.push(
        <ul key={key} className="grid list-disc gap-1.5 pl-5 leading-relaxed marker:text-accent">
          {lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}
        </ul>,
      )
    } else if (lines.every((l) => l.startsWith('«'))) {
      out.push(
        <div key={key} className="grid gap-2.5">
          {lines.map((l, j) => (
            <blockquote key={j} className="border-l-2 border-accent/50 pl-4 text-fg/90 first:rounded-r-panel">{l}</blockquote>
          ))}
        </div>,
      )
    } else {
      out.push(<p key={key} className="whitespace-pre-wrap leading-[1.8] text-fg/90">{renderInline(lines.join('\n'))}</p>)
    }
  })
  return <div className="mt-6 grid max-w-[72ch] gap-5">{out}</div>
}

function renderInline(text: string) {
  return text.split(IMAGE_ANY).map((part, i) => {
    // split with a capture group alternates: text, alt, src, text, alt, src…
    if (i % 3 === 2) return <img key={i} src={part} alt="Capture jointe au rapport" className="my-2 block max-h-96 w-auto max-w-full rounded-panel border border-line/25" />
    if (i % 3 === 1) return null
    return <span key={i}>{part}</span>
  })
}

type AreaKey = 'contexte' | 'balle' | 'sans-ballon' | 'tactique' | 'mental' | 'physique' | 'points-forts' | 'limites' | 'moments' | 'verdict' | 'libre'

/** The areas a scout can explore; each enabled one becomes a titled section of the report. */
const AREAS: { key: AreaKey; label: string; hint: string; placeholder: string }[] = [
  { key: 'contexte', label: 'Contexte', hint: 'match, adversaire, minute, enjeu', placeholder: 'Ex. déplacement à Villarreal, 63e minute, match nul 1-1…' },
  { key: 'balle', label: 'Avec le ballon', hint: 'actions, passes, dribbles, tirs', placeholder: 'Ce qu’il a fait balle au pied : actions décisives, justesse technique, choix.' },
  { key: 'sans-ballon', label: 'Sans le ballon', hint: 'défense, pressing, duels', placeholder: 'Repositionnement, pressing, duels, impact défensif.' },
  { key: 'tactique', label: 'Tactique', hint: 'lecture du jeu, placements', placeholder: 'Compréhension du jeu, liens avec les coéquipiers, ajustements.' },
  { key: 'mental', label: 'Mental & attitude', hint: 'composure, communications', placeholder: 'Attitude, gestion de la pression, communications, leadership.' },
  { key: 'physique', label: 'Physique', hint: 'vitesse, duels aériens, endurance', placeholder: 'Vitesse, puissance, jeu aérien, endurance.' },
  { key: 'points-forts', label: 'Points forts', hint: 'ce qui a le plus marqué', placeholder: 'Les traits qui ont le plus marqué pendant la période observée.' },
  { key: 'limites', label: 'Limites & à revoir', hint: 'ce qui a freiné sa perf', placeholder: 'Ce qui a limité sa performance, points à travailler.' },
  { key: 'moments', label: 'Moments marquants', hint: 'citations et actions fortes', placeholder: 'Une action ou une phrase par ligne, préfixée par « pour la citer :\n« Il a demandé le ballon en permanence. »' },
  { key: 'verdict', label: 'Verdict & suite', hint: 'évaluation, prochaine étape', placeholder: 'Votre évaluation et ce qu’il faut faire ensuite (revoir, suivre, intégrer).' },
  { key: 'libre', label: 'Notes libres', hint: 'tout ce qui ne rentre pas ailleurs', placeholder: 'Observations libres, impressions, tout ce qui ne rentre pas dans les autres zones.' },
]

/** Presets pick a starting set of areas for the kind of note being written. */
const PRESETS: { key: string; label: string; title: string; areas: AreaKey[] }[] = [
  { key: 'match', label: 'Match observé', title: 'Compte rendu de match', areas: ['contexte', 'balle', 'sans-ballon', 'mental', 'moments', 'verdict'] },
  { key: 'entrainement', label: 'Entraînement', title: 'Note d’entraînement', areas: ['contexte', 'physique', 'points-forts', 'limites', 'verdict'] },
  { key: 'tournoi', label: 'Tournoi', title: 'Note de tournoi', areas: ['contexte', 'mental', 'moments', 'verdict'] },
  { key: 'suivi', label: 'Suivi long terme', title: 'Suivi long terme', areas: ['points-forts', 'limites', 'verdict', 'libre'] },
  { key: 'gardien', label: 'Rapport gardien', title: 'Rapport gardien', areas: ['contexte', 'balle', 'sans-ballon', 'physique', 'points-forts', 'limites', 'verdict'] },
  { key: 'complet', label: 'Analyse complète', title: 'Analyse complète', areas: AREAS.map((a) => a.key) },
]

/** Older links used these preset keys. */
const PRESET_ALIASES: Record<string, string> = { analyse: 'complet', limites: 'suivi', jeune: 'suivi' }

const MAX_SHOTS = 6

function WriteDialog({ reportId, playerId, modele, onClose, onSaved }: { reportId: number | null; playerId: number | null; modele: string; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [areas, setAreas] = useState<Partial<Record<AreaKey, string>>>({})
  const [shots, setShots] = useState<string[]>([])
  const [player, setPlayer] = useState<Player | null>(null)
  const [saving, setSaving] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(reportId !== null)
  const [original, setOriginal] = useState<{ playerId?: number | null } | null>(null)
  const [activePreset, setActivePreset] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const shotRef = useRef<HTMLInputElement>(null)

  const assembled = AREAS
    .filter((a) => areas[a.key]?.trim())
    .map((a) => `${a.label}\n\n${areas[a.key]!.trim()}`)
  if (shots.length > 0) assembled.push(`Captures\n\n${shots.map((u) => `![Capture](${u})`).join('\n')}`)
  const body = assembled.join('\n\n')

  useEffect(() => {
    if (!playerId) return
    let live = true
    getPlayer(playerId).then((p) => live && setPlayer(p)).catch(() => undefined)
    return () => { live = false }
  }, [playerId])

  useEffect(() => {
    if (reportId === null) return
    let live = true
    getReport(reportId).then((r) => {
      if (!live) return
      setTitle(r.title); setOriginal({ playerId: r.playerId })
      // screenshots attached to the report come back as image lines; the rest is free text
      const imgs = [...r.body.matchAll(/!\[[^\]]*\]\(\s*(data:image\/[^)\s]+)\s*\)/g)].map((m) => m[1])
      const text = r.body.replace(/!?\[[^\]]*\]\(\s*data:image\/[^)\s]+\s*\)/g, '').replace(/\n{3,}/g, '\n\n').trim()
      setShots(imgs.slice(0, MAX_SHOTS))
      setAreas(text ? { libre: text } : {})
      if (r.playerId) {
        getPlayer(r.playerId).then((p) => live && setPlayer(p)).catch(() => undefined)
      }
      setLoading(false)
    }).catch((e) => { if (live) { setError(errorText(e, 'Le rapport n’a pas pu être chargé.')); setLoading(false) } })
    return () => { live = false }
    // once per report
  }, [reportId])

  // apply a preset once the player is known (only for a new report opened with ?modele=)
  const prefilled = useRef(false)
  useEffect(() => {
    if (reportId !== null || prefilled.current || !player || !modele) return
    const preset = PRESETS.find((t) => t.key === (PRESET_ALIASES[modele] ?? modele))
    if (!preset) return
    prefilled.current = true
    applyPreset(preset.key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modele, player, reportId])

  const applyPreset = (key: string) => {
    const preset = PRESETS.find((t) => t.key === key)
    if (!preset) return
    const hasContent = Object.values(areas).some((v) => v?.trim()) || shots.length > 0 || title.trim()
    if (hasContent && activePreset === null && !window.confirm('Remplacer les zones actuelles par ce parcours ?')) return
    setActivePreset(key)
    setAreas(Object.fromEntries(preset.areas.map((k) => [k, ''])))
    setTitle(`${preset.title} — ${player?.name ?? 'équipe'}`)
  }

  const toggleArea = (key: AreaKey) => {
    setActivePreset(null)
    setAreas((prev) => {
      const next = { ...prev }
      if (next[key] === undefined) next[key] = ''
      else delete next[key]
      return next
    })
  }

  const addShot = (file: File) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, 1200 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      setShots((prev) => [...prev, canvas.toDataURL('image/jpeg', 0.72)].slice(0, MAX_SHOTS))
    }
    img.onerror = () => { URL.revokeObjectURL(url); showToast('Cette image n’a pas pu être lue.') }
    img.src = url
  }

  const importPdf = async (file: File) => {
    if (pdfBusy) return
    setPdfBusy(true)
    try {
      const { extractPdfText } = await import('./pdf')
      const { text, pages } = await extractPdfText(file)
      if (!text.trim()) {
        showToast('Aucun texte trouvé dans ce PDF (scan sans couche texte ?).')
        return
      }
      setActivePreset(null)
      setAreas((prev) => ({ ...prev, libre: `${prev.libre ? `${prev.libre.replace(/\s+$/, '')}\n\n` : ''}${text}` }))
      showToast(`${plural(pages, 'page importée', 'pages importées')} : structurée dans « Notes libres », déplacez-la si besoin.`)
    } catch {
      showToast('Ce PDF n’a pas pu être lu.')
    } finally {
      setPdfBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) { setError('Donnez un titre et remplissez au moins une zone.'); return }
    if (body.length > 50000) { setError('Le rapport dépasse 50 000 caractères, allégez-le.'); return }
    setSaving(true); setError('')
    try {
      const pid = player?.id ?? original?.playerId ?? undefined
      if (reportId !== null) await updateReport(reportId, title.trim(), body, pid)
      else await createReport(title.trim(), body, pid)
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
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Parcours de rapport">
              <span className="mr-1 text-note text-muted">Parcours :</span>
              {PRESETS.map((t) => (
                <button key={t.key} type="button" onClick={() => applyPreset(t.key)} aria-pressed={activePreset === t.key}
                  className={cx('rounded-full px-3 py-1 text-note font-semibold', activePreset === t.key ? 'bg-accent text-bg' : 'bg-mist text-fg hover:bg-raised')}>{t.label}</button>
              ))}
            </div>
          )}
          {player ? (
            <div className="flex items-center gap-3 rounded-control bg-mist px-3 py-2">
              <PlayerPhoto id={player.id} name={player.name} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{player.name}</span>
                <span className="block truncate text-note text-muted">{playerLine(player)}</span>
              </span>
              {reportId === null && <button type="button" className="sh-link shrink-0 text-note" onClick={() => setPlayer(null)}>Changer</button>}
            </div>
          ) : <PlayerSearch label="Joueur observé (facultatif)" onPick={setPlayer} />}
          <label className="grid gap-1.5"><span className="sh-label">Titre</span>
            <input className="sh-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Match à domicile, 17e journée" /></label>

          <div>
            <p className="sh-label">Zones à explorer</p>
            <p className="mt-0.5 text-note text-muted">Cochez les aspects à couvrir : chacun devient une section du rapport.</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Zones du rapport">
              {AREAS.map((a) => {
                const on = areas[a.key] !== undefined
                return (
                  <button key={a.key} type="button" onClick={() => toggleArea(a.key)} aria-pressed={on}
                    className={cx('rounded-full border px-3 py-1.5 text-note font-semibold transition-colors',
                      on ? 'border-accent bg-accent/15 text-fg' : 'border-line/30 text-muted hover:border-accent/60 hover:text-fg')}>
                    {a.label}
                  </button>
                )
              })}
            </div>
          </div>

          {AREAS.filter((a) => areas[a.key] !== undefined).map((a) => (
            <label key={a.key} className="grid gap-1.5 rounded-panel border border-line/25 bg-mist/30 p-3">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-note font-bold uppercase tracking-[0.1em] text-muted">{a.label}</span>
                <span className="text-note text-muted">{a.hint}</span>
              </span>
              <textarea className="sh-input min-h-20 resize-y !text-[0.95rem]" rows={3} value={areas[a.key] ?? ''} maxLength={20000}
                onChange={(e) => { setActivePreset(null); setAreas((prev) => ({ ...prev, [a.key]: e.target.value })) }}
                placeholder={a.placeholder} />
            </label>
          ))}

          <div className="rounded-panel border border-line/25 bg-mist/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-note font-bold uppercase tracking-[0.1em] text-muted">Captures</span>
              <div className="flex items-center gap-1">
                <input ref={shotRef} type="file" accept="image/*" className="hidden" aria-hidden="true" tabIndex={-1}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) addShot(f); e.target.value = '' }} />
                <Button type="button" variant="ghost" size="sm" disabled={shots.length >= MAX_SHOTS} onClick={() => shotRef.current?.click()}>
                  <Icon name="plus" className="h-4 w-4" />Capture d’écran
                </Button>
              </div>
            </div>
            {shots.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {shots.map((src, i) => (
                  <li key={i} className="relative">
                    <img src={src} alt={`Capture ${i + 1}`} className="h-16 w-24 rounded-control border border-line/25 object-cover" />
                    <button type="button" aria-label={`Retirer la capture ${i + 1}`} onClick={() => setShots((prev) => prev.filter((_, j) => j !== i))}
                      className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-bg text-fg shadow"><Icon name="close" className="h-3 w-3" /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-note text-muted">Jusqu’à {MAX_SHOTS} captures, redimensionnées automatiquement. Elles illustrent le rapport sans être indexées par le Copilot.</p>
          </div>

          <div className="-mt-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" aria-hidden="true" tabIndex={-1}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void importPdf(f) }} />
              <Button type="button" variant="ghost" size="sm" loading={pdfBusy} onClick={() => fileRef.current?.click()}>
                <Icon name="download" className="h-4 w-4 -scale-x-100" />Importer un PDF
              </Button>
              <span className="text-note text-muted">{num(body.length)} / 50 000</span>
            </div>
            <span className="text-note text-muted">Indexé pour le Copilot dès l’enregistrement.</span>
          </div>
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
