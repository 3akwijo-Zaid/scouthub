import { useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { missionOf } from '@/features/auth/missions'
import { useSession } from '@/features/auth/session'
import type { User } from '@/features/auth/types'
import { leavingSoon } from '@/features/mission/leaving'
import { PlayerCard } from '@/features/players/components/PlayerCard'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { usePlayers } from '@/features/players/store'
import { AlertList } from '@/features/shortlist/AlertList'
import { ElevenBoard } from '@/features/shortlist/ElevenBoard'
import { useShortlist } from '@/features/shortlist/store'
import { monthYear, plural } from '@/lib/format'
import { useRecent, type RecentKind } from '@/lib/recent'
import { ButtonLink, depth, ErrorState, Marquee, Scene, Section, TacticalLines, WipeLines } from '@/ui'
import { Landing } from './Landing'

/** "/": presentation for visitors, the workspace for signed-in users. */
export function HomePage() {
  const user = useSession((s) => s.user)
  return user ? <Workspace user={user} /> : <Landing />
}

const KIND: Record<RecentKind, string> = {
  mission: 'Mission',
  search: 'Recherche',
  player: 'Fiche joueur',
  twins: 'Statistical Twin',
  club: 'Club',
  cohort: 'Cohorte',
}

function Workspace({ user }: { user: User }) {
  const firstName = user.fullName?.split(' ')[0]
  const { items, status, error, alerts, unread, load } = useShortlist()
  const recent = useRecent()
  const navigate = useNavigate()
  const { players, load: loadPlayers } = usePlayers()
  useEffect(() => loadPlayers(), [loadPlayers])
  const likely = useMemo(() => leavingSoon(players, 14), [players])
  const start = missionOf(user.role).start
  const replace = (id: number) => navigate(`/mission?player=${id}`)

  return (
    <>
      <Scene as="header" className="relative isolate">
        <span className="sh-depth absolute -inset-x-40 -inset-y-24 -z-10" style={depth(30)}><TacticalLines className="text-line/15" /></span>
        <p className="text-lg text-muted">{firstName ? `Bonjour ${firstName}. ` : 'Bonjour. '}{summary(items.length, unread)}</p>
        <h1 style={depth(10)} className="sh-depth is-in mt-3 font-black leading-[0.85] tracking-[-0.05em]">
          <span className="block text-[clamp(2.5rem,8.4vw,8.5rem)] [font-stretch:116%]"><WipeLines lines={['Qui devez-vous']} /></span>
          <span className="block text-[clamp(3.3rem,11.6vw,11.6rem)] text-accent [font-stretch:66%]"><WipeLines lines={['remplacer ?']} delay={140} /></span>
        </h1>
        <div className="mt-7 grid items-end gap-4 md:grid-cols-[minmax(0,28rem)_auto] md:justify-start">
          <PlayerSearch label="Le joueur qui part" onPick={(p) => replace(p.id)} />
          <div className="flex flex-wrap gap-2">
            {user.role !== 'RECRUITER' && <ButtonLink to={start.to} variant="secondary">{start.label}</ButtonLink>}
            <ButtonLink to="/galaxy" variant="secondary">Explorer la carte</ButtonLink>
          </div>
        </div>
      </Scene>

      {likely.length > 0 && (
        <section className="mt-14" aria-labelledby="fin">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 id="fin" className="text-section">Leur contrat se termine bientôt</h2>
            <p className="text-note text-muted">Les plus chers de la base à moins de dix-huit mois de la fin. Cliquez pour chercher leur remplaçant.</p>
          </div>
          <Marquee seconds={80} className="-mx-4 mt-5 sm:-mx-8 lg:-mx-10">
            {likely.map((p) => (
              <div key={p.id} className="mr-3 w-44 sm:mr-4 sm:w-60"><PlayerCard player={p} note={monthYear(p.contractExpiration)} actionLabel="Le remplacer" onAction={() => replace(p.id)} /></div>
            ))}
          </Marquee>
        </section>
      )}

      {status === 'error' && <div className="mt-10"><ErrorState onRetry={() => void load()}>La shortlist n’a pas pu être chargée. {error}</ErrorState></div>}

      <div className="mt-14 grid gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Section id="onze" title="Votre onze de cibles"
          actions={items.length > 0 && <Link to="/shortlist" className="sh-link text-note">Voir la shortlist</Link>}>
          <ElevenBoard items={items} />
          <p className="mt-3 text-note text-muted">
            {items.length === 0
              ? 'Votre shortlist se place ici, poste par poste. Touchez un maillot vide pour chercher un joueur à ce poste.'
              : 'Le pourcentage donne l’évolution de la valeur depuis l’ajout. Un maillot vide ouvre la recherche à ce poste.'}
          </p>
        </Section>

        <div className="grid content-start gap-9 md:grid-cols-2 xl:grid-cols-1">
          <Section id="alertes" title="Ce qui a bougé"
            actions={alerts.length > 0 && <Link to="/shortlist?vue=alertes" className="sh-link text-note">Toutes les alertes</Link>}>
            {alerts.length > 0 ? <AlertList alerts={alerts.slice(0, 4)} /> : (
              <p className="text-note text-muted">Aucune alerte. Elles apparaissent quand la valeur ou le rendement d’un joueur de la shortlist change nettement.</p>
            )}
          </Section>

          <Section id="reprendre" title="Reprendre">
            {recent.length > 0 ? (
              <ul className="divide-y divide-line/20">
                {recent.slice(0, 5).map((r) => (
                  <li key={r.to}>
                    <Link to={r.to} className="block rounded px-1 py-2.5 transition-[padding,background-color] duration-200 hover:bg-mist hover:pl-3">
                      <span className="block truncate font-semibold">{r.label}</span>
                      <span className="block truncate text-note text-muted">{[KIND[r.kind], r.detail].filter(Boolean).join(', ')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-note text-muted">Vos dernières missions, recherches et fiches s’afficheront ici.</p>
            )}
          </Section>
        </div>
      </div>
    </>
  )
}

function summary(players: number, unread: number): string {
  if (players === 0) return 'Votre shortlist est vide.'
  const list = `${plural(players, 'joueur')} dans votre shortlist`
  return unread ? `${list}, ${plural(unread, 'alerte non lue', 'alertes non lues')}.` : `${list}, aucune nouvelle alerte.`
}
