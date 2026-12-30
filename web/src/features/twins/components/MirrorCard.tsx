import { useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { CompareButton } from '@/features/compare/CompareButton'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { Button, ButtonLink, CountUp, Crest, cx, depth, Poster, Scene, useSeen } from '@/ui'
import { decimal, money, ordinalPercentile, subtitle, valueVerdict } from '../format'
import type { TwinMatch, TwinPlayer, TwinResponse } from '../types'
import { PlayerPill } from './PlayerPill'
import { Why } from './Why'

/**
 * The target and his Statistical Twin face to face. Each statistic is a mirrored bar: the target's rank
 * grows to the left, the twin's to the right, so two similar profiles draw a symmetric shape.
 */
export function MirrorCard({ result, match, onDownload, downloading, onShare }: {
  result: TwinResponse
  match: TwinMatch
  onDownload: () => void
  downloading: boolean
  onShare?: () => void
}) {
  const { target, strengths, peers } = result
  const verdict = valueVerdict(match.valueRatio)
  const twin = match.player
  const bars = useRef<HTMLOListElement>(null)
  const seen = useSeen(bars)

  return (
    <section className="overflow-hidden rounded-[1.75rem] bg-mist" aria-label={`${target.name} et ${twin.name}`}>
      <Scene className="relative grid grid-cols-2 gap-1">
        <Side player={target} />
        <Side player={twin} right />
        <p style={depth(16)} className="sh-depth pointer-events-none absolute left-1/2 top-[42%] grid h-28 w-28 -translate-x-1/2 -translate-y-1/2 place-content-center justify-items-center rounded-full bg-accent text-bg sm:h-48 sm:w-48">
          <CountUp key={twin.id ?? twin.name} value={match.score} format={(n) => `${decimal(n, 1)} %`} className="font-display text-3xl font-black leading-none tracking-[-0.05em] [font-stretch:80%] sm:text-[3.25rem]" />
          <span className="text-xs font-bold sm:mt-1 sm:text-note">de profil commun</span>
        </p>
      </Scene>

      <div className="p-5 sm:p-9">
        <Why result={result} match={match} />

        <div className="mt-10 flex flex-col items-center gap-3">
          <h3 className="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-black leading-none tracking-[-0.04em]">Le duel par 90 minutes</h3>
          <div className="flex w-full items-center justify-between gap-2" aria-label="Légende">
            <PlayerPill id={target.id} name={target.name} tone="target" />
            <PlayerPill id={twin.id} name={twin.name} tone="twin" />
          </div>
        </div>

        <ol ref={bars} key={twin.id ?? twin.name} className={cx('mt-5 grid gap-4', seen && 'is-in')}>
          {match.breakdown.map((m, i) => {
            const strong = strengths.includes(m.key)
            const far = m.lost >= 4 && !(strong && m.twinValue >= m.targetValue)
            const targetBetter = m.targetValue > m.twinValue
            const twinBetter = m.twinValue > m.targetValue
            return (
              <li key={m.key} className="group grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[3.5rem_1fr_13rem_1fr_3.5rem]">
                <span className={cx('text-right font-display text-xl font-black leading-none tabular-nums [font-stretch:75%] sm:text-2xl', targetBetter ? 'text-sky' : twinBetter ? 'text-muted' : 'text-fg')} title={`${target.name}${targetBetter ? ' · meilleur' : ''}`}>
                  {targetBetter && <><span aria-hidden="true" className="mr-1 align-middle text-[0.55em]">▲</span><span className="sr-only">meilleur : </span></>}
                  {decimal(m.targetValue)}
                </span>
                <Bar percent={m.targetPercentile} name={target.name} side="left" order={i} />
                <span className="order-first col-span-4 text-center sm:order-none sm:col-span-1">
                  <span className="block font-semibold leading-tight">{m.label}</span>
                  {(strong || far) && (
                    <span className={cx('mt-0.5 inline-flex items-center gap-1 text-note font-semibold leading-tight', far ? 'text-warn' : 'text-accent')}>
                      <span className={cx('h-1.5 w-1.5 rounded-full', far ? 'bg-warn' : 'bg-accent')} aria-hidden="true" />
                      {far ? 'Écart net' : 'Force'}
                    </span>
                  )}
                </span>
                <Bar percent={m.twinPercentile} name={twin.name} side="right" order={i} />
                <span className={cx('font-display text-xl font-black leading-none tabular-nums [font-stretch:75%] sm:text-2xl', twinBetter ? 'text-accent' : targetBetter ? 'text-muted' : 'text-fg')} title={`${twin.name}${twinBetter ? ' · meilleur' : ''}`}>
                  {twinBetter && <><span aria-hidden="true" className="mr-1 align-middle text-[0.55em]">▲</span><span className="sr-only">meilleur : </span></>}
                  {decimal(m.twinValue)}
                </span>
              </li>
            )
          })}
        </ol>

        <div className="mt-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 border-t border-line/20 pt-6">
          <div className="max-w-[52ch]">
            {verdict && (
              <p className={cx('font-display text-[clamp(1.5rem,2.8vw,2.25rem)] font-black leading-[0.95] tracking-[-0.04em] [font-stretch:80%]', verdict.cheaper ? 'text-up' : 'text-warn')}>
                {twin.name} est {verdict.text}.
              </p>
            )}
            <p className={cx('text-note text-muted', verdict && 'mt-2')}>Barres : rang parmi les {peers}. Chiffres : valeurs par 90 minutes.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {target.id != null && <ButtonLink to={`/mission?player=${target.id}`}>Remplacer {target.name}</ButtonLink>}
            {twin.id != null && <CompareButton player={{ id: twin.id, name: twin.name }} />}
            {twin.id != null && <ShortlistButton key={twin.id} player={{ id: twin.id, name: twin.name }} />}
            {onShare && <Button variant="secondary" onClick={onShare}>Partager</Button>}
            <Button variant="secondary" loading={downloading} onClick={onDownload}>Télécharger l’image</Button>
          </div>
        </div>
      </div>
    </section>
  )
}

function Bar({ percent, name, side, order }: { percent: number; name: string; side: 'left' | 'right'; order: number }) {
  return (
    <span className={cx('flex h-5 overflow-hidden rounded-full bg-raised sm:h-6', side === 'left' && 'justify-end')} title={`${name} : ${ordinalPercentile(percent)} rang sur 100`}>
      <span className={cx('sh-grow h-full rounded-full', side === 'left' ? 'bg-blue' : 'bg-accent')}
        style={{ width: `${Math.max(3, percent)}%`, '--from': side === 'left' ? 'right' : 'left', '--d': `${order * 60}ms` } as CSSProperties} />
    </span>
  )
}

function Side({ player, right = false }: { player: TwinPlayer; right?: boolean }) {
  return (
    <div className={cx('group relative isolate flex h-[21rem] flex-col justify-end overflow-hidden p-4 sm:h-[31rem] sm:p-7', right && 'items-end text-right')}>
      <span className="sh-depth absolute -inset-6 -z-10" style={depth(right ? 20 : -20)}><Poster id={player.id} name={player.name} tone={right ? 'green' : 'blue'} /></span>
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-mist via-mist/25 to-transparent" aria-hidden="true" />
      <h2 className="max-w-full break-words text-[clamp(1.4rem,3.6vw,3.25rem)] font-black leading-[0.9] tracking-[-0.045em]">
        {player.id != null ? <Link to={`/players/${player.id}`} className="hover:text-accent">{player.name}</Link> : player.name}
      </h2>
      <p className="mt-2 text-note text-fg/85 sm:text-body"><Crest playerId={player.id} className="h-5 w-5" /> {subtitle(player) || 'Profil saisi à la main'}</p>
      {player.marketValue != null && <p className={cx('text-lg font-bold sm:text-2xl', right ? 'text-accent' : 'text-[#8fb0ff]')}>{money(player.marketValue)}</p>}
    </div>
  )
}
