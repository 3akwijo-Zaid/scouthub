import { decimal, money, ordinalPercentile, subtitle, valueVerdict } from '../format'
import type { TwinMatch, TwinPlayer } from '../types'

/**
 * The target and his twin face to face. Each metric is a mirrored bar: the target's
 * percentile grows to the left, the twin's to the right, so matching profiles look symmetric.
 */
export function MirrorCard({ target, match, onDownload, downloading }: {
  target: TwinPlayer
  match: TwinMatch
  onDownload: () => void
  downloading: boolean
}) {
  const verdict = valueVerdict(match.valueRatio)
  const score = Math.round(match.score)

  return (
    <section className="sh-twins-card" aria-label={`${target.name} et son jumeau ${match.player.name}`}>
      <header className="sh-twins-head">
        <PlayerSide player={target} side="target" />
        <div className="sh-twins-score" aria-label={`${score} % de similarité`}>
          <span className="sh-twins-score-n">{score}</span>
          <span className="sh-twins-score-u">%</span>
          <span className="sh-twins-score-l">similarité</span>
        </div>
        <PlayerSide player={match.player} side="twin" />
      </header>

      <ol className="sh-twins-rows">
        {match.breakdown.map((m) => {
          const gap = Math.abs(m.targetPercentile - m.twinPercentile)
          return (
            <li key={m.key} className="sh-twins-row">
              <span className="sh-twins-val sh-twins-val-l">{decimal(m.targetValue)}</span>
              <span className="sh-twins-bar sh-twins-bar-l" title={`${target.name} : ${ordinalPercentile(m.targetPercentile)} centile`}>
                <span style={{ width: `${Math.max(2, m.targetPercentile)}%` }} />
              </span>
              <span className="sh-twins-metric">
                {m.label}
                {gap >= 25 && <span className="sh-twins-gap" title="Écart de plus de 25 centiles"> écart</span>}
              </span>
              <span className="sh-twins-bar sh-twins-bar-r" title={`${match.player.name} : ${ordinalPercentile(m.twinPercentile)} centile`}>
                <span style={{ width: `${Math.max(2, m.twinPercentile)}%` }} />
              </span>
              <span className="sh-twins-val sh-twins-val-r">{decimal(m.twinValue)}</span>
            </li>
          )
        })}
      </ol>

      <footer className="sh-twins-foot">
        <p className="text-sm text-muted">
          Barres : rang centile parmi tous les joueurs de champ. Valeurs : par 90 minutes.
          {verdict && (
            <span className={verdict.cheaper ? 'ml-2 font-semibold text-accent' : 'ml-2 font-semibold text-warn'}>
              Même profil, {verdict.text}.
            </span>
          )}
        </p>
        <button type="button" onClick={onDownload} disabled={downloading}
          className="rounded-lg border border-line/25 px-3 py-2 text-sm font-semibold text-fg transition hover:border-line/50 disabled:opacity-50">
          {downloading ? 'Préparation…' : 'Télécharger la carte'}
        </button>
      </footer>
    </section>
  )
}

function PlayerSide({ player, side }: { player: TwinPlayer; side: 'target' | 'twin' }) {
  return (
    <div className={side === 'target' ? 'sh-twins-side' : 'sh-twins-side sh-twins-side-r'}>
      <h2 className="sh-twins-name">{player.name}</h2>
      <p className="text-sm text-muted">{subtitle(player) || 'Profil saisi'}</p>
      {player.marketValue != null && <p className="mt-1 text-sm font-semibold tabular-nums">{money(player.marketValue)}</p>}
    </div>
  )
}
