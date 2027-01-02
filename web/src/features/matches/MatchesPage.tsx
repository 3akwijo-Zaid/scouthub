import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { clubLabel, leagueLabel, num, plural } from '@/lib/format'
import { Crest, cx, EmptyState, ErrorState, LoadingRows, PlayerPhoto, Segmented, WipeLines } from '@/ui'
import { useShortlist } from '@/features/shortlist/store'
import { getMatches, useClubs, type Match } from './api'
import { DayRail } from './DayRail'
import { FirstTimes } from './FirstTimes'
import { FollowClub } from './FollowClub'
import { Ball } from './NewsIcon'
import { dayName } from './words'

const LEAGUES = ['GB1', 'ES1', 'IT1', 'L1', 'FR1']
const SPAN = 12
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const shift = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }

/** Results and matches to come: the reader's own first, then everybody's. */
export function MatchesPage() {
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [error, setError] = useState('')
  const [day, setDay] = useState('')
  const [scope, setScope] = useState<'mine' | 'all'>('all')
  const { clubs, ready, load } = useClubs()
  const followed = useShortlist((s) => s.items)

  useEffect(() => { void load() }, [load])
  // the green marks depend on who is followed
  const mine = `${clubs.map((c) => c.id).join()}|${followed.length}`
  useEffect(() => {
    let live = true
    const pull = async (quiet = false) => {
      try {
        const m = await getMatches(shift(-SPAN), shift(SPAN))
        if (live) { setMatches(m); setError('') }
      } catch (e) {
        if (live && !quiet) setError(toApiError(e).message)
      }
    }
    void pull()
    const t = window.setInterval(() => { void pull(true) }, 30000)
    return () => { live = false; window.clearInterval(t) }
  }, [mine])

  const days = useMemo(() => Array.from({ length: SPAN * 2 + 1 }, (_, i) => {
    const d = shift(i - SPAN), list = (matches ?? []).filter((m) => m.day === d)
    return { day: d, matches: list.length, mine: list.filter((m) => m.mine).length }
  }), [matches])
  // opens on the last day with results, or the next one with matches
  const start = useMemo(() => {
    const today = shift(0), full = days.filter((d) => d.matches)
    return (full.filter((d) => d.day <= today).pop() ?? full[0])?.day ?? today
  }, [days])
  const chosen = day || start

  const shown = (matches ?? []).filter((m) => m.day === chosen && (scope === 'all' || m.mine))
  const own = shown.filter((m) => m.mine)
  const teams = useMemo(() => {
    const by = new Map<number, { id: number; name: string; league: string }>()
    for (const m of matches ?? []) { by.set(m.homeClubId, { id: m.homeClubId, name: m.home, league: m.league }); by.set(m.awayClubId, { id: m.awayClubId, name: m.away, league: m.league }) }
    return [...by.values()].sort((a, b) => clubLabel(a.name).localeCompare(clubLabel(b.name), 'fr'))
  }, [matches])
  const [league, setLeague] = useState('GB1')

  if (error) return <ErrorState onRetry={() => window.location.reload()}>Les matchs n’ont pas pu être chargés. {error}</ErrorState>
  return (
    <>
      <h1 className="is-in font-black leading-[0.86] tracking-[-0.05em]">
        <span className="block text-[clamp(2.5rem,8vw,8rem)] [font-stretch:116%]"><WipeLines lines={[chosen < shift(0) ? 'Ils ont joué' : 'Ils jouent']} /></span>
        <span key={chosen} className="block text-[clamp(2.7rem,9vw,9rem)] text-accent [font-stretch:66%] [word-spacing:0.1em]"><WipeLines lines={[`${dayName(new Date(`${chosen}T12:00`))}.`]} delay={120} /></span>
      </h1>

      <div className="mt-6"><DayRail days={days} value={chosen} onChange={setDay} /></div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <Segmented label="Matchs affichés" value={scope} onChange={(v) => setScope(v as 'mine' | 'all')} options={[{ value: 'all', label: 'Tous les matchs' }, { value: 'mine', label: 'Les miens' }]} />
        <a href="#equipes" className="sh-link">{clubs.length ? `${plural(clubs.length, 'équipe suivie', 'équipes suivies')}` : 'Suivre une équipe'}</a>
      </div>

      {!matches ? <LoadingRows label="Chargement des matchs" /> : shown.length === 0 ? (
        <EmptyState title={scope === 'mine' ? 'Aucun des vôtres ne joue ce jour-là' : 'Pas de match ce jour-là'}>
          {scope === 'mine' ? 'Suivez une équipe plus bas, ou un joueur depuis sa fiche : ses matchs arrivent ici.' : 'Les points de la ligne montrent les jours avec des matchs.'}
        </EmptyState>
      ) : (
        <div className="mt-6 grid gap-10">
          {own.length > 0 && <Group title="Les vôtres" matches={own} strong />}
          {LEAGUES.map((code) => {
            const list = shown.filter((m) => m.league === code && !m.mine)
            return list.length > 0 && <Group key={code} title={leagueLabel(code)} matches={list} />
          })}
        </div>
      )}

      <FirstTimes className="mt-20" />

      <section id="equipes" aria-labelledby="equipes-titre" className="mt-20 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="equipes-titre" className="text-[clamp(1.75rem,4vw,3.25rem)] font-black leading-none tracking-[-0.04em]">Vos équipes</h2>
          <Segmented label="Championnat" value={league} onChange={setLeague} options={LEAGUES.map((value) => ({ value, label: leagueLabel(value) }))} />
        </div>
        <p className="mt-3 text-muted">{ready && clubs.length > 0 ? `Vous suivez ${clubs.map((c) => clubLabel(c.name)).join(', ')}.` : 'Touchez un écusson. Vous serez prévenu avant ses matchs, et du score après.'}</p>
        <div className="mt-6 grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-10">{teams.filter((t) => t.league === league).map((t) => <FollowClub key={t.id} club={t} />)}</div>
      </section>
    </>
  )
}

