import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '@/features/auth/session'
import type { User } from '@/features/auth/types'
import { ELEVEN } from '@/features/players/roles'
import { usePlayers } from '@/features/players/store'
import { AlertList } from '@/features/shortlist/AlertList'
import { ElevenBoard } from '@/features/shortlist/ElevenBoard'
import { useShortlist } from '@/features/shortlist/store'
import { plural } from '@/lib/format'
import { useRecent, type RecentKind } from '@/lib/recent'
import { ButtonLink, ErrorState, PHONE, PageHeader, Pitch, Section, Shirt, spot, useMedia } from '@/ui'

/** "/": presentation for visitors, the workspace for signed-in users. */
export function HomePage() {
  const user = useSession((s) => s.user)
  return user ? <Workspace user={user} /> : <Landing />
}

const KIND: Record<RecentKind, string> = {
  search: 'Recherche',
  player: 'Fiche joueur',
  twins: 'Jumeaux',
  club: 'Club',
  cohort: 'Cohorte',
}

function Workspace({ user }: { user: User }) {
  const firstName = user.fullName?.split(' ')[0]
  const { items, status, error, alerts, unread, load } = useShortlist()
  const recent = useRecent()
  const loadPlayers = usePlayers((s) => s.load)
  // detailed roles come with the players: needed to place the shirts
  useEffect(() => { if (items.length > 0) loadPlayers() }, [items.length, loadPlayers])

  const latest = alerts.slice(0, 4)

  return (
    <>
      <PageHeader title={firstName ? `Bonjour ${firstName}` : 'Bonjour'} lead={summary(items.length, unread)}
        actions={<ButtonLink to="/players">Chercher un joueur</ButtonLink>} />

      {status === 'error' && <div className="mb-6"><ErrorState onRetry={() => void load()}>La shortlist n’a pas pu être chargée. {error}</ErrorState></div>}

      <div className="grid gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Section id="onze" title="Votre onze"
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
            {latest.length > 0 ? <AlertList alerts={latest} /> : (
              <p className="text-note text-muted">Aucune alerte. Elles apparaissent quand la valeur ou le rendement d’un joueur de la shortlist change nettement.</p>
            )}
          </Section>

          <Section id="reprendre" title="Reprendre">
            {recent.length > 0 ? (
              <ul className="divide-y divide-line/20">
                {recent.slice(0, 5).map((r) => (
                  <li key={r.to}>
                    <Link to={r.to} className="block rounded px-1 py-2.5 hover:bg-mist">
                      <span className="block truncate font-semibold">{r.label}</span>
                      <span className="block truncate text-note text-muted">{[KIND[r.kind], r.detail].filter(Boolean).join(', ')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-note text-muted">Vos dernières recherches, fiches et cohortes s’afficheront ici.</p>
            )}
          </Section>
        </div>
      </div>
    </>
  )
}

function summary(players: number, unread: number): string {
  if (players === 0) return 'Commencez par un besoin : un poste, un âge, un championnat.'
  const list = `${plural(players, 'joueur')} dans la shortlist`
  return unread ? `${list}, ${plural(unread, 'alerte non lue', 'alertes non lues')}.` : `${list}, aucune nouvelle alerte.`
}

/** Positions already covered in the illustration; the others are to be filled. */
const DEMO: Record<string, string> = { gb: 'GB', dc1: 'DC', dd: 'DD', mdf: 'MDF', mc: 'MC', ag: 'AG', bu: 'BU' }

function Landing() {
  const portrait = useMedia(PHONE)
  return (
    <div className="py-6 sm:py-10">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <section>
          <h1 className="text-[2.25rem] leading-[1.08] sm:text-[3.25rem]">Il vous manque un latéral gauche. Trouvons-le.</h1>
          <p className="mt-5 max-w-[46ch] text-lg text-muted">
            ScoutHub réunit la recherche de joueurs, leurs statistiques, la valeur estimée et les rapports de vos scouts, pour passer d’un poste à pourvoir à une liste courte.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/register" size="lg">Créer un compte</ButtonLink>
            <ButtonLink to="/login" size="lg" variant="secondary">Se connecter</ButtonLink>
          </div>
        </section>
        <Pitch portrait={portrait}>
          {ELEVEN.map((s) => (
            <span key={s.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={spot(s.x, s.y, portrait)}>
              <Shirt kit={DEMO[s.id] ? 'pitch' : 'empty'} label={DEMO[s.id]} className="h-11 w-12 sm:h-14 sm:w-[3.75rem]" />
            </span>
          ))}
        </Pitch>
      </div>

      <dl className="mt-14 grid gap-x-10 gap-y-7 md:grid-cols-3">
        {[
          ['Chercher et comparer', 'Filtrez par poste, âge, championnat et temps de jeu. Chaque statistique est située parmi les joueurs du même poste.'],
          ['Trouver un remplaçant', 'Un joueur part ? Cherchez ceux qui ont le même profil par 90 minutes, dans votre budget.'],
          ['Suivre et vérifier', 'Gardez une shortlist, recevez une alerte quand une valeur bouge, et retrouvez ce que disent les rapports.'],
        ].map(([t, d]) => (
          <div key={t}><dt className="font-display text-section font-semibold">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div>
        ))}
      </dl>
    </div>
  )
}
