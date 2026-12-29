import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import type { User } from '@/features/auth/types'
import { Badge, RoleBadge, cx } from '@/ui'
import { allPlayers, type Player } from '@/features/players/api'

/** "/" — presentation for visitors, a starting point for logged-in users. */
export function HomePage() {
  const user = useSession((s) => s.user)
  return user ? <Dashboard user={user} /> : <Landing />
}

const FEATURES = [
  { title: 'Construire une shortlist', text: 'Filtrer par poste, championnat et minutes; garder les joueurs à examiner dans une liste de travail.', bar: 'bg-info' },
  { title: 'Lire les comparaisons', text: 'Voir les valeurs observées face à des pairs comparables, avec l’exposition et la taille du groupe.', bar: 'bg-accent' },
  { title: 'Explorer les données', text: 'Parcourir les fichiers importés, leur score de qualité et les relations entre colonnes.', bar: 'bg-warn' },
] as const

function Landing() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 py-6 sm:py-12">
      <section className="max-w-3xl">
        <p className="sh-label text-accent">Plateforme de scouting</p>
        <h1 className="mt-3 text-5xl font-bold leading-[0.95] sm:text-6xl">Réduire la liste. Garder le contexte.</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          ScoutHub relie recherche de joueurs, comparaisons de cohorte et observation terrain. Chaque statistique garde son rôle, son volume d’exposition et les limites des données visibles.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/register" className="inline-flex h-11 items-center rounded-lg bg-action px-5 font-semibold text-white hover:brightness-110">
            Créer un compte
          </Link>
          <Link to="/login" className="inline-flex h-11 items-center rounded-lg border border-line/25 px-5 font-semibold hover:border-line/45">
            Se connecter
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Fonctionnalités">
        {FEATURES.map((f) => (
          <article key={f.title} className="sh-card p-5">
            <span className={cx('block h-1 w-10 rounded-full', f.bar)} aria-hidden="true" />
            <h2 className="mt-4 text-2xl font-bold">{f.title}</h2>
            <p className="mt-2 text-muted">{f.text}</p>
          </article>
        ))}
      </section>
    </div>
  )
}

interface Shortcut {
  to: string
  title: string
  text: string
  ready: boolean
}

function shortcutsFor(user: User): Shortcut[] {
  const list: Shortcut[] = [
    { to: '/players', title: 'Recherche joueurs', text: 'Définir un profil cible, comparer les pairs et constituer une shortlist.', ready: true },
    { to: '/twins', title: 'Jumeau statistique', text: 'Retrouver les joueurs au profil par 90 minutes proche d’une cible ou d’un joueur scouté.', ready: true },
    { to: '/dashboards', title: 'Clubs et ligues', text: 'Lire les indicateurs, effectifs et valeurs des cinq championnats et de leurs clubs.', ready: true },
    { to: '/datasets', title: 'Analyse de cohorte', text: 'Explorer distributions, différences entre rôles et relations entre mesures.', ready: true },
    { to: '/galaxy', title: 'Player Galaxy', text: 'Explorer la carte de similarité des profils par 90 minutes, par poste et par groupe.', ready: true },
    { to: '/copilot', title: 'Scout Copilot', text: 'Interrogez les rapports indexés et vérifiez les extraits cités.', ready: true },
  ]
  if (hasRole(user, 'ADMIN')) list.unshift({ to: '/admin/users', title: 'Utilisateurs', text: 'Gérer les comptes et les rôles.', ready: true })
  return list
}

