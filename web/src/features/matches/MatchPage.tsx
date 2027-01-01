import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { clubLabel, leagueLabel, num } from '@/lib/format'
import { Crest, ErrorState, LoadingRows, PageHeader, PlayerPhoto, Section, TabPanel, Tabs } from '@/ui'
import { getMatch, getMatchSummary, type Match, type MatchLineup, type MatchStat, type MatchSummaryPayload, type MatchTimelineEvent } from './api'
import { Ball } from './NewsIcon'
import { dayName } from './words'

function when(match: Match) {
  const day = match.day ? dayName(new Date(`${match.day}T12:00`)) : 'Date à confirmer'
  if (!match.kickoff) return `${day}, heure à confirmer`
  const t = new Date(match.kickoff).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${day} à ${t}`
}

type Tab = 'resume' | 'temps-forts' | 'compos' | 'stats'

export function MatchPage() {
  const id = Number(useParams().id)
  const [match, setMatch] = useState<Match | null>(null)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<MatchSummaryPayload | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const [tab, setTab] = useState<Tab>('resume')

  useEffect(() => {
    if (!Number.isFinite(id)) { setError('Match introuvable.'); return }
    let live = true
    getMatch(id).then((m) => { if (live) { setMatch(m); setError('') } }).catch((e) => { if (live) setError(toApiError(e).message) })
    getMatchSummary(id).then((s) => { if (live) setSummary(s) }).catch((e) => { if (live) setSummaryError(toApiError(e).message) })
    return () => { live = false }
  }, [id])

  if (error) return <ErrorState onRetry={() => window.location.reload()}>{error}</ErrorState>
  if (!match) return <LoadingRows label="Chargement du match" />

  const over = match.homeGoals != null
  const events = match.events ?? []
  const timeline = summary?.events ?? []

  return (
    <>
      <PageHeader
        back={{ to: '/matchs', label: 'Matchs' }}
        title={`${clubLabel(match.home)} – ${clubLabel(match.away)}`}
        lead={`${leagueLabel(match.league)}${match.matchday ? `, journée ${match.matchday}` : ''} · ${when(match)}`}
      />

      <div className="mt-6 overflow-hidden rounded-2xl border border-line/20 bg-[linear-gradient(135deg,rgba(255,255,255,0.06),rgba(255,255,255,0.01))] p-5 sm:p-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 sm:gap-8">
          <Team id={match.homeClubId} name={match.home} home />
          <div className="text-center">
            <p className="font-display text-[clamp(3.2rem,9vw,7rem)] font-black leading-none tracking-[-0.06em]">
              {over ? <>{num(match.homeGoals)}<span className="mx-[0.08em]">–</span>{num(match.awayGoals)}</> : 'vs'}
            </p>
            <p className="mt-2 text-note font-semibold uppercase tracking-[0.18em] text-muted">{over ? 'Terminé' : match.kickoff ? 'Coup d’envoi' : 'Horaire à confirmer'}</p>
          </div>
          <Team id={match.awayClubId} name={match.away} />
        </div>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-4 sm:gap-8">
          <Scorers events={events.filter((e) => e.clubId === match.homeClubId && e.kind === 'GOAL')} align="right" />
          <div />
          <Scorers events={events.filter((e) => e.clubId === match.awayClubId && e.kind === 'GOAL')} align="left" />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-note text-muted">
          <span>{leagueLabel(match.league)}</span>
          {match.matchday && <span>Journée {match.matchday}</span>}
          {summary?.venue?.name && <span>{summary.venue.name}{summary.venue.city ? `, ${summary.venue.city}` : ''}</span>}
          {summary?.attendance ? <span>{num(summary.attendance)} spectateurs</span> : null}
        </div>
      </div>

      <div className="mt-8">
        <Tabs id="match" label="Sections du match" value={tab} onChange={setTab} options={[
          { value: 'resume', label: 'Résumé' },
          { value: 'temps-forts', label: 'Temps forts' },
          { value: 'compos', label: 'Compositions' },
          { value: 'stats', label: 'Stats' },
        ]} />
      </div>

      <TabPanel id="match" value={tab} className="mt-6">
        {tab === 'resume' && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <Section title="Le match">
              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <ScorePill label={clubLabel(match.home)} value={over ? num(match.homeGoals) : '-'} />
                  <ScorePill label={clubLabel(match.away)} value={over ? num(match.awayGoals) : '-'} />
                </div>
                {events.filter(e=>e.kind==='GOAL').length > 0 && <div className="rounded-2xl border border-line/15 bg-white/[0.02] p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Buteurs</p><div className="mt-3 grid gap-2">{events.filter(e=>e.kind==='GOAL').map((e,i)=>(<Link key={i} to={`/players/${e.playerId}`} className="flex items-center justify-between gap-3 font-semibold hover:text-accent"><span>{e.playerName}</span><span className="text-note text-muted">{e.minute}’</span></Link>))}</div></div>}
              </div>
            </Section>
            <Section title="Infos match">
              <dl className="grid gap-3 text-sm">
                <Info label="Championnat" value={leagueLabel(match.league)} />
                {match.matchday && <Info label="Journée" value={String(match.matchday)} />}
                <Info label="Date" value={when(match)} />
                {summary?.venue?.name && <Info label="Stade" value={`${summary.venue.name}${summary.venue.city ? `, ${summary.venue.city}` : ''}`} />}
                {summary?.attendance ? <Info label="Affluence" value={num(summary.attendance)} /> : null}
                <Info label="Statut" value={over ? 'Terminé' : 'À venir'} />
              </dl>
            </Section>
          </div>
        )}

        {tab === 'temps-forts' && (
          timeline.length > 0
            ? <Timeline events={timeline} home={match.home} away={match.away} />
            : events.length > 0
              ? <LocalTimeline events={events} homeClubId={match.homeClubId} awayClubId={match.awayClubId} home={match.home} away={match.away} />
              : <p className="text-muted">{over ? 'Aucun événement majeur disponible.' : 'Les événements apparaîtront ici après le match.'}</p>
        )}

        {tab === 'compos' && (summary ? (
          summary.lineups.length === 0 ? <p className="text-muted">Compositions indisponibles.</p> : (
            <div className="grid gap-8 xl:grid-cols-2">
              {summary.lineups.map((l, i) => <Lineup key={i} lineup={l} />)}
            </div>
          )
        ) : summaryError ? <p className="text-muted">{summaryError}</p> : <LoadingRows label="Chargement des compositions" />)}

        {tab === 'stats' && (summary?.stats && summary.stats.length > 0 ? (
          <div className="mx-auto max-w-4xl grid gap-6 rounded-2xl border border-line/15 bg-white/[0.02] p-5 sm:p-8">
            {summary.stats.map((s) => <StatRow key={s.key} stat={s} />)}
          </div>
        ) : summaryError ? <p className="text-muted">{summaryError}</p> : summary ? <p className="text-muted">Statistiques indisponibles.</p> : <LoadingRows label="Chargement des statistiques" />)}
      </TabPanel>
    </>
  )
}

function Team({ id, name, home }: { id: number; name: string; home?: boolean }) {
  return (
    <div className={home ? 'text-right' : 'text-left'}>
      <div className={`flex items-center gap-3 ${home ? 'justify-end' : 'justify-start'}`}>
        {home ? <Name name={name} /> : <Crest clubId={id} className="h-14 w-14 !rounded-xl !p-2 sm:h-20 sm:w-20" />}
        {home ? <Crest clubId={id} className="h-14 w-14 !rounded-xl !p-2 sm:h-20 sm:w-20" /> : <Name name={name} />}
      </div>
    </div>
  )
}
function Name({ name }: { name: string }) {
  return <p className="min-w-0 text-[clamp(1rem,2.8vw,2rem)] font-black leading-[0.95] tracking-[-0.03em]">{clubLabel(name)}</p>
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="flex items-baseline justify-between gap-4 border-b border-line/15 pb-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd></div>
}

function ScorePill({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-line/15 bg-white/[0.03] p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p><p className="mt-2 font-display text-5xl font-black leading-none tracking-[-0.05em]">{value}</p></div>
}

function Timeline({ events }: { events: MatchTimelineEvent[]; home: string; away: string }) {
  return (
    <ol className="grid gap-4">
      {events.map((e, i) => {
        const left = e.side === 'home'
        const tone = e.redCard ? 'border-[#ef323c]/40 bg-[linear-gradient(135deg,rgba(239,50,60,0.16),rgba(239,50,60,0.04))]' : e.yellowCard ? 'border-[#facc15]/40 bg-[linear-gradient(135deg,rgba(250,204,21,0.16),rgba(250,204,21,0.04))]' : e.scoringPlay ? 'border-accent/30 bg-[linear-gradient(135deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))]' : e.substitution ? 'border-line/20 bg-[linear-gradient(135deg,rgba(255,255,255,0.05),rgba(255,255,255,0.01))]' : 'border-line/15 bg-white/[0.02]'
        const label = e.redCard ? 'Carton rouge' : e.yellowCard ? 'Carton jaune' : e.scoringPlay ? (e.ownGoal ? 'But contre son camp' : 'BUT') : e.substitution ? 'Changement' : e.kind
        const card = (
          <div className={`min-w-0 rounded-2xl border p-4 sm:p-5 ${tone}`}>
            <div className={`flex items-start gap-4 ${left ? 'flex-row-reverse text-right' : ''}`}>
              <EventAvatar e={e} />
              <div className="min-w-0 flex-1">
                <div className={`flex flex-wrap items-center gap-2 ${left ? 'justify-end' : ''}`}>
                  <EventIcon e={e} />
                  <span className={`text-[11px] font-black uppercase tracking-[0.18em] ${e.scoringPlay ? 'text-accent' : 'text-muted'}`}>{label}</span>
                  {e.scoringPlay && e.homeScore != null && e.awayScore != null && <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-display text-base font-black tabular-nums tracking-[-0.02em]">{e.homeScore} – {e.awayScore}</span>}
                </div>
                <EventTitle e={e} left={left} />
                {e.text && <p className={`mt-3 text-sm leading-6 text-muted ${left ? 'text-right' : ''}`}>{e.text}</p>}
              </div>
            </div>
          </div>
        )
        return (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] items-start gap-3">
            <div className={left ? '' : 'opacity-0 pointer-events-none'}>{left ? card : <span />}</div>
            <div className="pt-4 text-center">
              <div className="inline-grid min-w-[3.25rem] place-items-center rounded-full border border-line/20 bg-bg px-2 py-1 text-note font-black tabular-nums text-muted">{e.clock}</div>
            </div>
            <div className={!left ? '' : 'opacity-0 pointer-events-none'}>{!left ? card : <span />}</div>
          </li>
        )
      })}
    </ol>
  )
}

function EventAvatar({ e }: { e: MatchTimelineEvent }) {
  if (e.substitution) {
    return (
      <div className="flex shrink-0 items-center -space-x-3">
        <MiniFace id={e.playerInId} name={e.playerIn || '?'} />
        <MiniFace id={e.playerOutId} name={e.playerOut || '?'} muted />
      </div>
    )
  }
  if (e.playerId || e.player) return <MiniFace id={e.playerId} name={e.player || '?'} />
  return <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-base font-black text-muted">•</div>
}

function MiniFace({ id, name, muted }: { id?: number; name: string; muted?: boolean }) {
  if (id) return <Link to={`/players/${id}`} className={muted ? 'opacity-55' : ''}><PlayerPhoto id={id} name={name} size="sm" className="!h-14 !w-14 !rounded-2xl ring-2 ring-bg" /></Link>
  return <div className={`grid h-14 w-14 place-items-center rounded-2xl text-base font-black ring-2 ring-bg ${muted ? 'bg-white/[0.04] text-muted/70' : 'bg-white/[0.08] text-muted'}`}>{(name || '?').slice(0, 1)}</div>
}

function EventIcon({ e }: { e: MatchTimelineEvent }) {
  if (e.redCard) return <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#ef323c]/20"><span className="h-4 w-3 rounded-[2px] bg-[#ef323c]" /></span>
  if (e.yellowCard) return <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#facc15]/20"><span className="h-4 w-3 rounded-[2px] bg-[#facc15]" /></span>
  if (e.scoringPlay) return <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.08]"><Ball size={18} /></span>
  if (e.substitution) return (
    <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.08] text-fg">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 7h11l-3-3m3 3-3 3M17 17H6l3-3m-3 3 3 3" /></svg>
    </span>
  )
  return <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.06]"><span className="h-2 w-2 rounded-full bg-fg/40" /></span>
}

function EventTitle({ e, left }: { e: MatchTimelineEvent; left: boolean }) {
  if (e.substitution) {
    return (
      <div className={`mt-1 grid gap-1 ${left ? 'justify-items-end' : ''}`}>
        <p className="text-[1.2rem] font-black tracking-[-0.02em]"><span className="text-emerald-400">IN</span> {e.playerInId ? <Link to={`/players/${e.playerInId}`} className="hover:text-accent">{e.playerIn || 'Entrant'}</Link> : (e.playerIn || 'Entrant')}</p>
        <p className="text-base font-semibold text-muted"><span className="text-red-400/80">OUT</span> {e.playerOutId ? <Link to={`/players/${e.playerOutId}`} className="hover:text-accent">{e.playerOut || 'Sortant'}</Link> : (e.playerOut || 'Sortant')}</p>
      </div>
    )
  }
  const name = e.player || e.kind
  return (
    <p className="mt-1 text-[1.35rem] font-black leading-tight tracking-[-0.03em]">
      {e.playerId ? <Link to={`/players/${e.playerId}`} className="hover:text-accent">{name}</Link> : name}
      {e.ownGoal ? <span className="ml-2 text-sm font-semibold text-muted">(CSC)</span> : null}
    </p>
  )
}

function LocalTimeline({ events, homeClubId, awayClubId, home, away }: { events: Match['events']; homeClubId: number; awayClubId: number; home: string; away: string }) {
  void home; void away;
  const items: MatchTimelineEvent[] = events.map((e) => ({
    clock: `${e.minute}'`,
    kind: e.kind === 'GOAL' ? 'But' : e.kind === 'YELLOW' ? 'Carton jaune' : 'Carton rouge',
    side: e.clubId === homeClubId ? 'home' : e.clubId === awayClubId ? 'away' : '',
    scoringPlay: e.kind === 'GOAL',
    yellowCard: e.kind === 'YELLOW',
    redCard: e.kind === 'RED',
    player: e.playerName,
    playerId: e.playerId,
  }))
  return <Timeline events={items} home={home} away={away} />
}


