import { useEffect, useMemo, useRef, useState } from 'react'
import { inline, leagueLabel } from '@/lib/format'
import { CountUp, cx, CutOut, Section, useCalm, useSeen } from '@/ui'
import type { Player } from '../api'
import { destinations, transferTo, type Move, type Transfer } from '../transfer'

/** What his season would be worth in another league: he flies there, and his ranks move with him. */
export function VirtualTransfer({ player, players }: { player: Player; players: Player[] }) {
  const leagues = useMemo(() => destinations(player, players), [player, players])
  const [picked, setPicked] = useState<string | null>(null)
  const league = picked && leagues.includes(picked) ? picked : leagues[0]
  const transfer = useMemo(() => (league ? transferTo(player, players, league) : null), [player, players, league])
  if (!league || !transfer) return null

  return (
    <Section id="transfert" title="Transfert virtuel" className="mt-14"
      note={`Les mêmes chiffres, mais classés parmi les joueurs d’un autre championnat. Comparé ${transfer.scope}.`}>
      <div role="radiogroup" aria-label="Championnat d’arrivée" className="flex flex-wrap items-baseline gap-x-7 gap-y-1">
        {leagues.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={l === league} onClick={() => setPicked(l)}
            className={cx('sh-stretch font-display text-[clamp(1.35rem,3vw,2.3rem)] font-black tracking-[-0.035em]', l === league ? 'is-on text-accent' : 'text-muted hover:text-fg')}>{leagueLabel(l)}</button>
        ))}
      </div>
      <Flight player={player} to={league} />
      <p className="mt-6 max-w-[26ch] font-display text-[clamp(1.6rem,3.4vw,2.9rem)] font-black leading-[1.02] tracking-[-0.035em] sm:max-w-[34ch]" aria-live="polite">{verdict(transfer, league)}</p>
      <ul className="mt-6 divide-y divide-line/15">
        {transfer.moves.map((m) => <Row key={m.key} move={m} field={transfer.field} league={league} />)}
      </ul>
      <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-note text-muted">
        {player.league && <span className="inline-flex items-center gap-2"><i aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-line bg-bg" />Son rang en {leagueLabel(player.league)}</span>}
        <span className="inline-flex items-center gap-2"><i aria-hidden="true" className="h-4 w-4 rounded-full bg-accent" />Son rang en {leagueLabel(league)}</span>
        <span>À droite, les meilleurs.</span>
      </p>
      <p className="mt-3 max-w-[70ch] text-note text-muted">Ce n’est pas une prédiction : le niveau de chaque championnat n’est pas corrigé. Marquer autant face à de meilleures défenses serait plus difficile.</p>
    </Section>
  )
}

/** The flight itself: x at constant speed and y as a parabola, so the photo stays exactly on the dashed line. */
function Flight({ player, to }: { player: Player; to: string }) {
  const box = useRef<HTMLDivElement>(null)
  const across = useRef<HTMLDivElement>(null)
  const up = useRef<HTMLDivElement>(null)
  const line = useRef<SVGPathElement>(null)
  const seen = useSeen(box)
  const calm = useCalm()

  useEffect(() => {
    if (!seen || calm) return
    const timing = { duration: 1050, easing: 'linear' }
    const height = (box.current?.clientHeight ?? 0) * 0.4
    const running = [
      across.current?.animate([{ left: 'var(--from)' }, { left: 'var(--to)' }], timing),
      up.current?.animate([
        { transform: 'translateY(0) rotate(-14deg) scale(.82)', easing: 'cubic-bezier(.33,.67,.67,1)' },
        { transform: `translateY(${-height}px) rotate(0deg) scale(1.12)`, easing: 'cubic-bezier(.33,0,.67,.33)' },
        { transform: 'translateY(0) rotate(0deg) scale(1)' },
      ], { duration: 1050 }),
      line.current?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing),
    ]
    return () => running.forEach((a) => a?.cancel())
  }, [to, seen, calm])

  return (
    <div ref={box} className="relative sh-sky -mx-4 mt-4 h-72 overflow-hidden [--from:18%] [--to:82%] sm:-mx-8 lg:-mx-10 sm:h-[21rem] sm:[--from:9%] sm:[--to:91%]" aria-hidden="true">
      <Name text={player.league ? leagueLabel(player.league) : player.club ?? 'Aujourd’hui'} className="left-4 text-left text-muted/45 sm:left-8 lg:left-10" />
      <Name key={to} text={leagueLabel(to)} className={cx('right-4 sm:right-8 lg:right-10 text-right text-accent', !calm && 'motion-safe:animate-[sh-page_500ms_650ms_both]')} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute bottom-[5.4rem] left-[18%] h-[40%] w-[64%] overflow-visible sm:left-[9%] sm:w-[82%]">
        <defs><mask id="sh-flight" maskUnits="userSpaceOnUse" x="-10" y="-20" width="120" height="140"><path ref={line} d="M0 100Q50 -100 100 100" pathLength={1} fill="none" stroke="#fff" strokeWidth="14" strokeDasharray="1" /></mask></defs>
        <path d="M0 100Q50 -100 100 100" mask="url(#sh-flight)" fill="none" stroke="rgb(var(--sh-accent))" strokeWidth="2.5" strokeDasharray="7 8" strokeLinecap="round" className="[vector-effect:non-scaling-stroke]" />
      </svg>
      <span className="absolute bottom-[1.6rem] left-[var(--to)] h-7 w-32 -translate-x-1/2 rounded-[50%] border-2 border-accent bg-accent/15 shadow-[0_0_40px_10px_rgb(var(--sh-accent)/.25)]" />
      <span className="absolute bottom-[1.6rem] left-[var(--from)] h-7 w-28 -translate-x-1/2 rounded-[50%] border-2 border-dashed border-line/50" />
      <div ref={across} className="absolute bottom-[1.9rem] left-[var(--to)] -translate-x-1/2">
        <div ref={up}><span className="relative block h-32 w-32"><CutOut id={player.id} name={player.name} className="!bottom-0 !h-32 !w-32" /></span></div>
      </div>
    </div>
  )
}

