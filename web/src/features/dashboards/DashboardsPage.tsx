import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { remember } from '@/lib/recent'
import { ErrorState, LoadingRows, PageHeader, Section, Segmented, StatRow, cx } from '@/ui'
import { errorMessage, getClub, getLeague, getLeagues } from './api'
import { BarList } from './components/BarList'
import { ClubPanel } from './components/ClubPanel'
import { ClubTable } from './components/ClubTable'
import { MarketStrip } from './components/MarketStrip'
import { TopLists } from './components/TopLists'
import { money, monthYear, num, positionsLabel } from './format'
import type { ClubDashboard, LeagueDashboard, LeaguesOverview, PositionFilter } from './types'
import './dashboards.css'

const POSITIONS = [
  { value: 'all', label: 'Tous les postes' },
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
  const clubName = params.get('clubName')
  const [overview, setOverview] = useState<LeaguesOverview | null>(null)
  const [league, setLeague] = useState<LeagueDashboard | null>(null)
  const [club, setClub] = useState<ClubDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [clubError, setClubError] = useState<string | null>(null)

  const leagueCode = params.get('league') ?? overview?.leagues[0]?.code

  const update = (patch: Record<string, string | undefined>, replace = true) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace })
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
    setClubError(null)
    if (!clubId) { setClub(null); return }
    let live = true
    window.scrollTo(0, 0)
    getClub(clubId)
      .then((d) => { if (live) setClub(d) })
      .catch((e) => live && setClubError(errorMessage(e)))
    return () => { live = false }
  }, [clubId])

  // links from other pages know the club by name only: find its id once the league is loaded
  useEffect(() => {
    if (!clubName || !league || league.league.code !== leagueCode) return
    const found = league.clubs.find((c) => c.name === clubName)
    update({ clubName: undefined, club: found ? String(found.id) : undefined })
  }, [clubName, league, leagueCode])

  useEffect(() => {
    if (club) remember({ kind: 'club', to: `/dashboards?league=${club.club.league ?? ''}&club=${club.club.id}`, label: club.club.name, detail: club.club.leagueName })
  }, [club])

  const k = league?.league

  if (clubId) {
    const params2 = new URLSearchParams(params)
    params2.delete('club')
    const back = { to: `/dashboards?${params2}`, label: club?.club.leagueName ?? 'Clubs et ligues' }
    if (clubError) return <><PageHeader title="Club introuvable" back={back} /><ErrorState>{clubError}</ErrorState></>
    return club?.club.id === clubId ? <ClubPanel data={club} back={back} /> : <LoadingRows className="h-16" label="Chargement du club" />
  }

  return (
    <>
      <PageHeader title="Comparer les effectifs"
        lead="Quel club est jeune, cher, ou proche de la fin de ses contrats ? Choisissez un championnat, puis un club." />

      {error && <div className="mb-6"><ErrorState onRetry={() => window.location.reload()}>{error}</ErrorState></div>}
      {!overview && !error && <LoadingRows rows={3} className="h-24" label="Chargement des championnats" />}

      {overview && (
        <>
          <MarketStrip leagues={overview.leagues} selected={leagueCode} onSelect={(code) => update({ league: code })} />
          <p className="mt-2 hidden text-note text-muted md:block">La largeur donne la part de chaque championnat dans la valeur totale.</p>
          <div className="mt-6">
            <Segmented label="Poste" value={position || 'all'} options={POSITIONS} onChange={(v) => update({ position: v === 'all' ? undefined : v })} />
          </div>
        </>
      )}

      {league && k && (
        <div className={cx('mt-8 transition-opacity', loading && 'opacity-60')} aria-busy={loading}>
          <StatRow items={[
            { label: 'Valeur totale', value: money(k.totalMarketValue), note: `médiane ${money(k.medianMarketValue)} par joueur` },
            { label: 'Âge moyen', value: num(k.averageAge, 1),
              note: k.players ? `${Math.round((k.under23 / k.players) * 100)} % ont moins de 23 ans` : undefined },
            { label: 'Fins de contrat', value: num(k.expiringContracts), note: `avant ${monthYear(league.expiringBefore)}` },
          ]} />

          <div className="mt-10 grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <Section id="clubs" title={`${k.name}, ${k.clubs} clubs`}>
              <ClubTable clubs={league.clubs} onSelect={(id) => update({ club: String(id) }, false)} />
            </Section>
            <div className="grid content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
              <Section id="tops" title="Joueurs en vue">
                <TopLists mostValuable={league.mostValuable} topScorers={league.topScorers} topCreators={league.topCreators} />
              </Section>
              <BarList caption="Valeur par poste" bars={league.positions.map((p) => ({
                label: positionsLabel(p.label), value: p.marketValue ?? 0, display: money(p.marketValue),
                detail: `${positionsLabel(p.label)} : ${p.players} joueurs, ${money(p.marketValue)}`,
              }))} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
