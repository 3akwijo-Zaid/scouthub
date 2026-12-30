import { CompareButton } from '@/features/compare/CompareButton'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import type { TwinMatch } from '@/features/twins/types'
import { money, num, playerLine } from '@/lib/format'
import { ButtonLink, Crest, Icon, PlayerPhoto, Portrait } from '@/ui'
import type { Zone } from '../format'
import type { GalaxyPlayer } from '../types'

/** The chosen player: his face, his zone, his Statistical Twins, and the mission that starts from him. */
export function PlayerDetail({ player, zone, twins, onPick, onClose }: {
  player: GalaxyPlayer
  zone?: Zone
  /** null while they load. */
  twins: TwinMatch[] | null
  onPick: (id: number) => void
  onClose: () => void
}) {
  return (
    <section aria-labelledby="galaxy-player" className="flex max-h-full flex-col overflow-hidden rounded-[1.5rem] bg-surface shadow-2xl shadow-black/50">
      <div className="relative isolate h-32 shrink-0 md:h-56">
        <Portrait id={player.id} name={player.name} className="-z-10" grain />
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-surface via-surface/20 to-transparent" aria-hidden="true" />
        <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-bg/80 transition-transform duration-300 hover:rotate-90"><Icon name="close" /></button>
        <h2 id="galaxy-player" className="absolute inset-x-4 bottom-0 text-3xl font-black leading-[0.95] tracking-[-0.04em]">{player.name}</h2>
      </div>
      <div className="min-h-0 overflow-y-auto px-4 pb-4 pt-2">
        <p className="text-note text-muted"><Crest playerId={player.id} /> {playerLine(player)}</p>
        <p className="mt-1 text-lg font-bold">{money(player.marketValue)}</p>
        <p className="mt-2 text-note text-muted">{zone ? <><strong className="text-fg">{zone.name}.</strong> {zone.text}</> : 'Son style ne ressemble à aucun groupe. Ce n’est ni un défaut ni une qualité.'}</p>
        <h3 className="mt-4 font-bold">Ses Statistical Twins</h3>
        {twins === null ? <p className="mt-1 text-note text-muted">Recherche en cours…</p> : twins.length === 0 ? <p className="mt-1 text-note text-muted">Aucun joueur assez proche.</p> : (
          <ul className="mt-1.5">
            {twins.map((t) => (
              <li key={t.player.id}>
                <button type="button" onClick={() => t.player.id != null && onPick(t.player.id)} className="group flex w-full items-center gap-3 rounded-xl px-1.5 py-1.5 text-left hover:bg-raised">
                  <PlayerPhoto id={t.player.id} name={t.player.name} className="transition-transform duration-200 group-hover:scale-110" />
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold leading-tight">{t.player.name}</span><span className="block truncate text-note text-muted">{t.player.club}</span></span>
                  <span className="text-right"><span className="block font-bold leading-tight text-accent">{num(t.score, 1)} %</span><span className="text-note text-muted">{money(t.player.marketValue)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid gap-2">
          <ButtonLink to={`/mission?player=${player.id}`}>Le remplacer</ButtonLink>
          <div className="flex gap-2"><ButtonLink variant="secondary" className="flex-1" to={`/players/${player.id}`}>Ouvrir sa fiche</ButtonLink><span className="rounded-full bg-raised"><CompareButton compact player={player} /></span><span className="rounded-full bg-raised"><ShortlistButton compact player={player} /></span></div>
        </div>
      </div>
    </section>
  )
}
