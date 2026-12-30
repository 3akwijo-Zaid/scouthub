import type { TwinPlayer } from '@/features/twins/types'
import { money, num, playerLine } from '@/lib/format'
import { Button, CountUp, Crest, FaceReveal } from '@/ui'
import { why } from '@/features/twins/reasons'
import { Slider } from './Slider'
import type { Candidate } from '../rank'

/** The mission at a glance: who leaves, who comes first right now, and the two limits. */
export function Brief({ target, chosen, budget, maxAge, candidates, setAside, strengths, onBudget, onAge, onRestart }: {
  target: TwinPlayer
  chosen?: Candidate
  budget: number
  maxAge: number
  candidates: number
  setAside: number
  strengths: string[]
  onBudget: (v: number) => void
  onAge: (v: number) => void
  onRestart: () => void
}) {
  const twin = chosen?.match.player
  // the slider goes up to what the leaving player is worth; its last step means "no limit"
  const top = Math.max(5, Math.ceil((target.marketValue ?? 100e6) / 1e6))
  const saved = target.marketValue != null && twin?.marketValue != null ? target.marketValue - twin.marketValue : null
  return (
    <section aria-label={`Mission : remplacer ${target.name}`} className="grid overflow-hidden rounded-[1.75rem] bg-mist lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      {/* the key restarts the reveal when the first choice changes */}
      <FaceReveal key={twin?.id ?? 'none'} front={target} back={twin} radius={0.26} photo className="min-h-[24rem] sm:min-h-[30rem]">
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-transparent" />
        <div className="pointer-events-none absolute inset-x-5 bottom-5 sm:inset-x-8 sm:bottom-7">
          <p className="text-lg font-semibold">Il part. Valeur : {money(target.marketValue)}</p>
          <h1 className="text-[clamp(2.5rem,6vw,5.5rem)] font-black leading-[0.88] tracking-[-0.045em]">{target.name}</h1>
          <p className="mt-2 text-fg/85"><Crest playerId={target.id} className="h-6 w-6" /> {playerLine(target)}</p>
        </div>
      </FaceReveal>

      <div className="flex flex-col justify-between gap-8 p-5 sm:p-8">
        {twin && (
          <div aria-live="polite">
            <p className="text-lg font-semibold text-muted">Premier choix</p>
            <p className="font-display text-[clamp(2rem,3.6vw,3.25rem)] font-black leading-[0.92] tracking-[-0.04em] text-accent">{twin.name}</p>
            <p className="mt-2 text-muted"><Crest playerId={twin.id} className="h-6 w-6" /> {playerLine(twin)}</p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5">
              <div><dt className="sh-label">Profil commun</dt><dd className="font-display text-4xl font-black [font-stretch:75%]"><CountUp value={chosen.match.score} format={(n) => `${num(n, 1)} %`} /></dd></div>
              <div><dt className="sh-label">Valeur</dt><dd className="font-display text-4xl font-black [font-stretch:75%]">{money(twin.marketValue)}</dd></div>
            </dl>
            <p className="mt-5 max-w-[42ch] leading-snug"><strong>Pourquoi lui :</strong> {why(target, chosen.match, strengths)}</p>
            {saved !== null && saved > 0 && (
              <p className="mt-5 inline-block -rotate-1 bg-accent px-3 py-1 text-lg font-bold text-bg"><CountUp value={saved} format={money} /> de moins</p>
            )}
          </div>
        )}
        <div className="grid gap-6">
          <Slider label="Budget" min={1} max={top + 1} value={budget ? Math.min(top, Math.round(budget / 1e6)) : top + 1}
            show={budget ? `${money(budget)} maximum` : 'Sans limite'} onChange={(v) => onBudget(v > top ? 0 : v * 1e6)} />
          <Slider label="Âge" min={19} max={36} value={maxAge || 36} show={maxAge ? `${maxAge} ans et moins` : 'Tous les âges'} onChange={(v) => onAge(v >= 36 ? 0 : v)} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-note text-muted">{num(candidates)} joueurs comparés{setAside > 0 && `, ${num(setAside)} écartés car loin de ses forces`}.</p>
            <Button variant="ghost" size="sm" className="-mr-3" onClick={onRestart}>Changer de joueur</Button>
          </div>
        </div>
      </div>
    </section>
  )
}
