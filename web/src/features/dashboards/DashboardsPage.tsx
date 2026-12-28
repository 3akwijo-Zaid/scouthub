import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Spinner, cx } from '@/ui'
import { errorMessage, getClub, getLeague, getLeagues } from './api'
import { BarList } from './components/BarList'
import { ClubPanel } from './components/ClubPanel'
import { ClubTable } from './components/ClubTable'
import { KpiGrid } from './components/KpiGrid'
import { MarketStrip } from './components/MarketStrip'
import { TopLists } from './components/TopLists'
import { money, monthYear, num, positionsLabel } from './format'
import type { ClubDashboard, LeagueDashboard, LeaguesOverview, PositionFilter } from './types'
import './dashboards.css'

const POSITIONS: { value: PositionFilter; label: string }[] = [
  { value: '', label: 'Tous' },
  { value: 'Attack', label: 'Attaquants' },
  { value: 'Midfield', label: 'Milieux' },
  { value: 'Defender', label: 'Défenseurs' },
  { value: 'Goalkeeper', label: 'Gardiens' },
]

/**
 * Club and league dashboards. State lives in the URL (?league=FR1&position=Midfield&club=179)
 * so a view can be shared or bookmarked.
 */
export function DashboardsPage() {
  const [params, setParams] = useSearchParams()
  const position = (params.get('position') ?? '') as PositionFilter
  const clubId = Number(params.get('club')) || undefined
  const [overview, setOverview] = useState<LeaguesOverview | null>(null)
  const [league, setLeague] = useState<LeagueDashboard | null>(null)
  const [club, setClub] = useState<ClubDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const clubRef = useRef<HTMLDivElement>(null)

  const leagueCode = params.get('league') ?? overview?.leagues[0]?.code

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  useEffect(() => {
    let live = true
    getLeagues(position)
      .then((o) => live && setOverview(o))
      .catch((e) => live && setError(errorMessage(e)))
    return () => { live = false }
  }, [position])

  useEffect(() => {
    if (!leagueCode) return
    let live = true
    setLoading(true)
    getLeague(leagueCode, position)
      .then((d) => { if (live) { setLeague(d); setError(null) } })
      .catch((e) => live && setError(errorMessage(e)))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [leagueCode, position])

  useEffect(() => {
    if (!clubId) { setClub(null); return }
    let live = true
    getClub(clubId)
      .then((d) => { if (live) { setClub(d); requestAnimationFrame(() => clubRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })) } })
      .catch((e) => live && setError(errorMessage(e)))
    return () => { live = false }
  }, [clubId])

  const k = league?.league

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-bold">Clubs et ligues</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Valeur, âge et contrats des cinq ligues de la base. Choisissez une ligue, puis un club pour voir son effectif.
      </p>

      {error && <Alert tone="danger" className="mt-6">{error}</Alert>}

      {!overview && !error && (
        <p className="mt-8 flex items-center gap-3 text-muted"><Spinner className="h-4 w-4" /> Chargement des ligues…</p>
      )}

      {overview && (
        <>
          <div className="mt-8">
            <MarketStrip leagues={overview.leagues} selected={leagueCode}
              onSelect={(code) => update({ league: code, club: undefined })} />
            <p className="mt-2 text-xs text-muted">Largeur : part de la valeur marchande totale des cinq ligues.</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold" id="pos-label">Poste</span>
            <div role="radiogroup" aria-labelledby="pos-label" className="inline-flex flex-wrap rounded-lg bg-surface p-1">
              {POSITIONS.map((p) => (
                <button key={p.value || 'all'} type="button" role="radio" aria-checked={position === p.value}
                  onClick={() => update({ position: p.value || undefined })}
                  className={cx('rounded-md px-3 py-1.5 text-sm font-semibold transition',
                    position === p.value ? 'bg-raised text-fg' : 'text-muted hover:text-fg')}>
                  {p.label}
                </button>
              ))}
            </div>
            {loading && <Spinner className="h-4 w-4 text-muted" />}
          </div>
        </>
      )}

      {league && k && (
        <div className={cx('mt-6 grid gap-6 transition-opacity [&>*]:min-w-0', loading && 'opacity-60')}>
          <div>
            <h2 className="sr-only">{k.name}</h2>
            <KpiGrid items={[
              { label: 'Valeur totale', value: money(k.totalMarketValue), note: `${k.clubs} clubs` },
              { label: 'Valeur médiane', value: money(k.medianMarketValue), note: 'par joueur' },
              { label: 'Joueurs', value: num(k.players) },
              { label: 'Âge moyen', value: num(k.averageAge, 1) },
              { label: 'Moins de 23 ans', value: num(k.under23),
                note: k.players ? `${Math.round((k.under23 / k.players) * 100)} % des joueurs` : undefined },
              { label: 'Fins de contrat', value: num(k.expiringContracts), note: `avant ${monthYear(league.expiringBefore)}` },
            ]} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0">
              <h2 className="mb-3 font-display text-2xl font-semibold">Clubs</h2>
              <ClubTable clubs={league.clubs} selected={clubId} onSelect={(id) => update({ club: String(id) })} />
            </div>
            <div className="grid min-w-0 content-start gap-6">
              <div>
                <h2 className="mb-3 font-display text-2xl font-semibold">Meilleurs joueurs</h2>
                <TopLists mostValuable={league.mostValuable} topScorers={league.topScorers} topCreators={league.topCreators} />
              </div>
              <div className="rounded-xl border border-line/15 bg-surface p-4">
                <BarList caption="Valeur par poste (tous postes)"
                  bars={league.positions.map((p) => ({ label: positionsLabel(p.label), value: p.marketValue ?? 0,
                    display: money(p.marketValue), detail: `${positionsLabel(p.label)} : ${p.players} joueurs, ${money(p.marketValue)}` }))} />
              </div>
            </div>
          </div>
        </div>
      )}

      <div ref={clubRef} className="mt-8 scroll-mt-20">
        {club && <ClubPanel data={club} onClose={() => update({ club: undefined })} />}
      </div>
    </div>
  )
}
