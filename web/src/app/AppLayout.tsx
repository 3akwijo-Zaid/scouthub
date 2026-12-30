import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import type { Role, User } from '@/features/auth/types'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { AlertList } from '@/features/shortlist/AlertList'
import { useShortlist } from '@/features/shortlist/store'
import { loadRecent } from '@/lib/recent'
import { useSaved } from '@/lib/saved'
import { CompareBar } from '@/features/compare/CompareBar'
import { useCompare } from '@/lib/compare'
import { CommandPalette, useGlobalShortcuts } from './CommandPalette'
import { ButtonLink, cx, Ground, Icon, Logo, ROLE_LABELS, Shirt, Toaster, usePopover } from '@/ui'

interface NavItem {
  to: string
  label: string
  text: string
  bar?: boolean
  roles?: Role[]
}

/** In the order of the work: a player leaves, find who could come, decide. `bar`: also in the top bar. */
const NAV: NavItem[] = [
  { to: '/mission', label: 'Mission', text: 'Remplacer un joueur qui part', bar: true },
  { to: '/players', label: 'Joueurs', text: 'Chercher par poste, âge, championnat', bar: true },
  { to: '/talents', label: 'One to watch', text: 'Les moins de 18 ans qui jouent déjà', bar: true },
  { to: '/twins', label: 'Statistical Twin', text: 'Deux joueurs face à face', bar: true },
  { to: '/galaxy', label: 'Player Galaxy', text: 'La carte des styles de jeu', bar: true },
  { to: '/comparer', label: 'Comparer', text: 'Deux à quatre joueurs côte à côte' },
  { to: '/shortlist', label: 'Shortlist', text: 'Vos cibles et leur pipeline', bar: true },
  { to: '/copilot', label: 'Copilot', text: 'Interroger les rapports des scouts' },
  { to: '/dashboards', label: 'Clubs et ligues', text: 'Valeur, âge et contrats des effectifs' },
  { to: '/datasets', label: 'Cohortes', text: 'Importer et contrôler des fichiers' },
  { to: '/qualite', label: 'Qualité des données', text: 'Fraîcheur et couverture' },
  { to: '/glossaire', label: 'Glossaire', text: 'Le sens des chiffres' },
  { to: '/admin/users', label: 'Comptes', text: 'Rôles et accès', roles: ['ADMIN'] },
]

const UNREAD_POLL_MS = 60_000

/** Shell: top bar and full-screen menu, plus a bottom bar on phones. */
export function AppLayout() {
  const user = useSession((s) => s.user)
  return user ? <Workspace user={user} /> : <PublicShell />
}

function PublicShell() {
  return (
    <div className="relative isolate min-h-full overflow-x-clip">
      <Ground />
      <header className="absolute inset-x-0 top-0 z-30 flex h-20 items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <Link to="/" aria-label="ScoutHub, accueil" className="rounded"><Logo size="lg" inverse /></Link>
        <ButtonLink to="/login" className="bg-bg/60" variant="secondary">Se connecter</ButtonLink>
      </header>
      <main><Outlet /></main>
    </div>
  )
}

