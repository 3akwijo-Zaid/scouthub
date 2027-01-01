import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { clubLabel, leagueLabel, num } from '@/lib/format'
import { Crest, ErrorState, LoadingRows, PageHeader, PlayerPhoto, Section, TabPanel } from '@/ui'
import { getMatch, getMatchSummary, type LineupPlayer, type Match, type MatchLineup, type MatchStat, type MatchSummaryPayload, type MatchTimelineEvent } from './api'
import { Ball, Shoe } from './NewsIcon'
import { dayName } from './words'

function when(match: Match) {
  const day = match.day ? dayName(new Date(`${match.day}T12:00`)) : 'Date à confirmer'
  if (!match.kickoff) return `${day}, heure à confirmer`
  const t = new Date(match.kickoff).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${day} à ${t}`
}

type Tab = 'resume' | 'temps-forts' | 'compos' | 'stats'

type Side = 'home' | 'away' | ''
type MarkKind = 'goal' | 'assist' | 'yellow' | 'red' | 'in' | 'off' | 'own'
interface PlayerMark { kind: MarkKind; minute: string }

const normalizeName = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const lastNameOf = (value: string) => normalizeName(value).split(' ').filter(Boolean).slice(-1)[0] ?? ''
const minuteLabel = (clock: string) => clock.replace(/'/g, '’')
const clockValue = (clock: string) => Number(clock.match(/\d+/)?.[0] ?? 999)

function samePlayerName(a?: string, b?: string) {
  if (!a || !b) return false
  const an = normalizeName(a), bn = normalizeName(b)
  if (!an || !bn) return false
  if (an === bn || an.includes(bn) || bn.includes(an)) return true
  const al = lastNameOf(a), bl = lastNameOf(b)
  return al.length > 2 && al === bl
}

function lineupPlayers(lineup: MatchLineup): LineupPlayer[] {
  return [...lineup.startXI, ...lineup.substitutes].map((slot) => slot.player)
}

function teamSide(lineup: MatchLineup, match: Match): Side {
  if (lineup.homeAway === 'home' || lineup.homeAway === 'away') return lineup.homeAway
  const name = normalizeName(clubLabel(lineup.team.name))
  const home = normalizeName(clubLabel(match.home)), away = normalizeName(clubLabel(match.away))
  if (name && (name === home || home.includes(name) || name.includes(home))) return 'home'
  if (name && (name === away || away.includes(name) || name.includes(away))) return 'away'
  return ''
}

function eventSide(event: MatchTimelineEvent, match: Match, lineups: MatchLineup[]): Side {
  if (event.side === 'home' || event.side === 'away') return event.side
  const ids = [event.playerInId, event.playerOutId, event.playerId].filter((id): id is number => typeof id === 'number')
  if (ids.length > 0) {
    for (const lineup of lineups) {
      if (lineupPlayers(lineup).some((p) => (p.internalId != null && ids.includes(p.internalId)) || (p.id != null && ids.includes(p.id)))) return teamSide(lineup, match)
    }
  }
  const names = [event.playerIn, event.playerOut, event.player].filter((name): name is string => Boolean(name))
  if (names.length > 0) {
    for (const lineup of lineups) {
      if (lineupPlayers(lineup).some((p) => names.some((name) => samePlayerName(p.name, name)))) return teamSide(lineup, match)
    }
  }
  const text = normalizeName(event.text ?? '')
  if (text) {
    for (const lineup of lineups) {
      const name = normalizeName(clubLabel(lineup.team.name))
      if (name && text.includes(name)) return teamSide(lineup, match)
    }
  }
  return ''
}

function assistFromText(text?: string): string {
  if (!text) return ''
  const match = text.match(/Assisted by\s+(.+?)(?=\s+(?:with|following|after|from)\b|[.,]|$)/i)
  return match ? match[1].trim() : ''
}

function playerKey(player: LineupPlayer) {
  return player.internalId != null ? `id:${player.internalId}` : `name:${normalizeName(player.name)}`
}

function lineupMarks(lineup: MatchLineup, match: Match, lineups: MatchLineup[], events: MatchTimelineEvent[]) {
  const marks = new Map<string, PlayerMark[]>()
  const players = lineupPlayers(lineup)
  const side = teamSide(lineup, match)
  const add = (player: LineupPlayer | undefined, kind: MarkKind, minute: string) => {
    if (!player) return
    const key = playerKey(player)
    const list = marks.get(key) ?? []
    list.push({ kind, minute })
    marks.set(key, list)
  }
  const findPlayer = (id?: number, name?: string): LineupPlayer | undefined => {
    if (id != null) {
      const found = players.find((p) => (p.internalId != null && p.internalId === id) || (p.id != null && p.id === id))
      if (found) return found
    }
    if (name) return players.find((p) => samePlayerName(p.name, name))
    return undefined
  }
  for (const event of events) {
    if (event.substitution) {
      add(findPlayer(event.playerInId, event.playerIn), 'in', event.clock)
      add(findPlayer(event.playerOutId, event.playerOut), 'off', event.clock)
      continue
    }
    if (eventSide(event, match, lineups) !== side) continue
    if (event.scoringPlay) {
      add(findPlayer(event.playerId, event.player), event.ownGoal ? 'own' : 'goal', event.clock)
      const assist = assistFromText(event.text)
      if (assist) add(findPlayer(undefined, assist), 'assist', event.clock)
    }
    if (event.yellowCard) add(findPlayer(event.playerId, event.player), 'yellow', event.clock)
    if (event.redCard) add(findPlayer(event.playerId, event.player), 'red', event.clock)
  }
  for (const list of marks.values()) list.sort((a, b) => clockValue(a.minute) - clockValue(b.minute))
  return marks
}

function localTimelineEvents(events: Match['events'], match: Match): MatchTimelineEvent[] {
  return events.map((e) => ({
    clock: `${e.minute}'`,
    kind: e.kind === 'GOAL' ? 'But' : e.kind === 'YELLOW' ? 'Carton jaune' : 'Carton rouge',
    side: e.clubId === match.homeClubId ? 'home' : e.clubId === match.awayClubId ? 'away' : '',
    scoringPlay: e.kind === 'GOAL',
    yellowCard: e.kind === 'YELLOW',
    redCard: e.kind === 'RED',
    player: e.playerName,
    playerId: e.playerId,
  }))
}

