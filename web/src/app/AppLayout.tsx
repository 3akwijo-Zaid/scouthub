import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import type { Role, User } from '@/features/auth/types'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { AlertList } from '@/features/shortlist/AlertList'
import { useShortlist } from '@/features/shortlist/store'
import { loadRecent } from '@/lib/recent'
import { ButtonLink, Dialog, Icon, Logo, ROLE_LABELS, Shirt, Toaster, cx, usePopover } from '@/ui'

interface NavItem {
  to: string
  label: string
}

/** Grouped by stage of the work: find players, read the data, run the platform. */
const NAV: { title?: string; items: NavItem[]; roles?: Role[] }[] = [
  { items: [{ to: '/', label: 'Accueil' }] },
  { title: 'Recrutement', items: [
    { to: '/players', label: 'Joueurs' },
    { to: '/twins', label: 'Jumeaux' },
    { to: '/galaxy', label: 'Player Galaxy' },
    { to: '/shortlist', label: 'Shortlist' },
    { to: '/copilot', label: 'Copilot' },
  ] },
  { title: 'Données', items: [
    { to: '/dashboards', label: 'Clubs et ligues' },
    { to: '/datasets', label: 'Cohortes' },
  ] },
  { title: 'Administration', items: [{ to: '/admin/users', label: 'Utilisateurs' }], roles: ['ADMIN'] },
]

const UNREAD_POLL_MS = 60_000

/** Shell: grouped sidebar on large screens, bottom bar plus menu sheet on phones, search and alerts on top. */
export function AppLayout() {
  const user = useSession((s) => s.user)
  return user ? <Workspace user={user} /> : <PublicShell />
}

function PublicShell() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <Link to="/" aria-label="ScoutHub, accueil"><Logo /></Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <ButtonLink to="/login" variant="ghost">Se connecter</ButtonLink>
          <ButtonLink to="/register" className="hidden sm:inline-flex">Créer un compte</ButtonLink>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-5 pb-16 sm:px-8 lg:px-12"><Outlet /></main>
    </div>
  )
}

function Workspace({ user }: { user: User }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { load, refreshUnread, loadAlerts, reset } = useShortlist.getState()

  useEffect(() => {
    loadRecent(user.id)
    void load()
    void loadAlerts()
    const timer = setInterval(() => { if (!document.hidden) void refreshUnread() }, UNREAD_POLL_MS)
    return () => { clearInterval(timer); reset() }
    // once per signed-in user
  }, [user.id, load, loadAlerts, refreshUnread, reset])

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0) }, [location.pathname])

  return (
    <div className="min-h-full md:grid md:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-control focus:bg-claret focus:px-4 focus:py-2 focus:text-white">
        Aller au contenu
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-mist px-4 py-5 md:flex">
        <Link to="/" className="mb-7 self-start rounded px-2" aria-label="ScoutHub, accueil"><Logo /></Link>
        <Navigation user={user} />
      </aside>

      <div className="flex min-w-0 flex-col pb-16 md:pb-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line/20 bg-surface px-4 sm:px-8 lg:px-12">
          <Link to="/" className="rounded md:hidden" aria-label="ScoutHub, accueil"><Logo withName={false} /></Link>
          <div className="min-w-0 max-w-sm flex-1">
            <PlayerSearch label="Ouvrir la fiche d’un joueur" hideLabel shortcut clearOnPick placeholder="Nom d’un joueur"
              onPick={(p) => navigate(`/players/${p.id}`)} />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <AlertBell />
            <AccountMenu user={user} />
          </div>
        </header>
        <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-7 focus:outline-none sm:px-8 lg:px-12 lg:py-9">
          <Outlet />
        </main>
      </div>

      <PhoneBar onMenu={() => setMenuOpen(true)} />
      {menuOpen && <Dialog title="Menu" onClose={() => setMenuOpen(false)}><Navigation user={user} /></Dialog>}
      <Toaster />
    </div>
  )
}