function Workspace({ user }: { user: User }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  useGlobalShortcuts(() => setPaletteOpen(true))
  const location = useLocation()
  const compareCount = useCompare((s) => s.players.length)
  const navigate = useNavigate()
  const { load, refreshUnread, loadAlerts, reset } = useShortlist.getState()

  useEffect(() => {
    loadRecent(user.id)
    useSaved.getState().load(user.id)
    void load()
    void loadAlerts()
    const timer = setInterval(() => { if (!document.hidden) void refreshUnread() }, UNREAD_POLL_MS)
    return () => { clearInterval(timer); reset() }
    // once per signed-in user
  }, [user.id, load, loadAlerts, refreshUnread, reset])

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0) }, [location.pathname])

  const wide = location.pathname === '/galaxy'
  return (
    <div className="relative isolate flex min-h-full flex-col overflow-x-clip pb-16 md:pb-0">
      <Ground />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-control focus:bg-action focus:px-4 focus:py-2 focus:text-bg">
        Aller au contenu
      </a>

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line/15 bg-bg/90 px-4 backdrop-blur sm:px-8 lg:px-10">
        <Link to="/" className="mr-2 rounded" aria-label="ScoutHub, accueil"><Logo className="[&_span]:hidden 2xl:[&_span]:inline" /></Link>
        <nav aria-label="Navigation principale" className="hidden lg:block">
          <ul className="flex items-center">
            {NAV.filter((i) => i.bar).map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className={({ isActive }) => cx('group relative flex h-16 items-center px-3 font-bold', isActive ? 'text-accent' : 'text-fg/85 hover:text-fg')}>
                  {({ isActive }) => (
                    <>
                      {item.label}<ShortlistCount to={item.to} />
                      <span aria-hidden="true" className={cx('absolute inset-x-3 bottom-0 h-[3px] origin-left bg-accent transition-transform duration-300', isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100')} />
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto min-w-0 max-w-[17rem] flex-1">
          <PlayerSearch label="Ouvrir la fiche d’un joueur" hideLabel shortcut clearOnPick placeholder="Nom d’un joueur"
            onPick={(p) => navigate(`/players/${p.id}`)} />
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label="Ouvrir la palette de commandes (Ctrl+K)"
            className="hidden h-11 items-center gap-2 rounded-full border border-line/35 px-3 text-note text-muted hover:border-accent hover:text-fg lg:inline-flex">
            <Icon name="command" className="h-4 w-4" />Aller à…<kbd className="rounded border border-line/40 px-1 text-[0.65rem]">Ctrl K</kbd>
          </button>
          <AlertBell />
          <AccountMenu user={user} />
          <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-label="Tout le menu" className="group hidden h-11 w-11 place-items-center rounded-full bg-mist hover:bg-accent hover:text-bg md:grid">
            <span aria-hidden="true" className="grid gap-1.5"><i className="block h-0.5 w-5 bg-current transition-transform duration-300 group-hover:translate-x-1" /><i className="block h-0.5 w-5 bg-current transition-transform duration-300 group-hover:-translate-x-1" /></span>
          </button>
        </div>
      </header>

      <main id="contenu" key={location.pathname} tabIndex={-1} className={cx('sh-page flex w-full flex-1 flex-col focus:outline-none', !wide && 'mx-auto max-w-[1360px] px-4 py-7 sm:px-8 lg:px-10 lg:py-10', compareCount > 0 && '!pb-40 md:!pb-28')}>
        <Outlet />
      </main>

      <PhoneBar onMenu={() => setMenuOpen(true)} />
      {menuOpen && <FullMenu user={user} onClose={() => setMenuOpen(false)} />}
      <CompareBar />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Toaster />
    </div>
  )
}

function ShortlistCount({ to }: { to: string }) {
  const count = useShortlist((s) => s.items.length)
  if (to !== '/shortlist' || count === 0) return null
  return <span className="ml-1.5 rounded-full bg-raised px-1.5 text-xs font-bold leading-5 text-fg">{count}<span className="sr-only"> joueurs</span></span>
}

/** Every page in giant letters that stretch under the pointer. A <dialog>: focus stays in, Escape closes. */
function FullMenu({ user, onClose }: { user: User; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    const opener = document.activeElement as HTMLElement | null
    if (el && !el.open) el.showModal()
    return () => { el?.close(); opener?.focus?.() }
  }, [])
  return (
    <dialog ref={ref} aria-label="Menu" onCancel={(e) => { e.preventDefault(); onClose() }} className="sh-menu">
      <div className="flex min-h-full flex-col px-5 pb-8 pt-4 sm:px-8 lg:px-10">
        <div className="flex items-center justify-between">
          <Logo tone="ink" />
          <button type="button" onClick={onClose} aria-label="Fermer le menu" className="grid h-12 w-12 place-items-center rounded-full bg-bg text-fg transition-transform duration-300 hover:rotate-90"><Icon name="close" /></button>
        </div>
        <nav aria-label="Toutes les pages" className="my-auto py-6">
          <ul>
            {[{ to: '/', label: 'Accueil', text: 'Où vous en étiez' } as NavItem, ...NAV].filter((i) => !i.roles || hasRole(user, ...i.roles)).map((item, i) => (
              <li key={item.to} className="sh-menu-item" style={{ '--d': `${i * 35}ms` } as CSSProperties}>
                <NavLink to={item.to} end={item.to === '/'} onClick={onClose} className="group flex items-baseline gap-5 outline-offset-0 focus-visible:outline-bg">
                  {({ isActive }) => (
                    <>
                      <span className={cx('sh-stretch font-display text-[clamp(2.1rem,min(8.4vw,8.2dvh),6.5rem)] font-black leading-[0.98] tracking-[-0.045em]', isActive && 'is-on underline decoration-[0.07em] underline-offset-[0.08em]')}>{item.label}</span>
                      <span className="hidden text-lg font-semibold opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 md:block">{item.text}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </dialog>
  )
}

function PhoneBar({ onMenu }: { onMenu: () => void }) {
  const item = 'flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium'
  const link = ({ isActive }: { isActive: boolean }) => cx(item, isActive ? 'text-accent' : 'text-muted')
  return (
    <nav aria-label="Accès rapide" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-line/25 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavLink to="/" end className={link}><Icon name="home" />Accueil</NavLink>
      <NavLink to="/mission" className={link}><Icon name="mission" />Mission</NavLink>
      <NavLink to="/players" className={link}><Icon name="search" />Joueurs</NavLink>
      <NavLink to="/shortlist" className={link}>
        {({ isActive }) => <><Shirt kit={isActive ? 'home' : 'empty-dark'} className="h-5 w-6" />Shortlist</>}
      </NavLink>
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
          <span className="absolute right-1 top-1 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-action px-1 text-[0.6875rem] font-bold leading-none text-bg" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <section id="sh-alerts" aria-label="Dernières alertes"
          className="absolute inset-x-4 top-[4.25rem] rounded-panel border border-line/30 bg-surface p-4 shadow-lg shadow-black/40 sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[25rem]">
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
        <div className="absolute right-0 top-12 w-60 rounded-panel border border-line/30 bg-surface p-2 shadow-lg shadow-black/40">
          <p className="px-3 pb-2 pt-1.5"><span className="block truncate font-semibold">{name}</span><span className="text-note text-muted">{ROLE_LABELS[user.role]}</span></p>
          <Link to="/profile" onClick={() => setOpen(false)} className="block rounded-control px-3 py-2 font-medium hover:bg-mist">Mon compte</Link>
          <button type="button" onClick={() => { logout(); navigate('/login') }} className="block w-full rounded-control px-3 py-2 text-left font-medium hover:bg-mist">Se déconnecter</button>
        </div>
      )}
    </div>
  )
}