function Group({ title, matches, strong }: { title: string; matches: Match[]; strong?: boolean }) {
  return (
    <section aria-label={title}>
      <h2 className={cx('mb-2 text-section', strong && 'text-accent')}>{title}</h2>
      <ul className="divide-y divide-line/20 border-y border-line/20">{matches.map((m) => <Row key={m.id} match={m} />)}</ul>
    </section>
  )
}

function Row({ match: m }: { match: Match }) {
  const live = m.live?.state === 'in' ? m.live : undefined
  const over = m.homeGoals != null && !live
  const won = over ? Math.sign(m.homeGoals! - m.awayGoals!) : 0
  const side = (home: boolean) => {
    const id = home ? m.homeClubId : m.awayClubId, lost = won !== 0 && (won > 0) !== home
    return (
      <span className={cx('flex min-w-0 items-center gap-3 font-bold', home && 'flex-row-reverse text-right', lost && 'font-medium text-muted')}>
        <Crest clubId={id} className="h-9 w-9 !rounded-lg !p-1" /><span className="min-w-0 text-[clamp(0.95rem,2vw,1.35rem)] leading-[1.05] tracking-[-0.02em]">{clubLabel(home ? m.home : m.away)}</span>
      </span>
    )
  }
  const events = (clubId: number) => m.events.filter((e) => e.clubId === clubId)
  const time = m.kickoff ? new Date(m.kickoff).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'À fixer'
  return (
    <li className="py-3">
      <Link to={`/matchs/${m.id}`} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-lg sm:gap-6" aria-label={`${clubLabel(m.home)} contre ${clubLabel(m.away)}`}>
        {side(true)}
        {live ? (
          <strong className="flex min-w-[4.5rem] flex-col items-center whitespace-nowrap text-center font-display font-black leading-none tracking-[-0.03em]">
            <span className="text-3xl text-accent">{num(live.homeGoals)}–{num(live.awayGoals)}</span>
            <span className="mt-1 text-[10px] font-bold tracking-normal text-accent">{live.displayClock ? live.displayClock.replace(/'/g, '’') : 'En direct'}</span>
          </strong>
        ) : (
          <strong className={cx('min-w-[4.5rem] whitespace-nowrap text-center font-display font-black tracking-[-0.03em]', over ? 'text-3xl' : m.kickoff ? 'text-xl text-accent' : 'text-note font-semibold tracking-normal text-muted')}>{over ? `${num(m.homeGoals)}–${num(m.awayGoals)}` : time}</strong>
        )}
        {side(false)}
      </Link>
      {m.events.length > 0 && (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1fr)] gap-3 text-note text-muted sm:gap-6">
          <Events list={events(m.homeClubId)} home /><span className="grid justify-center pt-0.5"><Ball size={16} className="opacity-70" /></span><Events list={events(m.awayClubId)} />
        </div>
      )}
    </li>
  )
}

/** Who scored. The young ones and those the reader follows stand out. */
function Events({ list, home }: { list: Match['events']; home?: boolean }) {
  return (
    <ul className={cx('flex flex-wrap content-start gap-x-3 gap-y-1', home && 'justify-end')}>
      {list.map((e, i) => {
        const young = e.age != null && e.age <= 20
        return (
          <li key={i}>
            <Link to={`/players/${e.playerId}`} className={cx('inline-flex items-center gap-1.5 rounded hover:text-fg', e.mine ? 'font-bold text-accent' : young && 'font-bold text-fg')}>
              {(e.mine || young) && <PlayerPhoto id={e.playerId} name={e.playerName} size="sm" className="!h-6 !w-6" />}
              {e.kind !== 'GOAL' && <i aria-label={e.kind === 'RED' ? 'Carton rouge' : 'Carton jaune'} className={cx('inline-block h-3 w-2 rounded-[2px]', e.kind === 'RED' ? 'bg-[#ef323c]' : 'bg-[#facc15]')} />}
              {e.playerName.split(' ').slice(-1)} {e.minute}’{young && <span className="font-semibold text-accent">{e.age} ans</span>}
            </Link>
          </li>
        )
      })}
      {list.length === 0 && <li className="sr-only">Aucun but</li>}
    </ul>
  )
}

