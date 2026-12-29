import { useState } from 'react'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import type { TwinPlayer } from '@/features/twins/types'
import { money, monthYear, num } from '@/lib/format'
import { Button, cx, PlayerPhoto, useFlip } from '@/ui'
import { Slider } from './Slider'
import { DEFAULT_WEIGHTS, type Candidate, type Weights } from '../rank'

const SHOWN = 8

const PRIORITIES: { key: keyof Weights; label: string }[] = [
  { key: 'style', label: 'Le même style de jeu' },
  { key: 'price', label: 'Un petit prix' },
  { key: 'age', label: 'De la jeunesse' },
]

const LEVELS = ['Sans importance', 'Un peu', 'Important', 'Décisif']
const level = (v: number) => LEVELS[v === 0 ? 0 : v <= 33 ? 1 : v <= 66 ? 2 : 3]

/** The ranking, live: moving a priority makes the rows change places. */
export function Board({ list, chosen, weights, busy, target, onWeights, onPick }: {
  list: Candidate[]
  chosen: Candidate
  weights: Weights
  busy: boolean
  target: TwinPlayer
  onWeights: (w: Weights) => void
  onPick: (c: Candidate) => void
}) {
  const [all, setAll] = useState(false)
  const rows = all ? list : list.slice(0, SHOWN)
  const ref = useFlip<HTMLOListElement>(rows.map((c) => c.match.player.id).join())
  const changed = PRIORITIES.some((p) => weights[p.key] !== DEFAULT_WEIGHTS[p.key])

  return (
    <section aria-labelledby="classement" className="grid gap-x-12 gap-y-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2 id="classement" className="text-[clamp(2rem,3.4vw,3rem)] font-black leading-[0.95]">Ce qui compte pour vous</h2>
        <div className="mt-6 grid gap-6">
          {PRIORITIES.map((p) => (
            <Slider key={p.key} label={p.label} min={0} max={100} step={5} value={weights[p.key]} show={level(weights[p.key])} onChange={(v) => onWeights({ ...weights, [p.key]: v })} />
          ))}
        </div>
        <p className="mt-5 text-note text-muted">La note compare les candidats entre eux : 100 pour le meilleur de la liste sur chaque priorité, 0 pour le dernier.</p>
        {changed && <Button size="sm" variant="secondary" className="mt-4" onClick={() => onWeights(DEFAULT_WEIGHTS)}>Revenir à l’équilibre de départ</Button>}
      </div>

      <div className={cx('min-w-0 transition-opacity', busy && 'opacity-60')} aria-busy={busy}>
        <ol ref={ref} className="grid gap-2">
          {rows.map((c, i) => {
            const p = c.match.player
            const on = c === chosen
            return (
              <li key={p.id} data-flip={p.id}
                className={cx('group relative grid grid-cols-[2.25rem_3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded-2xl py-2.5 pl-3 pr-2 transition-colors sm:grid-cols-[3.5rem_4rem_minmax(0,1fr)_8.5rem_7rem_auto] sm:gap-x-4 sm:pr-4',
                  on ? 'bg-accent text-bg' : 'bg-mist hover:bg-raised')}>
                <span className="text-center font-display text-3xl font-black [font-stretch:62%] sm:text-5xl">{i + 1}</span>
                <PlayerPhoto id={p.id} name={p.name} size="lg" className="!h-14 !w-14 transition-transform duration-300 group-hover:scale-110 sm:!h-16 sm:!w-16" />
                <span className="min-w-0">
                  <button type="button" onClick={() => onPick(c)} aria-pressed={on} className={cx('block max-w-full truncate text-left text-lg font-bold leading-tight after:absolute after:inset-0', on && 'focus-visible:outline-bg')}>{p.name}</button>
                  <span className={cx('block truncate text-note', on ? 'text-bg/85' : 'text-muted')}>{[p.club, p.age != null && `${p.age} ans`].filter(Boolean).join(', ')}</span>
                  <span className={cx('block truncate text-note sm:hidden', on ? 'font-semibold' : 'text-fg')}>{money(p.marketValue)}, {num(c.match.score, 1)} % commun</span>
                </span>
                <span className="hidden sm:block">
                  <span className="block font-bold">{money(p.marketValue)}</span>
                  <span className={cx('block text-note', on ? 'text-bg/85' : 'text-muted')}>{c.player?.contractExpiration ? `Contrat : ${monthYear(c.player.contractExpiration)}` : 'Contrat inconnu'}</span>
                </span>
                <span className="hidden sm:block">
                  <span className="block font-bold">{num(c.match.score, 1)} %</span>
                  <span className={cx('block text-note', on ? 'text-bg/85' : 'text-muted')}>de profil commun</span>
                </span>
                <span className="relative z-10 flex items-center gap-1">
                  <span className="hidden w-16 text-right font-display text-3xl font-black [font-stretch:62%] md:block"><span className="sr-only">Note : </span>{Math.round(c.total)}</span>
                  {p.id != null && <span className={cx(on && 'rounded-full bg-bg text-fg')}><ShortlistButton compact player={{ id: p.id, name: p.name }} /></span>}
                </span>
                <span aria-hidden="true" className={cx('absolute bottom-0 left-0 h-1 transition-[width] duration-500', on ? 'bg-bg/60' : 'bg-accent')} style={{ width: `${c.total}%` }} />
              </li>
            )
          })}
        </ol>
        {list.length > SHOWN && (
          <Button variant="secondary" className="mt-4" onClick={() => setAll(!all)}>{all ? `Garder les ${SHOWN} premiers` : `Voir les ${list.length} candidats`}</Button>
        )}
        <p className="sr-only" aria-live="polite">Premier pour remplacer {target.name} : {list[0].match.player.name}.</p>
      </div>
    </section>
  )
}