const POSITION_LABELS: Record<string, string> = {
  G: 'Gardien', GK: 'Gardien', GOALKEEPER: 'Gardien',
  'CD-L': 'Défenseur central gauche', 'CD-R': 'Défenseur central droit', CB: 'Défenseur central', CD: 'Défenseur central',
  LB: 'Latéral gauche', RB: 'Latéral droit', LWB: 'Piston gauche', RWB: 'Piston droit', WB: 'Piston',
  DM: 'Milieu défensif', CDM: 'Milieu défensif', CM: 'Milieu central', 'CM-L': 'Milieu gauche', 'CM-R': 'Milieu droit',
  AM: 'Milieu offensif', CAM: 'Milieu offensif', 'AM-L': 'Milieu offensif gauche', 'AM-R': 'Milieu offensif droit',
  LM: 'Milieu gauche', RM: 'Milieu droit', M: 'Milieu', MF: 'Milieu',
  F: 'Avant-centre', CF: 'Avant-centre', ST: 'Avant-centre', LW: 'Ailier gauche', RW: 'Ailier droit', W: 'Ailier',
  SUB: 'Remplaçant',
}

function positionLabel(pos?: string) {
  const raw = (pos ?? '').trim()
  if (!raw) return ''
  return POSITION_LABELS[raw.toUpperCase()] ?? raw
}

