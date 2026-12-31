import { useState } from 'react'
import { MetricRadar, type RadarSeries } from '@/features/compare/MetricRadar'
import type { PlayerSeasons, SeasonFigures } from '@/features/talents/api'
import { inline, leagueLabel, num } from '@/lib/format'
import { CountUp, cx, Section, Segmented, StatRow } from '@/ui'
import { seasonLabel } from '../seasons'
import { METRICS, type MetricKey } from '../stats'

const NOW = '#22c55e'
const THEN = '#7c9cf5'
/** Under this many places, the two seasons say the same thing. */
const REAL_CHANGE = 10

/** What he did each season, and how one compares with another. Nothing while no season is loaded. */
export function SeasonBySeason({ data, goalkeeper }: { data: PlayerSeasons | null; goalkeeper: boolean }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [against, setAgainst] = useState<string | null>(null)
  if (!data?.currentSeason) return null

  const played = data.seasons.filter((s) => s.minutes > 0)
  const season = played.find((s) => s.season === picked) ?? played[0]
  if (!season) {
    return <Section id="saison" title={`Saison ${seasonLabel(data.currentSeason)}`} className="mt-12"><p className="text-muted">Il n’a pas joué dans les cinq grands championnats ces dernières saisons.</p></Section>
  }
  const others = played.filter((s) => s !== season && ranked(s))
  const other = against === 'none' ? undefined : others.find((s) => s.season === against) ?? others[0]
  const compared = !goalkeeper && ranked(season)

  return (
    <Section id="saison" title="Saison par saison" className="mt-14">
      <div role="radiogroup" aria-label="Saison" className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
        {played.map((s) => (
          <button key={s.season} type="button" role="radio" aria-checked={s === season} onClick={() => setPicked(s.season)}
            className={cx('sh-stretch font-display text-[clamp(1.9rem,5vw,4rem)] font-black leading-none tracking-[-0.045em]', s === season ? 'is-on text-accent' : 'text-muted hover:text-fg')}>{seasonLabel(s.season)}</button>
        ))}
      </div>
      <p className="mt-3 text-lg">
        {[season.club, season.league && leagueLabel(season.league)].filter(Boolean).join(', ')}
        {data.seasons[0]?.season !== data.currentSeason && season === played[0] && <span className="text-muted"> Il n’a pas joué dans les cinq grands championnats en {seasonLabel(data.currentSeason)}.</span>}
      </p>

      <div key={season.season} className="mt-6 motion-safe:animate-[sh-page_420ms_both]">
        <StatRow items={[
          ...(season.matches == null ? [] : [{ label: 'Matchs', value: num(season.matches), note: season.starts != null && `${num(season.starts)} comme titulaire` }]),
          { label: 'Minutes', value: num(season.minutes) },
          ...(goalkeeper ? [] : [
            { label: 'Buts', value: num(season.goals), note: season.xg != null && `${num(season.xg, 1)} xG` },
            { label: 'Passes décisives', value: num(season.assists) },
            ...(season.shots == null ? [] : [{ label: 'Tirs', value: num(season.shots) }]),
            { label: 'Interceptions', value: num(season.interceptions) },
          ]),
        ]} />
      </div>

      {compared && (
        <div className="mt-10 grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
            {others.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="text-muted">Comparée à</span>
                <Segmented label="Saison de comparaison" value={other?.season ?? 'none'} onChange={setAgainst}
                  options={[...others.map((s) => ({ value: s.season, label: seasonLabel(s.season) })), { value: 'none', label: 'Aucune' }]} />
              </div>
            )}
            {other && <p aria-live="polite" className="mb-5 max-w-[34ch] font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black leading-[1.04] tracking-[-0.035em]">{verdict(season, other)}</p>}
            <ul className="divide-y divide-line/15">
              {METRICS.map((m) => <Row key={m.key} label={m.label} now={stat(season, m.key)} then={other && stat(other, m.key)} />)}
            </ul>
            <p className="mt-4 max-w-[70ch] text-note text-muted">Par 90 minutes. Le rang va de 1 à 100, parmi les joueurs de son poste la même saison : deux saisons se comparent donc même si l’une n’est pas finie.</p>
          </div>
          <figure className="self-start rounded-panel bg-mist p-3">
            <MetricRadar series={radar(season, other)} metrics={METRICS} height={340} narrow ariaLabel={`Rangs en ${seasonLabel(season.season)}${other ? ` et en ${seasonLabel(other.season)}` : ''}`} />
          </figure>
        </div>
      )}
      {!compared && !goalkeeper && <p className="mt-6 text-muted">{season.minutes < 450 ? 'Moins de 450 minutes jouées : trop peu pour le classer parmi les joueurs de son poste.' : 'Ses statistiques détaillées ne sont pas disponibles pour cette saison.'}</p>}
    </Section>
  )
}