function Navigation({ user }: { user: User }) {
  const count = useShortlist((s) => s.items.length)
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-6">
      {NAV.filter((g) => !g.roles || hasRole(user, ...g.roles)).map((group) => (
        <div key={group.title ?? 'accueil'}>
          {group.title && <p className="mb-1 px-3 text-note text-muted">{group.title}</p>}
          <ul>
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.to === '/'}
                  className={({ isActive }) => cx('flex h-10 items-center justify-between rounded-control px-3 transition-colors md:h-9',
                    isActive ? 'bg-claret font-semibold text-white' : 'font-medium hover:bg-raised')}>
                  {item.label}
                  {item.to === '/shortlist' && count > 0 && <span className="text-note font-medium opacity-80">{count}<span className="sr-only"> joueurs</span></span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function PhoneBar({ onMenu }: { onMenu: () => void }) {
  const item = 'flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium'
  const link = ({ isActive }: { isActive: boolean }) => cx(item, isActive ? 'text-claret' : 'text-muted')
  return (
    <nav aria-label="Accès rapide" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-line/25 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavLink to="/" end className={link}><Icon name="home" />Accueil</NavLink>
      <NavLink to="/players" className={link}><Icon name="search" />Joueurs</NavLink>
      <NavLink to="/shortlist" className={link}>
        {({ isActive }) => <><Shirt kit={isActive ? 'home' : 'empty-dark'} className="h-5 w-6" />Shortlist</>}
      </NavLink>
      <NavLink to="/copilot" className={link}><Icon name="copilot" />Copilot</NavLink>
      <button type="button" onClick={onMenu} aria-haspopup="dialog" className={cx(item, 'text-muted')}><Icon name="menu" />Menu</button>
    </nav>
  )
}

function AlertBell() {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const unread = useShortlist((s) => s.unread)
  const alerts = useShortlist((s) => s.alerts)
  const status = useShortlist((s) => s.alertsStatus)
  const markAllRead = useShortlist((s) => s.markAllRead)
  const label = unread ? `Alertes, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Alertes'

  return (
    <div ref={ref} className="sm:relative">
      <button type="button" aria-label={label} aria-expanded={open} aria-controls="sh-alerts"
        onClick={() => { if (!open) void useShortlist.getState().loadAlerts(); setOpen(!open) }}
        className="relative grid h-11 w-11 place-items-center rounded-control hover:bg-mist">
        <Icon name="bell" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-claret px-1 text-[0.6875rem] font-bold leading-none text-white" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <section id="sh-alerts" aria-label="Dernières alertes"
          className="absolute inset-x-4 top-[4.25rem] rounded-panel border border-line/30 bg-surface p-4 shadow-lg shadow-fg/15 sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[25rem]">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-section">Alertes</h2>
            {unread > 0 && <button type="button" className="sh-link text-note" onClick={() => void markAllRead()}>Tout marquer comme lu</button>}
          </div>
          {alerts.length > 0 ? (
            <>
              <div className="mt-1"><AlertList alerts={alerts.slice(0, 5)} onOpen={() => setOpen(false)} /></div>
              <Link to="/shortlist?vue=alertes" onClick={() => setOpen(false)} className="sh-link mt-3 inline-block text-note">Toutes les alertes</Link>
            </>
          ) : (
            <p className="mt-2 text-note text-muted">
              {status === 'error' ? 'Les alertes n’ont pas pu être chargées.' : 'Rien n’a bougé dans votre shortlist au-delà de vos seuils.'}
            </p>
          )}
        </section>
      )}
    </div>
  )
}

function AccountMenu({ user }: { user: User }) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const logout = useSession((s) => s.logout)
  const navigate = useNavigate()
  const name = user.fullName ?? user.email

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Compte de ${name}`}
        className="flex h-11 items-center gap-2 rounded-control px-2 hover:bg-mist">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-raised font-display text-sm font-bold" aria-hidden="true">{name[0]?.toUpperCase()}</span>
        <span className="hidden max-w-[11rem] truncate font-medium lg:block">{name}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 w-60 rounded-panel border border-line/30 bg-surface p-2 shadow-lg shadow-fg/15">
          <p className="px-3 pb-2 pt-1.5"><span className="block truncate font-semibold">{name}</span><span className="text-note text-muted">{ROLE_LABELS[user.role]}</span></p>
          <Link to="/profile" onClick={() => setOpen(false)} className="block rounded-control px-3 py-2 font-medium hover:bg-mist">Mon compte</Link>
          <button type="button" onClick={() => { logout(); navigate('/login') }} className="block w-full rounded-control px-3 py-2 text-left font-medium hover:bg-mist">Se déconnecter</button>
        </div>
      )}
    </div>
  )
}