type RoleKey = 'GK' | 'DEF' | 'MID' | 'ATT'
function roleKey(pos?: string): RoleKey {
  const p = (pos ?? '').trim().toUpperCase()
  if (p === 'G' || p === 'GK' || p.includes('GOAL')) return 'GK'
  if (p === 'F' || p === 'CF' || p === 'ST' || p === 'W' || p.startsWith('LW') || p.startsWith('RW')) return 'ATT'
  if (p.includes('DM') || p.includes('CM') || p.includes('AM') || p.startsWith('LM') || p.startsWith('RM') || p === 'M' || p.includes('MID')) return 'MID'
  if (p.includes('CD') || p.includes('LB') || p.includes('RB') || p.includes('CB') || p.includes('WB') || p === 'D' || p.includes('DEF')) return 'DEF'
  return 'MID'
}

const ROLE_STYLES: Record<RoleKey, { bar: string; pill: string; dot: string; label: string }> = {
  GK: { bar: 'bg-amber-400', pill: 'border-amber-300/35 bg-amber-400/10 text-amber-200', dot: 'bg-amber-400', label: 'Gardien' },
  DEF: { bar: 'bg-sky-400', pill: 'border-sky-300/35 bg-sky-400/10 text-sky-200', dot: 'bg-sky-400', label: 'Défenseurs' },
  MID: { bar: 'bg-emerald-400', pill: 'border-emerald-300/35 bg-emerald-400/10 text-emerald-200', dot: 'bg-emerald-400', label: 'Milieux' },
  ATT: { bar: 'bg-rose-400', pill: 'border-rose-300/35 bg-rose-400/10 text-rose-200', dot: 'bg-rose-400', label: 'Attaquants' },
}
const ROLE_ORDER: RoleKey[] = ['GK', 'DEF', 'MID', 'ATT']

