import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { Icon, cx, photoUrl, Shirt } from '@/ui'
import { getFirstTimes, type FirstTime } from './api'
import { dayName, opponent } from './words'
import { Ball } from './NewsIcon'

const WHAT = { GOAL: 'Premier but', DEBUT: 'Première apparition', FULL: 'Premier match entier' } as const

function shortName(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length < 2 || name.length <= 14) return name
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`
}

/** Young players on the day something happened to them for the first time. Shows nothing when there is no news. */
export function FirstTimes({ limit = 12, className }: { limit?: number; className?: string }) {
  const [firsts, setFirsts] = useState<FirstTime[]>([])
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    let live = true
    getFirstTimes(30, limit).then((f) => { if (live) setFirsts(f) }).catch(() => {}) // the page works without this news
    return () => { live = false }
  }, [limit])
  if (firsts.length === 0) return null
  const scroll = (dir: number) => list.current?.scrollBy({ left: dir * Math.round((list.current.clientWidth || 320) * 0.72), behavior: 'smooth' })
  return (
    <section aria-labelledby="premieres" className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="premieres" className="text-[clamp(1.75rem,4vw,3.25rem)] font-black leading-none tracking-[-0.04em]">Vous les aurez vus <span className="text-accent">débuter</span></h2>
          <p className="mt-2 text-note text-muted">20 ans au plus. Dans les cinq grands championnats.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Faire défiler vers la gauche" onClick={() => scroll(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-line/30 bg-bg/70 text-muted transition hover:border-accent/40 hover:text-fg">
            <Icon name="back" className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Faire défiler vers la droite" onClick={() => scroll(1)} className="grid h-10 w-10 place-items-center rounded-full border border-line/30 bg-bg/70 text-muted transition hover:border-accent/40 hover:text-fg">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>
      </div>
      <ul ref={list} className="-mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:thin] sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10">
        {firsts.map((f) => <li key={`${f.playerId}-${f.match.id}`} className="w-[15.5rem] shrink-0 snap-start"><First first={f} /></li>)}
      </ul>
    </section>
  )
}

function First({ first: f }: { first: FirstTime }) {
  const goal = f.kind === 'GOAL'
  const [photo, setPhoto] = useState<'wait' | 'ok' | 'none'>('wait')
  return (
    <article className="group relative isolate flex h-[23rem] flex-col justify-end overflow-hidden rounded-[1.5rem] bg-raised p-4 transition-colors duration-300 hover:bg-accent hover:text-bg">
      <span aria-hidden="true" className="absolute -right-2 -top-3 -z-10 font-display text-[9rem] font-black leading-none tracking-[-0.08em] text-fg/10 transition-colors duration-300 group-hover:text-bg/20">{f.age}</span>
      <span aria-hidden="true" className="absolute inset-x-0 top-5 bottom-[2.2rem] -z-10 flex items-start justify-center px-3">
        {photo !== 'ok' && <Shirt kit="empty-dark" className="mt-10 h-28 w-32 opacity-60" />}
        {photo !== 'none' && <img src={photoUrl(f.playerId)} alt="" loading="lazy" referrerPolicy="no-referrer" onLoad={() => setPhoto('ok')} onError={() => setPhoto('none')}
          className={cx('max-h-full w-auto max-w-full object-contain object-top [mask-image:linear-gradient(to_bottom,black_86%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,black_86%,transparent_100%)] transition-[transform,opacity] duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.03]', photo !== 'ok' && 'opacity-0')} />}
      </span>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-36 bg-raised transition-colors duration-300 group-hover:bg-accent" />
      <p className="flex items-center gap-2 font-bold text-accent group-hover:text-bg">{goal && <Ball size={20} className="transition-transform duration-700 group-hover:rotate-[360deg]" />}{WHAT[f.kind]}</p>
      <h3 className="mt-1 text-xl font-black leading-tight tracking-[-0.03em]">
        <Link to={`/players/${f.playerId}`} className="after:absolute after:inset-0 after:content-['']">{shortName(f.playerName)}</Link>
      </h3>
      <p className="mt-1 text-note leading-snug opacity-80">{f.age} ans. Contre {opponent(f.match)}, {dayName(new Date(`${f.match.day}T12:00`))}, {f.minutes} min.</p>
      <span className="absolute right-3 top-3"><ShortlistButton player={{ id: f.playerId, name: f.playerName }} compact /></span>
    </article>
  )
}