function Dashboard({ user }: { user: User }) {
  const firstName = user.fullName?.split(' ')[0]
  const [players, setPlayers] = useState<Player[] | null>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    allPlayers(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setPlayers(data) })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true) })
    return () => controller.abort()
  }, [])

  const leagueCount = players ? new Set(players.map((player) => player.league).filter(Boolean)).size : null
  const roleCount = players ? new Set(players.map((player) => player.subPosition ?? player.position).filter(Boolean)).size : null
  const exposedCount = players?.filter((player) => (player.minutes ?? 0) >= 450).length ?? null
  const midfielderCount = players?.filter((player) => /midfield|milieu/i.test(`${player.position ?? ''} ${player.subPosition ?? ''}`)).length ?? null

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sh-label">Espace recrutement · saison 2024–25</p>
          <h1 className="mt-1 text-4xl font-bold">Bonjour{firstName ? `, ${firstName}` : ''}. Où chercher ensuite ?</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">Passez d’un besoin de recrutement à des profils comparables, puis vérifiez les indicateurs et leur contexte avant de décider quoi observer.</p>
        </div>
        <RoleBadge role={user.role} />
      </header>

      <section className="sh-card overflow-hidden p-5 sm:p-7" aria-labelledby="cohort-title">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)] lg:items-center">
          <div>
            <p className="sh-label">Brief de recrutement · à instruire</p>
            <h2 id="cohort-title" className="mt-2 max-w-2xl text-3xl font-bold">Quels milieux U23 font progresser le ballon ?</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted">Exemple de question pour démarrer. Choisissez le rôle, l’exposition et les championnats à comparer; les résultats restent des signaux à vérifier en vidéo et dans les rapports.</p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-md border border-line/15 bg-raised/35 px-2.5 py-1.5">Rôle · Milieu</span><span className="rounded-md border border-line/15 bg-raised/35 px-2.5 py-1.5">Âge · U23</span><span className="rounded-md border border-line/15 bg-raised/35 px-2.5 py-1.5">Exposition · ≥ 450 min</span><span className="rounded-md border border-line/15 bg-raised/35 px-2.5 py-1.5">Période · 2024–25</span></div>
            <div className="mt-5 flex flex-wrap gap-3"><Link to="/players" className="inline-flex h-10 items-center rounded-lg bg-action px-4 font-semibold text-white hover:brightness-110">Ouvrir la recherche →</Link><Link to="/datasets" className="inline-flex h-10 items-center rounded-lg border border-line/20 px-4 font-medium hover:bg-raised">Explorer la cohorte</Link></div>
          </div>
          <div className="rounded-xl border border-line/10 bg-raised/25 p-4"><p className="text-xs font-semibold">Cadre d’interprétation</p><ol className="mt-3 space-y-3 text-xs text-muted">
            <li className="flex gap-3"><span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-accent/10 text-accent">1</span><span><strong className="text-fg">Comparer des rôles proches.</strong> Un percentile change selon le groupe de pairs.</span></li>
            <li className="flex gap-3"><span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-accent/10 text-accent">2</span><span><strong className="text-fg">Lire le taux avec les minutes.</strong> Un /90 ne donne pas à lui seul la stabilité de la production.</span></li>
            <li className="flex gap-3"><span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-accent/10 text-accent">3</span><span><strong className="text-fg">Vérifier la fonction en vidéo.</strong> Les agrégats n’expliquent pas le système tactique ni les actions sans ballon.</span></li>
          </ol></div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Périmètre de la cohorte">
        <CohortStat label="Profils joueurs" value={players ? players.length.toLocaleString('fr-FR') : loadError ? 'Indisponible' : '…'} detail="dans le référentiel chargé" />
        <CohortStat label="Milieux identifiés" value={midfielderCount === null ? (loadError ? '—' : '…') : midfielderCount.toLocaleString('fr-FR')} detail="selon les libellés de poste" />
        <CohortStat label="Exposition ≥ 450 min" value={exposedCount === null ? (loadError ? '—' : '…') : exposedCount.toLocaleString('fr-FR')} detail="repère de volume, pas un seuil de qualité" />
        <CohortStat label="Championnats · rôles" value={players ? `${leagueCount ?? 0} · ${roleCount ?? 0}` : loadError ? '—' : '…'} detail="valeurs renseignées dans le snapshot" />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Raccourcis">
        {shortcutsFor(user).map((s) => (
          <Link key={s.to} to={s.to}
            className="sh-card group flex min-h-32 flex-col gap-2 p-5 transition hover:border-accent/50">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold group-hover:text-accent">{s.title}</h2>
              {!s.ready && <Badge>Bientôt</Badge>}
            </div>
            <p className="text-muted">{s.text}</p>
            <span className="mt-auto pt-2 text-xs font-semibold text-accent">Ouvrir →</span>
          </Link>
        ))}
      </section>

      {loadError && <p role="status" className="text-sm text-muted">Les données joueurs ne sont pas joignables pour le moment. Réessayez depuis la recherche joueurs.</p>}
      {user.role === 'SCOUT' && <p className="sh-card p-4 text-sm text-muted">Les rapports de scouting sont le contrepoint qualitatif aux statistiques agrégées. Le Copilot les cite dès qu’ils sont indexés et affiche les extraits sources.</p>}
    </div>
  )
}

function CohortStat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-line/15 bg-raised/35 p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </div>
  )
}
