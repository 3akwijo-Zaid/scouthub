import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { leagueLabel, money, num, playerLine } from '@/lib/format'
import { ButtonLink, Crest, Icon, PlayerPhoto } from '@/ui'
import { clusterName, clusterSummary } from '../format'
import { METRICS, type GalaxyCluster, type GalaxyPlayer } from '../types'

/** The chosen point: who he is, which group he plays like, and where to go next. */
export function PlayerDetail({ player, cluster, onClose }: { player: GalaxyPlayer; cluster?: GalaxyCluster; onClose: () => void }) {
  return (
    <section aria-labelledby="galaxy-player">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <PlayerPhoto id={player.id} name={player.name} size="lg" />
          <h2 id="galaxy-player" className="text-2xl leading-tight">{player.name}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-control text-muted hover:bg-mist hover:text-fg"><Icon name="close" /></button>
      </div>
      <p className="mt-3 text-muted"><Crest playerId={player.id} /> {playerLine(player)}{player.league && ` (${leagueLabel(player.league)})`}</p>
      <p className="mt-2 font-semibold">{money(player.marketValue)}, {num(player.minutes)} minutes jouées</p>
      <p className="mt-3 text-note text-muted">
        {cluster ? `${clusterName(cluster.id)} : ${clusterSummary(cluster)}.` : 'Son style ne ressemble à aucun groupe. Ce n’est ni un défaut ni une qualité.'}
      </p>
      <dl className="mt-4 divide-y divide-line/15 border-y border-line/15">
        {METRICS.map((m) => (
          <div key={m.key} className="flex justify-between gap-4 py-1.5"><dt>{m.label}</dt><dd className="font-semibold">{num(player[m.key], 2)}</dd></div>
        ))}
      </dl>
      <p className="mt-2 text-note text-muted">Par 90 minutes.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <ShortlistButton player={player} />
        <ButtonLink variant="secondary" to={`/players/${player.id}`}>Ouvrir la fiche</ButtonLink>
      </div>
    </section>
  )
}
