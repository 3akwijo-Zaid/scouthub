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
    <section aria-labelledby="why" className="rounded-panel bg-raised p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 id="why" className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-black leading-none tracking-[-0.04em]">Pourquoi lui ?</h3>
        <p className="text-lg font-semibold text-accent">{verdict(match.score)}</p>
      </div>

      <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Reason title={shared.length > 0 ? `Il a ce qui rend ${target.name} rare` : `${target.name} est complet, lui aussi`}>
          {shared.length === 0 && <p className="mb-4 text-muted">Aucune statistique de {target.name} ne sort du lot parmi les {peers}. Son Statistical Twin est celui qui lui ressemble partout. L’essentiel de leur métier :</p>}
          <ul className="grid gap-4">
            {(shared.length > 0 ? shared : mainNumbers(target, match)).map((m) => <Shared key={m.key} m={m} target={target.name} twin={twin.name} peers={peers} />)}
          </ul>
        </Reason>

        <div className="grid content-start gap-8">
          <Reason title={match.roleCost === 0 ? 'Il fait le même métier' : 'Il vient d’un poste voisin'}>
            <p>
              {sameRole(target, twin) ? <>{capital(roleOf(twin))}, comme lui.</> : <>{capital(roleOf(twin))}, quand {target.name} est {roleOf(target)}.{match.roleCost > 0 && ` Cela lui coûte ${match.roleCost} points.`}</>}
              {twin.minutes != null && ` ${num(twin.minutes)} minutes jouées cette saison.`}
            </p>
          </Reason>
          <Reason title="Ce qui les sépare">
            {apart.length === 0 ? <p>Aucun écart qui se verrait sur le terrain.</p> : (
              <ul className="grid gap-1.5">
                {apart.map((m) => <li key={m.key}>{m.label} : <strong>{num(m.twinValue, 2)}</strong> contre {num(m.targetValue, 2)} <span className="whitespace-nowrap text-muted">(−{num(m.lost, 1)} points)</span></li>)}
              </ul>
            )}
          </Reason>
        </div>
      </div>

      {result.setAside > 0 && (
        <p className="mt-7 border-t border-line/25 pt-4 text-note text-muted">
          {num(result.setAside)} des {num(result.candidates)} joueurs comparés ont été écartés : ils n’atteignent pas la moitié de ses chiffres en {metricNames(sharedStrengthsOf(result))}.
        </p>
      )}
    </section>
  )
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const sharedStrengthsOf = (r: TwinResponse) => r.strengths.flatMap((key) => r.targetProfile.find((m) => m.key === key) ?? [])

function Reason({ title, children }: { title: string; children: ReactNode }) {
  return <div><h4 className="mb-3 text-lg font-bold leading-tight">{title}</h4>{children}</div>
}

/** One statistic, both values on the same scale: the ranks inside the role. */
function Shared({ m, target, twin, peers }: { m: MetricGap; target: string; twin: string; peers: string }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4">
      <span className="font-semibold">{m.label}</span>
      <span className="font-display text-2xl font-black [font-stretch:75%]"><span className="text-accent"><span className="sr-only">{twin} : </span>{num(m.twinValue, 2)}</span> <span className="text-base font-semibold text-muted">contre <span className="sr-only">{target} : </span>{num(m.targetValue, 2)}</span></span>
      <span className="relative col-span-2 mt-2 block h-2 rounded-full bg-bg" aria-hidden="true">
        <Mark at={m.targetPercentile} className="bg-blue" />
        <Mark at={m.twinPercentile} className="bg-accent" />
      </span>
      <span className="col-span-2 mt-2 text-note text-muted">Devant {Math.round(m.twinPercentile)} % des {peers}{Math.round(m.targetPercentile) !== Math.round(m.twinPercentile) && `, ${target} devant ${Math.round(m.targetPercentile)} %`}</span>
    </li>
  )
}

function Mark({ at, className }: { at: number; className: string }) {
  return <span className={cx('absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-raised', className)} style={{ left: `${Math.min(98, Math.max(2, at))}%` }} />
}