const stat = (s: SeasonFigures, key: MetricKey) => s.stats?.find((x) => x.key === key)
const ranked = (s: SeasonFigures) => Boolean(s.stats?.some((x) => x.percentile != null))

function radar(season: SeasonFigures, other?: SeasonFigures): RadarSeries[] {
  const line = (s: SeasonFigures, color: string): RadarSeries => ({
    id: `s${s.season.replace('-', '')}`, name: seasonLabel(s.season), color,
    values: Object.fromEntries(METRICS.map((m) => [m.key, stat(s, m.key)?.percentile ?? null])) as RadarSeries['values'],
  })
  return [...(other ? [line(other, THEN)] : []), line(season, NOW)]
}

type Stat = ReturnType<typeof stat>

/** Hollow: the other season. Full: this one. The bar between them is what changed. */
function Row({ label, now, then }: { label: string; now: Stat; then?: Stat }) {
  if (!now) return null
  const at = (v: number) => `calc(${v}% * 0.96 + 2%)`
  const rank = now.percentile ?? null
  const before = then?.percentile ?? null
  const change = rank !== null && before !== null ? rank - before : 0
  return (
    <li className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)_9rem]">
      <span className="font-medium">{label}</span>
      <span className="order-last col-span-2 sm:order-none sm:col-span-1" role="img" aria-label={rank === null ? `${label} : pas de rang` : `${label} : rang ${rank} sur 100${before === null ? '' : `, contre ${before}`}`}>
        <span className="relative block h-9">
          <i className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised" />
          {rank !== null && before !== null && <i className={cx('absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full transition-all duration-700 ease-[cubic-bezier(.2,.9,.25,1)]', change >= REAL_CHANGE ? 'bg-up/70' : change <= -REAL_CHANGE ? 'bg-down/70' : 'bg-line/40')}
            style={{ left: at(Math.min(rank, before)), width: `${Math.abs(change) * 0.96}%` }} />}
          {before !== null && <i className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] bg-bg transition-[left] duration-700 ease-[cubic-bezier(.2,.9,.25,1)]" style={{ left: at(before), borderColor: THEN }} />}
          {rank !== null && <i className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-4 ring-bg transition-[left,transform] duration-700 ease-[cubic-bezier(.2,.9,.25,1)] group-hover:scale-125" style={{ left: at(rank) }} />}
        </span>
      </span>
      <span className="text-right">
        <span className="font-display text-2xl font-black tracking-[-0.03em]"><CountUp value={now.value} format={(n) => num(n, 2)} duration={700} /></span>
        {then && <span className="block text-note text-muted">contre {num(then.value, 2)}</span>}
      </span>
    </li>
  )
}

function verdict(season: SeasonFigures, other: SeasonFigures): string {
  const moves = METRICS.flatMap((m) => {
    const now = stat(season, m.key)?.percentile, then = stat(other, m.key)?.percentile
    return now == null || then == null ? [] : [{ label: inline(m.label), change: now - then }]
  }).sort((a, b) => b.change - a.change)
  const up = moves.filter((m) => m.change >= REAL_CHANGE).slice(0, 2).map((m) => m.label)
  const down = moves.filter((m) => m.change <= -REAL_CHANGE).slice(-2).reverse().map((m) => m.label)
  const list = (words: string[]) => words.map((w) => `les ${w}`).join(' et ')
  const than = `qu’en ${seasonLabel(other.season)}`
  if (up.length && down.length) return `Mieux classé ${than} pour ${list(up)}. Moins bien pour ${list(down)}.`
  if (up.length) return `Mieux classé ${than} pour ${list(up)}.`
  if (down.length) return `Moins bien classé ${than} pour ${list(down)}.`
  return `Le même niveau ${than}, à son poste.`
}