function StatRow({ stat }: { stat: MatchStat }) {
  const h = parseFloat(stat.home) || 0
  const a = parseFloat(stat.away) || 0
  const total = h + a || 1
  const hp = (h / total) * 100
  const homeWins = h > a
  const awayWins = a > h
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-4 sm:gap-6">
      <span className={`text-right font-display text-2xl font-black tabular-nums tracking-[-0.03em] ${homeWins ? 'text-fg' : 'text-muted'}`}>{stat.home}</span>
      <div>
        <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{stat.name}</p>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.08]">
          <div className={`rounded-full ${homeWins ? 'bg-fg' : 'bg-fg/35'}`} style={{ width: `${hp}%` }} />
          <div className={`rounded-full ${awayWins ? 'bg-accent' : 'bg-accent/35'}`} style={{ width: `${100 - hp}%` }} />
        </div>
      </div>
      <span className={`font-display text-2xl font-black tabular-nums tracking-[-0.03em] ${awayWins ? 'text-fg' : 'text-muted'}`}>{stat.away}</span>
    </div>
  )
}

function Scorers({ events, align }: { events: Match['events']; align: 'left' | 'right' }) {
  const goals = events.filter((e) => e.kind === 'GOAL')
  if (goals.length === 0) return <div />
  return (
    <ul className={`grid gap-1 text-sm ${align === 'right' ? 'justify-items-end text-right' : 'justify-items-start text-left'}`}>
      {goals.map((e, i) => (
        <li key={i}>
          <Link to={`/players/${e.playerId}`} className="inline-flex items-center gap-2 font-medium text-muted hover:text-fg">
            {align === 'left' && <span className="text-note">{e.minute}’</span>}
            <span>{e.playerName.split(' ').slice(-1).join(' ')}</span>
            {align === 'right' && <span className="text-note">{e.minute}’</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Lineup({ lineup }: { lineup: MatchLineup }) {
  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-4 border-b border-line/20 pb-3">
        <div>
          <p className="text-note font-semibold uppercase tracking-[0.14em] text-muted">Composition</p>
          <h3 className="mt-1 text-[clamp(1.5rem,3vw,2.25rem)] font-black leading-none tracking-[-0.03em]">{lineup.team.name}</h3>
        </div>
        {lineup.formation && <p className="rounded-full border border-line/30 px-3 py-1 text-note font-semibold text-muted">{lineup.formation}</p>}
      </div>

      <ul className="mt-4 grid gap-2">
        {lineup.startXI.map(({ player }, i) => <LineupPlayerRow key={player.internalId ?? player.id ?? `${player.name}-${i}`} player={player} />)}
      </ul>

      {lineup.substitutes.length > 0 && (
        <div className="mt-6">
          <p className="mb-3 text-note font-semibold uppercase tracking-[0.14em] text-muted">Banc</p>
          <ul className="grid gap-2">
            {lineup.substitutes.map(({ player }, i) => <LineupPlayerRow key={player.internalId ?? player.id ?? `${player.name}-${i}`} player={player} muted />)}
          </ul>
        </div>
      )}
    </div>
  )
}

function LineupPlayerRow({ player, muted }: { player: MatchLineup['startXI'][number]['player']; muted?: boolean }) {
  const inner = (
    <>
      <div className="relative shrink-0">
        {player.internalId
          ? <PlayerPhoto id={player.internalId} name={player.name} size="sm" className="!h-11 !w-11 !rounded-xl" />
          : <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/[0.06] text-sm font-black text-muted">{(player.name || '?').slice(0,1)}</div>}
        {player.number ? <span className="absolute -bottom-1 -right-1 grid h-5 min-w-5 place-items-center rounded-md bg-bg px-1 text-[10px] font-black text-fg ring-1 ring-line/30">{player.number}</span> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[1rem] font-black leading-tight tracking-[-0.01em] ${muted ? 'text-muted' : ''}`}>{player.name}</p>
        <p className="mt-0.5 text-note text-muted">{player.pos || (muted ? 'Remplaçant' : 'Titulaire')}</p>
      </div>
      {player.internalId ? <span className="text-note text-muted">Voir</span> : null}
    </>
  )
  const cls = `group flex items-center gap-4 rounded-xl border border-line/10 px-3 py-2.5 transition-colors ${player.internalId ? 'hover:border-line/30 hover:bg-white/[0.03]' : ''}`
  return player.internalId
    ? <li><Link to={`/players/${player.internalId}`} className={cls}>{inner}</Link></li>
    : <li className={cls}>{inner}</li>
}
