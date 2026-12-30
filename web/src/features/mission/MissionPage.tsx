import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Player } from '@/features/players/api'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { usePlayers } from '@/features/players/store'
import { errorMessage, twinsForPlayer } from '@/features/twins/api'
import type { TwinResponse } from '@/features/twins/types'
import { money, monthYear, num, plural } from '@/lib/format'
import { remember } from '@/lib/recent'
import { Button, EmptyState, ErrorState, LoadingRows, showToast, Tilt, WipeLines } from '@/ui'
import { PlayerCard } from '@/features/players/components/PlayerCard'
import { leavingSoon } from './leaving'
import { Board } from './components/Board'
import { Brief } from './components/Brief'
import { Note } from './components/Note'
import { DEFAULT_WEIGHTS, rank, type Weights } from './rank'

/** Enough candidates for the ranking to change when the priorities do. */
const POOL = 40

/**
 * A mission: one player leaves, find who replaces him.
 * Everything that defines it is in the URL (?player=&budget=&age=&poids=60-25-15), so it can be shared.
 */
export function MissionPage() {
  const [params, setParams] = useSearchParams()
  const playerId = Number(params.get('player')) || null
  const budget = Number(params.get('budget')) || 0
  const maxAge = Number(params.get('age')) || 0
  const weights = useMemo(() => readWeights(params.get('poids')), [params])
  const { players, load } = usePlayers()
  const [result, setResult] = useState<TwinResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => load(), [load])

  const set = useCallback((patch: Record<string, string | null>) => {
    setParams((before) => {
      const next = new URLSearchParams(before)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      return next
    }, { replace: true })
  }, [setParams])

  const start = (p: { id: number; marketValue?: number | null }) => {
    // half of what the leaving player is worth: a first budget worth discussing
    const half = p.marketValue ? Math.max(1, Math.round(p.marketValue / 2e6)) * 1e6 : 0
    setPicked(null)
    setResult(null)
    setParams({ player: String(p.id), ...(half ? { budget: String(half) } : {}) })
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (!playerId) return
    let live = true
    setLoading(true)
    setError(null)
    // sliders send many values: ask once they rest
    const timer = setTimeout(() => {
      twinsForPlayer(playerId, { excludeOwnClub: true, maxValue: budget || undefined, maxAge: maxAge || undefined }, POOL)
        .then((r) => { if (live) setResult(r) })
        .catch((e) => { if (live) { setResult(null); setError(errorMessage(e)) } })
        .finally(() => live && setLoading(false))
    }, 180)
    return () => { live = false; clearTimeout(timer) }
  }, [playerId, budget, maxAge, attempt])

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const current = result?.target.id === playerId ? result : null
  const list = useMemo(() => rank(current?.twins ?? [], byId, weights), [current, byId, weights])
  const chosen = list.find((c) => c.match.player.id === picked) ?? list[0]
  const name = current?.target.name

  useEffect(() => {
    if (playerId && name) remember({ kind: 'mission', to: `/mission?${params}`, label: `Remplacer ${name}`, detail: budget ? `${money(budget)} maximum` : undefined })
  }, [playerId, name, params, budget])

  if (!playerId) return <Start players={players} onStart={start} />

  if (error) {
    return (
      <>
        <h1 className="text-title">Mission impossible à lancer</h1>
        <div className="mt-6"><ErrorState onRetry={() => setAttempt((n) => n + 1)}>{error}</ErrorState></div>
        <Button className="mt-5 self-start" variant="secondary" onClick={() => setParams({})}>Choisir un autre joueur</Button>
      </>
    )
  }
  if (!current) return <LoadingRows rows={6} className="h-20" label="Recherche des remplaçants" />

  return (
    <div className="grid gap-12">
      <Brief target={current.target} chosen={chosen} budget={budget} maxAge={maxAge} candidates={current.candidates} setAside={current.setAside} strengths={current.strengths}
        onBudget={(v) => set({ budget: v ? String(v) : null })} onAge={(v) => set({ age: v ? String(v) : null })} onRestart={() => setParams({})} />

      {list.length === 0 || !chosen ? (
        <EmptyState title={current.setAside > 0 ? 'Personne à son niveau, à ce prix' : 'Personne à ce prix'} action={<Button variant="secondary" onClick={() => set({ budget: null, age: null })}>Lever les limites</Button>}>
          {current.setAside > 0 ? `${num(current.setAside)} joueurs entrent dans ce budget et cet âge, mais aucun n’atteint la moitié des chiffres de ${current.target.name} là où il est fort.` : 'Aucun joueur de son poste ne passe ce budget et cet âge.'} Augmentez l’un des deux.
        </EmptyState>
      ) : (
        <>
          <Board list={list} chosen={chosen} weights={weights} busy={loading} target={current.target}
            onWeights={(w) => set({ poids: isDefault(w) ? null : `${w.style}-${w.price}-${w.age}` })}
            onPick={(c) => setPicked(c.match.player.id ?? null)} />
          <Note leaving={current.target} strengths={current.strengths} list={[chosen, ...list.filter((c) => c !== chosen)]} budget={budget} />
        </>
      )}
    </div>
  )
}

/** Nobody chosen yet: who is likely to leave? */
function Start({ players, onStart }: { players: Player[]; onStart: (p: { id: number; marketValue?: number | null }) => void }) {
  const likely = useMemo(() => leavingSoon(players), [players])
  return (
    <>
      <header className="is-in">
        <h1 className="text-[clamp(3.25rem,11vw,10rem)] font-black leading-[0.86] tracking-[-0.05em]"><WipeLines lines={['Qui part ?']} /></h1>
        <div className="mt-6 grid items-end gap-6 md:grid-cols-2">
          <p className="max-w-[44ch] text-lg text-muted">Choisissez le joueur à remplacer. Vous fixez le budget et vos priorités, ScoutHub classe les candidats et prépare la note de décision.</p>
          <PlayerSearch label="Joueur à remplacer" onPick={(p) => {
            if (/goalkeeper/i.test(p.position ?? '')) showToast('Pas encore de mission pour un gardien : ses statistiques ne sont pas dans la base.')
            else onStart(p)
          }} />
        </div>
      </header>
      {likely.length > 0 && (
        <section className="mt-14" aria-labelledby="likely">
          <h2 id="likely" className="text-section">Leur contrat se termine bientôt</h2>
          <p className="mt-1 text-muted">{plural(likely.length, 'joueur', 'joueurs')} parmi les plus chers en fin de contrat d’ici dix-huit mois. Leur club devra les prolonger, les vendre ou les remplacer.</p>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {likely.map((p) => (
              <li key={p.id}><Tilt><PlayerCard player={p} note={`Contrat : ${monthYear(p.contractExpiration)}`} actionLabel="Le remplacer" onAction={() => onStart(p)} /></Tilt></li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function readWeights(raw: string | null): Weights {
  const parts = raw?.split('-').map(Number)
  if (!parts || parts.length !== 3 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return DEFAULT_WEIGHTS
  return { style: parts[0], price: parts[1], age: parts[2] }
}

const isDefault = (w: Weights) => w.style === DEFAULT_WEIGHTS.style && w.price === DEFAULT_WEIGHTS.price && w.age === DEFAULT_WEIGHTS.age