function MarkChip({ mark }: { mark: PlayerMark }) {
  const minute = minuteLabel(mark.minute)
  const base = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black leading-none tabular-nums'
  if (mark.kind === 'goal' || mark.kind === 'own') {
    return <span className={`${base} ${mark.kind === 'own' ? 'border-rose-400/40 bg-rose-400/15 text-rose-100' : 'border-emerald-400/40 bg-emerald-400/15 text-emerald-100'}`} title={`${mark.kind === 'own' ? 'But contre son camp' : 'But'} ${minute}`}><Ball size={12} />{minute}</span>
  }
  if (mark.kind === 'assist') {
    return <span className={`${base} border-sky-400/40 bg-sky-400/15 text-sky-100`} title={`Passe décisive ${minute}`}><Shoe size={12} className="brightness-0 invert" />{minute}</span>
  }
  if (mark.kind === 'yellow') {
    return <span className={`${base} border-amber-300/50 bg-amber-400/15 text-amber-100`} title={`Carton jaune ${minute}`}><span className="h-3 w-2 rounded-[2px] bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.7)]" />{minute}</span>
  }
  if (mark.kind === 'red') {
    return <span className={`${base} border-rose-400/50 bg-rose-500/15 text-rose-100`} title={`Carton rouge ${minute}`}><span className="h-3 w-2 rounded-[2px] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]" />{minute}</span>
  }
  if (mark.kind === 'in') {
    return <span className={`${base} border-emerald-400/45 bg-emerald-400/10 text-emerald-200`} title={`Entré à ${minute}`}><svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" /></svg>{minute}</span>
  }
  return <span className={`${base} border-rose-400/40 bg-rose-400/10 text-rose-200`} title={`Sorti à ${minute}`}><svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2v8M2.5 6.5 6 10l3.5-3.5" /></svg>{minute}</span>
}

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
  const lineups = summary?.lineups ?? []
  const timelineEvents = timeline.length > 0 ? timeline : localTimelineEvents(events, match)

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
        <div role="tablist" aria-label="Sections du match" className="grid grid-cols-4 gap-1 rounded-2xl border border-line/15 bg-white/[0.04] p-1">
          {([
            { value: 'resume', label: 'Résumé' },
            { value: 'temps-forts', label: 'Temps forts' },
            { value: 'compos', label: 'Compositions' },
            { value: 'stats', label: 'Stats' },
          ] as const).map((o) => {
            const on = tab === o.value
            return (
              <button key={o.value} type="button" role="tab" aria-selected={on} onClick={() => setTab(o.value)}
                className={`rounded-xl px-2 py-2.5 text-[0.8rem] font-extrabold transition-colors ${on ? 'bg-bg text-fg shadow-sm' : 'text-muted hover:text-fg'}`}>
                {o.label}
              </button>
            )
          })}
        </div>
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
          timelineEvents.length > 0
            ? <Timeline events={timelineEvents} match={match} lineups={lineups} />
            : <p className="text-muted">{over ? 'Aucun événement majeur disponible.' : 'Les événements apparaîtront ici après le match.'}</p>
        )}

        {tab === 'compos' && (summary ? (
          summary.lineups.length === 0 ? <p className="text-muted">Compositions indisponibles.</p> : (
            <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
              {summary.lineups.map((l, i) => <Lineup key={i} lineup={l} match={match} lineups={summary.lineups} events={timelineEvents} />)}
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
  return <div className="flex items-baseline justify-between gap-4 pb-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd></div>
}

function ScorePill({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-line/15 bg-white/[0.03] p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p><p className="mt-2 font-display text-5xl font-black leading-none tracking-[-0.05em]">{value}</p></div>
}

function Timeline({ events, match, lineups }: { events: MatchTimelineEvent[]; match: Match; lineups: MatchLineup[] }) {
  return (
    <ol className="grid gap-4">
      {events.map((e, i) => {
        const side = eventSide(e, match, lineups)
        const left = side === 'home'
        const clubId = side === 'home' ? match.homeClubId : side === 'away' ? match.awayClubId : undefined
        const clubName = side === 'home' ? clubLabel(match.home) : side === 'away' ? clubLabel(match.away) : ''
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
                  {clubId != null && <span className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] py-0.5 pl-1 pr-2 ${e.scoringPlay ? 'text-fg' : 'text-muted'}`}><Crest clubId={clubId} className="h-5 w-5 rounded-md" /><span className="text-[10px] font-black uppercase tracking-[0.12em]">{clubName}</span></span>}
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

function Lineup({ lineup, match, lineups, events }: { lineup: MatchLineup; match: Match; lineups: MatchLineup[]; events: MatchTimelineEvent[] }) {
  const side = teamSide(lineup, match)
  const teamId = side === 'home' ? match.homeClubId : side === 'away' ? match.awayClubId : undefined
  const markers = lineupMarks(lineup, match, lineups, events)
  const accent = side === 'home'
    ? { a: '#22c55e', b: '#a3e635', glow: 'rgba(34,197,94,0.22)' }
    : { a: '#38bdf8', b: '#818cf8', glow: 'rgba(56,189,248,0.22)' }
  const starters = lineup.startXI.map(({ player }) => player)
  const groups = ROLE_ORDER.map((role) => ({ role, players: starters.filter((player) => roleKey(player.pos) === role) })).filter((group) => group.players.length > 0)

  return (
    <section className="relative min-w-0 overflow-hidden rounded-[28px] border border-white/10 p-4 sm:p-5"
      style={{ background: `radial-gradient(circle at 0% 0%, ${accent.glow}, transparent 48%), linear-gradient(155deg, rgba(255,255,255,0.07), rgba(255,255,255,0.015))` }}>
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-25 blur-3xl" style={{ background: accent.a }} />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            {teamId != null && <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white shadow-[0_10px_30px_rgba(0,0,0,0.28)]"><Crest clubId={teamId} className="h-11 w-11 rounded-xl" /></span>}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em]" style={{ color: accent.a }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent.b }} />Composition
              </div>
              <h3 className="truncate text-[clamp(1.5rem,3vw,2.1rem)] font-black leading-[0.95] tracking-[-0.04em] text-fg">{clubLabel(lineup.team.name)}</h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {lineup.formation && <span className="rounded-full border px-3 py-1 text-note font-black tracking-[0.08em]" style={{ borderColor: `${accent.a}66`, color: accent.a, background: `${accent.a}14` }}>{lineup.formation}</span>}
            <span className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-muted">XI</span>
          </div>
        </div>

        <div className="mt-5 grid gap-2">
          {groups.map(({ role, players }) => (
            <div key={role}>
              <div className="mb-2 mt-3 flex items-center gap-2 first:mt-0">
                <span className={`h-1.5 w-1.5 rounded-full ${ROLE_STYLES[role].dot}`} />
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted">{ROLE_STYLES[role].label}</span>
                <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-black text-muted">{players.length}</span>
              </div>
              <ul className="grid gap-2">
                {players.map((player, i) => <LineupPlayerRow key={player.internalId ?? player.id ?? `${player.name}-${i}`} player={player} marks={markers.get(playerKey(player)) ?? []} />)}
              </ul>
            </div>
          ))}
        </div>

        {lineup.substitutes.length > 0 && (
          <div className="mt-6">
            <div className="mb-3 flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-[10px] font-black text-muted">+</span>
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted">Banc</span>
              <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-black text-muted">{lineup.substitutes.length}</span>
            </div>
            <ul className="grid gap-2">
              {lineup.substitutes.map(({ player }, i) => <LineupPlayerRow key={player.internalId ?? player.id ?? `${player.name}-${i}`} player={player} marks={markers.get(playerKey(player)) ?? []} muted />)}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

function LineupPlayerRow({ player, marks, muted }: { player: LineupPlayer; marks: PlayerMark[]; muted?: boolean }) {
  const role = roleKey(player.pos)
  const pos = positionLabel(player.pos)
  const style = ROLE_STYLES[role]
  const inner = (
    <>
      <span className={`absolute inset-y-2 left-0 w-1 rounded-r-full ${style.bar} ${muted ? 'opacity-50' : ''}`} />
      <div className="relative shrink-0">
        {player.internalId
          ? <PlayerPhoto id={player.internalId} name={player.name} size="sm" className="!h-14 !w-14 !rounded-2xl !text-base ring-2 ring-white/15 sm:!h-16 sm:!w-16" />
          : <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.07] text-base font-black text-muted sm:h-16 sm:w-16">{(player.name || '?').slice(0, 1)}</div>}
        {player.number ? <span className="absolute -bottom-1.5 -right-1.5 grid h-6 min-w-6 place-items-center rounded-lg bg-bg px-1.5 text-[11px] font-black text-fg ring-1 ring-white/20">{player.number}</span> : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`truncate text-[1.02rem] font-black leading-tight tracking-[-0.02em] sm:text-[1.12rem] ${muted ? 'text-muted' : 'text-fg'}`}>{player.name}</span>
          {pos && <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] ${style.pill}`}>{pos}</span>}
        </div>
        {marks.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{marks.map((mark, i) => <MarkChip key={i} mark={mark} />)}</div>}
      </div>
      {player.internalId ? <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-muted transition group-hover:border-white/25 group-hover:bg-white/[0.1] group-hover:text-fg"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg></span> : null}
    </>
  )
  const cls = `group relative flex items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2.5 pl-4 transition-all duration-200 sm:gap-4 sm:px-4 ${player.internalId ? 'hover:-translate-y-0.5 hover:border-white/25' : ''}`
  const wrapperStyle = {
    background: muted ? 'linear-gradient(135deg, rgba(255,255,255,0.045), rgba(255,255,255,0.015))' : 'linear-gradient(135deg, rgba(255,255,255,0.10), rgba(255,255,255,0.025))',
    borderColor: muted ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.11)',
    opacity: muted ? 0.78 : 1,
  }
  return player.internalId
    ? <li><Link to={`/players/${player.internalId}`} className={cls} style={wrapperStyle}>{inner}</Link></li>
    : <li className={cls} style={wrapperStyle}>{inner}</li>
}
