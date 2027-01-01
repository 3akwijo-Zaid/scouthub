import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { num, plural } from '@/lib/format'
import { Crest, cx, Section, useSeen } from '@/ui'
import { getPlayerMatches, type PlayerMatch } from './api'
import { Ball, Shoe } from './NewsIcon'
import { dayName, opponent } from './words'

const FULL = 85
const YOUNG = 21

interface Step { at: number; label: string }

/** The first times worth a mark on the line. */
function steps(list: PlayerMatch[], young: boolean): Step[] {
  if (!young) return []
  // Milestone positions only (labels intentionally omitted)
  const at = new Map<number, string>()
  const goalIdx = list.findIndex((m) => m.goals > 0); if (goalIdx >= 0) at.set(goalIdx, '')
  const assistIdx = list.findIndex((m) => m.assists > 0); if (assistIdx >= 0) at.set(assistIdx, '')
  const fullIdx = list.findIndex((m) => m.minutes >= FULL); if (fullIdx >= 0) at.set(fullIdx, '')
  return [...at].map(([i, label]) => ({ at: i, label })).sort((a, b) => a.at - b.at)
}

/** One sentence: where he started and where he is. */
function headline(list: PlayerMatch[], young: boolean): string {
  const first = list[0], last = list[list.length - 1]
  const mean = (l: PlayerMatch[]) => l.reduce((s, m) => s + m.minutes, 0) / Math.max(1, l.length)
  if (young && list.length > 5 && last.minutes >= first.minutes + 30 && mean(list.slice(-4)) > mean(list.slice(0, 4)) + 15) {
    return `De ${plural(first.minutes, 'minute')} contre ${opponent(first.match)} à ${num(last.minutes)} contre ${opponent(last.match)}.`
  }
  const goals = list.reduce((s, m) => s + m.goals, 0), passes = list.reduce((s, m) => s + m.assists, 0)
  const did = [goals && plural(goals, 'but'), passes && plural(passes, 'passe décisive', 'passes décisives')].filter(Boolean).join(' et ')
  return `${plural(list.length, 'match', 'matchs')}, ${num(list.reduce((s, m) => s + m.minutes, 0))} minutes${did ? `, ${did}` : ''}.`
}

/** The line of matches. On a phone it opens on the latest ones; the bars rise when it is seen. */
function Strip({ children, onLeave }: { children: ReactNode; onLeave: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useSeen(box)
  useEffect(() => { box.current?.scrollTo({ left: box.current.scrollWidth }) }, [])
  return <div ref={box} className={cx('-mx-4 mt-6 overflow-x-auto px-4 [scrollbar-width:thin] sm:mx-0 sm:px-0', seen && 'is-in')} onPointerLeave={onLeave}>{children}</div>
}

/** Match after match: how long he played, when he scored. The only figures a beginner has, and the best ones. */
export function Story({ player, age }: { player: { id: number; name: string }; age: number | null }) {
  const [all, setAll] = useState<PlayerMatch[] | null>(null)
  useEffect(() => {
    let live = true
    setAll(null)
    getPlayerMatches(player.id).then((m) => { if (live) setAll(m) }).catch(() => { if (live) setAll([]) })
    return () => { live = false }
  }, [player.id])

  const young = age != null && age <= YOUNG
  // the whole way of a young player; for the others, the season being played
  const list = useMemo(() => { const l = all ?? []; return young ? l.slice(-48) : l.filter((m) => m.season === l[l.length - 1].season) }, [all, young])
  const marks = useMemo(() => (all && list.length === all.length ? steps(list, young) : []), [all, list, young])
  const [at, setAt] = useState<number | null>(null)
  if (list.length === 0) return null

  const now = at ?? list.length - 1, m = list[now]
  const mark = marks.find((s) => s.at === now)
  return (
    <Section id="histoire" title={young ? 'Son histoire' : 'Match après match'} className="mt-14">
      <p className="max-w-4xl text-[clamp(1.75rem,4.2vw,3.5rem)] font-black leading-[0.95] tracking-[-0.045em]">{headline(list, young)}</p>
      <div className="mt-4 flex min-h-[3.25rem] flex-wrap items-center gap-x-4 gap-y-1" aria-live="polite">
        <Crest clubId={m.match.atHome ? m.match.awayClubId : m.match.homeClubId} className="h-9 w-9" />
        <p className="leading-snug">
          <strong>{mark ? `${mark.label}. ` : ''}{m.minutes} min</strong> contre {opponent(m.match)}{m.match.homeGoals != null && <>, {num(m.match.homeGoals)}–{num(m.match.awayGoals)}</>}
          <span className="block text-note text-muted">{dayName(new Date(`${m.match.day}T12:00`))}{m.goals > 0 && `, ${plural(m.goals, 'but')}`}{m.assists > 0 && `, ${plural(m.assists, 'passe décisive', 'passes décisives')}`}</span>
        </p>
      </div>
      <Strip onLeave={() => setAt(null)}>
        <ol className="sh-story" style={{ '--n': list.length } as CSSProperties}>
          {list.map((x, i) => {
            const nth = marks.findIndex((s) => s.at === i), step = marks[nth]
            // two marks side by side: the second one is written higher
            const high = nth > 0 && step.at - marks[nth - 1].at < 9 && !(nth > 1 && marks[nth - 1].at - marks[nth - 2].at < 9)
            return (
              <li key={x.match.id} className={cx(i > 0 && list[i - 1].season !== x.season && 'is-new')}>
                <button type="button" onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} aria-current={i === now || undefined}
                  aria-label={`${dayName(new Date(`${x.match.day}T12:00`))}, contre ${opponent(x.match)} : ${x.minutes} minutes${x.goals ? `, ${plural(x.goals, 'but')}` : ''}${step ? `. ${step.label}` : ''}`}>
                  {step && <span className={cx('sh-story-step', high && 'is-high')}>{step.label.split(',')[0]}</span>}
                  {x.goals > 0 && <span className="sh-story-goal"><Ball size={20} />{x.goals > 1 && <b>{x.goals}</b>}</span>}
                  {x.assists > 0 && <span className="sh-story-assist"><Shoe size={20} />{x.assists > 1 && <b>{x.assists}</b>}</span>}
                  <i style={{ height: `${Math.max(4, Math.min(100, (x.minutes / 95) * 100))}%`, '--i': i } as CSSProperties} className={cx(step && 'is-step')} />
                </button>
              </li>
            )
          })}
        </ol>
      </Strip>
      <p className="mt-3 text-note text-muted">Une barre par match joué, haute comme son temps de jeu. Cinq grands championnats, {young ? 'depuis août 2025' : 'saison en cours'}.</p>
    </Section>
  )
}
