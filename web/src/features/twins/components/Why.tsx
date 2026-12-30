import type { ReactNode } from 'react'
import { cx } from '@/ui'
import { num } from '@/lib/format'
import { differences, mainNumbers, metricNames, roleOf, sameRole, sharedStrengths, verdict } from '../reasons'
import type { MetricGap, TwinMatch, TwinResponse } from '../types'

/** Why this player is the Statistical Twin: what they share, what it is worth in his role, what separates them. */
export function Why({ result, match }: { result: TwinResponse; match: TwinMatch }) {
  const { target, strengths, peers } = result
  const twin = match.player
  const shared = sharedStrengths(match, strengths)
  const apart = differences(match, strengths)
  return (
    <section aria-labelledby="why">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h3 id="why" className="text-[clamp(2rem,4vw,3.25rem)] font-black leading-[0.9] tracking-[-0.05em]">
          Pourquoi lui<span className="text-accent"> ?</span>
        </h3>
        <p className="font-display text-xl font-black leading-none tracking-[-0.03em] text-accent [font-stretch:75%] sm:text-2xl">{verdict(match.score)}</p>
      </div>

      <div className="mt-6 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Reason title={shared.length > 0 ? `Il a ce qui rend ${target.name} rare` : `${target.name} est complet, lui aussi`}>
          {shared.length === 0 && <p className="mb-5 text-muted">Aucune statistique de {target.name} ne sort du lot parmi les {peers}. Son Statistical Twin est celui qui lui ressemble partout. L’essentiel de leur métier :</p>}
          <ul className="grid gap-5">
            {(shared.length > 0 ? shared : mainNumbers(target, match)).map((m) => <Shared key={m.key} m={m} target={target.name} twin={twin.name} peers={peers} />)}
          </ul>
        </Reason>

        <div className="grid content-start gap-7">
          <Reason title={match.roleCost === 0 ? 'Il fait le même métier' : 'Il vient d’un poste voisin'}>
            <p>
              {sameRole(target, twin) ? <><strong className="font-semibold">{capital(roleOf(twin))}</strong>, comme lui.</> : <><strong className="font-semibold">{capital(roleOf(twin))}</strong>, quand {target.name} est {roleOf(target)}.{match.roleCost > 0 && ` Cela lui coûte ${match.roleCost} points.`}</>}
              {twin.minutes != null && ` ${num(twin.minutes)} minutes jouées cette saison.`}
            </p>
          </Reason>
          <Reason title="Ce qui les sépare">
            {apart.length === 0 ? <p className="text-muted">Aucun écart qui se verrait sur le terrain.</p> : (
              <ul className="grid gap-2.5">
                {apart.map((m) => (
                  <li key={m.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line/15 pb-2 last:border-0 last:pb-0">
                    <span>
                      <strong className="font-semibold">{m.label}</strong> : <span className="font-semibold text-sky">{num(m.targetValue, 2)}</span>{' '}
                      <span className="text-muted">contre</span> <span className="font-semibold text-accent">{num(m.twinValue, 2)}</span>
                    </span>
                    <span className="whitespace-nowrap rounded bg-warn/10 px-1.5 py-0.5 text-note font-bold text-warn">−{num(m.lost, 1)} pts</span>
                  </li>
                ))}
              </ul>
            )}
          </Reason>
        </div>
      </div>

      {result.setAside > 0 && (
        <div className="mt-8 flex items-center gap-4 rounded-2xl bg-bg/50 px-4 py-3.5 sm:px-5">
          <span className="font-display text-3xl font-black leading-none [font-stretch:72%] text-fg sm:text-4xl">{num(result.setAside)}</span>
          <p className="text-note text-muted">
            des <strong className="font-semibold text-fg">{num(result.candidates)}</strong> joueurs comparés ont été écartés : ils n’atteignent pas la moitié de ses chiffres en <strong className="font-semibold text-fg">{metricNames(sharedStrengthsOf(result))}</strong>.
          </p>
        </div>
      )}
    </section>
  )
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const sharedStrengthsOf = (r: TwinResponse) => r.strengths.flatMap((key) => r.targetProfile.find((m) => m.key === key) ?? [])

function Reason({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-3 font-display text-xl font-black leading-tight tracking-[-0.03em] [font-stretch:88%]">{title}</h4>
      {children}
    </div>
  )
}

/** One statistic, both values on the same scale: the player we start from first and larger, then his twin. */
function Shared({ m, target, twin, peers }: { m: MetricGap; target: string; twin: string; peers: string }) {
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">{m.label}</span>
        <span className="flex items-baseline gap-1.5 font-display leading-none [font-stretch:75%]">
          <span className="text-3xl font-black text-sky sm:text-4xl"><span className="sr-only">{target} : </span>{num(m.targetValue, 2)}</span>
          <span className="font-sans text-note font-semibold text-muted">contre <span className="font-display text-lg font-black leading-none text-accent [font-stretch:75%] sm:text-xl"><span className="sr-only">{twin} : </span>{num(m.twinValue, 2)}</span></span>
        </span>
      </div>
      <span className="relative mt-2.5 block h-2.5 rounded-full bg-bg/80" aria-hidden="true">
        <Mark at={m.targetPercentile} className="bg-sky" />
        <Mark at={m.twinPercentile} className="bg-accent" />
      </span>
      <p className="mt-2 text-note text-muted">
        <strong className="font-semibold text-fg">{target}</strong> devant <strong className="font-semibold text-sky">{Math.round(m.targetPercentile)} %</strong> des {peers}
        {Math.round(m.targetPercentile) !== Math.round(m.twinPercentile) && <> · {twin} devant <strong className="font-semibold text-accent">{Math.round(m.twinPercentile)} %</strong></>}
      </p>
    </li>
  )
}

function Mark({ at, className }: { at: number; className: string }) {
  return <span className={cx('absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-mist', className)} style={{ left: `${Math.min(98, Math.max(2, at))}%` }} />
}