const Name = ({ text, className }: { text: string; className: string }) => (
  <span className={cx('absolute top-3 max-w-[48%] font-display text-[clamp(1.7rem,7vw,6rem)] font-black leading-[0.9] tracking-[-0.045em]', className)}>{text}</span>
)

function Row({ move: m, field, league }: { move: Move; field: number; league: string }) {
  const at = (v: number) => `calc(${v}% * 0.96 + 2%)`
  const up = m.now !== null && m.then - m.now >= 5
  const down = m.now !== null && m.now - m.then >= 5
  return (
    <li className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)_9rem]">
      <span className="font-medium">{m.label}</span>
      <span className="order-last col-span-2 sm:order-none sm:col-span-1" role="img"
        aria-label={`${m.label} : ${ordinal(m.rank)} sur ${field} en ${leagueLabel(league)}${m.now === null ? '' : `, devant ${m.then} % des joueurs contre ${m.now} % aujourd’hui`}`}>
        <span className="relative block h-9">
          <i className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised" />
          {m.now !== null && <i className={cx('absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full transition-all duration-700 ease-[cubic-bezier(.2,.9,.25,1)]', up ? 'bg-up/70' : down ? 'bg-down/70' : 'bg-line/40')}
            style={{ left: at(Math.min(m.now, m.then)), width: `${Math.abs(m.then - m.now) * 0.96}%` }} />}
          {m.now !== null && <i className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-line bg-bg" style={{ left: at(m.now) }} />}
          <i className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-4 ring-bg transition-[left,transform] duration-700 ease-[cubic-bezier(.2,.9,.25,1)] group-hover:scale-125" style={{ left: at(m.then) }} />
        </span>
      </span>
      <span className="text-right">
        <span className="font-display text-2xl font-black tracking-[-0.03em]"><CountUp value={m.rank} format={(n) => ordinal(Math.round(n))} duration={700} /></span>
        <span className="text-note text-muted"> sur {field}</span>
      </span>
    </li>
  )
}

const ordinal = (n: number) => (n < 1 ? '–' : n === 1 ? '1er' : `${n}e`)

function verdict({ moves, change }: Transfer, league: string): string {
  const where = leagueLabel(league)
  const strong = moves.filter((m) => m.then >= 80).sort((a, b) => b.then - a.then).slice(0, 2).map((m) => inline(m.label))
  if (strong.length) return `En ${where}, il serait parmi les meilleurs pour ${list(strong)}.`
  if (change === null) return `En ${where}, ses chiffres le placent dans le peloton de son poste.`
  if (Math.abs(change) < 3) return `En ${where}, il garderait à peu près le même rang.`
  return change > 0 ? `En ${where}, il gagnerait des places sur les joueurs de son poste.` : `En ${where}, il perdrait des places sur les joueurs de son poste.`
}

const list = (words: string[]) => words.map((w) => `les ${w}`).join(' et ')
