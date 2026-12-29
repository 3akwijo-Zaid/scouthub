import { Link } from 'react-router-dom'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { Button, Crest, cx, PlayerPhoto } from '@/ui'
import { decimal, money, ordinalPercentile, subtitle, valueVerdict } from '../format'
import type { TwinMatch, TwinPlayer } from '../types'

/**
 * The target and his twin face to face. Each statistic is a mirrored bar: the target's rank grows
 * to the left, the twin's to the right, so two similar profiles draw a symmetric shape.
 */
export function MirrorCard({ target, match, onDownload, downloading }: {
  target: TwinPlayer
  match: TwinMatch
  onDownload: () => void
  downloading: boolean
}) {
  const verdict = valueVerdict(match.valueRatio)
  const twin = match.player

  return (
    <section className="sh-panel p-5 sm:p-8" aria-label={`${target.name} et ${twin.name}`}>
      <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5 sm:grid-cols-[1fr_auto_1fr]">
        <Side player={target} />
        <p className="order-first col-span-2 text-center sm:order-none sm:col-span-1 sm:px-6">
          <span className="block font-display text-[3.5rem] font-bold leading-none sm:text-[4.5rem]">{Math.round(match.score)} %</span>
          <span className="text-muted">de profil commun</span>
        </p>
        <Side player={twin} right />
      </div>

      <ol className="mt-8 grid gap-3.5">
        {match.breakdown.map((m) => {
          const far = Math.abs(m.targetPercentile - m.twinPercentile) >= 25
          return (
            <li key={m.key} className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[3rem_1fr_12rem_1fr_3rem]">
              <span className="text-right font-semibold">{decimal(m.targetValue)}</span>
              <Bar percent={m.targetPercentile} name={target.name} side="left" />
              <span className="order-first col-span-4 text-center text-note sm:order-none sm:col-span-1">
                {m.label}{far && <span className="block font-medium leading-tight text-warn">profils différents</span>}
              </span>
              <Bar percent={m.twinPercentile} name={twin.name} side="right" />
              <span className="font-semibold">{decimal(m.twinValue)}</span>
            </li>
          )
        })}
      </ol>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[48ch] text-note text-muted">
          {verdict && <strong className={cx('block text-body', verdict.cheaper ? 'text-up' : 'text-warn')}>{twin.name} est {verdict.text}.</strong>}
          Barres : rang parmi tous les joueurs de champ. Chiffres : valeurs par 90 minutes.
        </p>
        <div className="flex flex-wrap gap-2">
          {twin.id != null && <ShortlistButton key={twin.id} player={{ id: twin.id, name: twin.name }} />}
          <Button variant="secondary" loading={downloading} onClick={onDownload}>Télécharger l’image</Button>
        </div>
      </div>
    </section>
  )
}

function Bar({ percent, name, side }: { percent: number; name: string; side: 'left' | 'right' }) {
  return (
    <span className={cx('flex h-3.5 bg-raised', side === 'left' && 'justify-end')} title={`${name} : ${ordinalPercentile(percent)} rang sur 100`}>
      <span className={cx('h-full transition-[width] duration-300', side === 'left' ? 'bg-accent' : 'bg-blue')} style={{ width: `${Math.max(1.5, percent)}%` }} />
    </span>
  )
}

function Side({ player, right = false }: { player: TwinPlayer; right?: boolean }) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-2', right ? 'items-end text-right' : 'items-start')}>
      <PlayerPhoto id={player.id} name={player.name} size="lg" className={cx('ring-[3px]', right ? 'ring-blue' : 'ring-accent')} />
      <div className="min-w-0 max-w-full">
        <h2 className="break-words text-xl leading-tight sm:text-2xl">
          {player.id != null ? <Link to={`/players/${player.id}`} className="hover:underline">{player.name}</Link> : player.name}
        </h2>
        <p className="mt-1 text-note text-muted"><Crest playerId={player.id} className="h-4 w-4" /> {subtitle(player) || 'Profil saisi à la main'}</p>
        {player.marketValue != null && <p className="font-semibold">{money(player.marketValue)}</p>}
      </div>
    </div>
  )
}
