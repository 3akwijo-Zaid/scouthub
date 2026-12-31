import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { clubLabel } from '@/lib/format'
import type { MatchInfo } from '@/features/shortlist/api'
import { useShortlist } from '@/features/shortlist/store'
import { Crest, PlayerPhoto } from '@/ui'
import { useClubs } from './api'
import { Ball } from './NewsIcon'
import { when } from './words'

interface Ticket { match: MatchInfo; players: { id: number; name: string }[] }

/** The next matches of the followed players and teams, the soonest first. */
export function Coming({ title = 'Leurs prochains matchs', className }: { title?: string; className?: string }) {
  const items = useShortlist((s) => s.items)
  const { clubs, load } = useClubs()
  useEffect(() => { void load() }, [load])
  const tickets = useMemo(() => {
    const by = new Map<number, Ticket>()
    for (const c of clubs) if (c.nextMatch) by.set(c.nextMatch.id, { match: c.nextMatch, players: [] })
    for (const i of items) {
      if (!i.nextMatch || i.status === 'DISMISSED') continue
      const t = by.get(i.nextMatch.id) ?? { match: i.nextMatch, players: [] }
      t.players.push({ id: i.playerId, name: i.name })
      by.set(i.nextMatch.id, t)
    }
    return [...by.values()].sort((a, b) => (a.match.kickoff ?? `${a.match.day}T23`).localeCompare(b.match.kickoff ?? `${b.match.day}T23`)).slice(0, 12)
  }, [items, clubs])
  if (tickets.length === 0) return null
  return (
    <section aria-labelledby="prochains" className={className}>
      <div className="mb-4 flex items-baseline justify-between gap-4"><h2 id="prochains" className="text-section">{title}</h2><Link to="/matchs" className="sh-link text-note">Tous les matchs</Link></div>
      <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:thin] sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10">
        {tickets.map(({ match: m, players }) => (
          <li key={m.id} className="sh-coming w-[19rem] shrink-0 snap-start rounded-[1.5rem] bg-raised p-5">
            <p className="font-bold text-accent first-letter:uppercase">{when(m)}</p>
            {/* the ball goes from one crest to the other when the card is pointed at */}
            <div className="relative mt-4 flex items-center justify-between" aria-hidden="true">
              <Crest clubId={m.homeClubId} className="h-14 w-14 !rounded-xl !p-1.5" />
              <svg viewBox="0 0 120 44" className="absolute inset-x-[4.2rem] -top-1 h-11 w-[calc(100%-8.4rem)] overflow-visible text-line" fill="none"><path d="M2 40Q60 -14 118 40" stroke="currentColor" strokeWidth="2" strokeDasharray="3 6" vectorEffect="non-scaling-stroke" /></svg>
              <span className="sh-coming-ball"><Ball size={24} /></span>
              <Crest clubId={m.awayClubId} className="h-14 w-14 !rounded-xl !p-1.5" />
            </div>
            <p className="mt-4 text-lg font-black leading-tight tracking-[-0.02em]">{clubLabel(m.home)} – {clubLabel(m.away)}</p>
            {players.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {players.slice(0, 4).map((p) => <li key={p.id}><Link to={`/players/${p.id}`} className="flex items-center gap-2 rounded-full bg-mist py-1 pl-1 pr-3 text-note font-semibold hover:bg-accent hover:text-bg"><PlayerPhoto id={p.id} name={p.name} size="sm" className="!h-7 !w-7" />{p.name.split(' ').slice(-1)}</Link></li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
