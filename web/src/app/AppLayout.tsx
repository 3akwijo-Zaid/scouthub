import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import type { Role, User } from '@/features/auth/types'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { Ball } from '@/features/matches/NewsIcon'
import { Moments } from '@/features/matches/Moments'
import { AlertList } from '@/features/shortlist/AlertList'
import { useRequests, useToSee } from '@/features/requests/store'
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
  bar?: true | Role[]
  roles?: Role[]
}

/** A fan starts from a star and finds the young player who comes after him; a club also replaces who leaves. `bar`: also in the top bar, for everybody or for some roles. */
const CLUB: Role[] = ['RECRUITER', 'ANALYST', 'ADMIN']
const NAV: NavItem[] = [
  { to: '/matchs', label: 'Matchs', text: 'Résultats, buteurs et prochains matchs', bar: true },
  { to: '/releve', label: 'La relève', text: 'Votre star, et le jeune qui joue comme lui', bar: true },
  { to: '/talents', label: 'One to watch', text: 'Les moins de 18 ans qui jouent déjà', bar: true },
  { to: '/demandes', label: 'Demandes', text: 'Qui va voir qui', roles: ['SCOUT', 'RECRUITER', 'ADMIN'], bar: ['SCOUT'] },
  { to: '/players', label: 'Joueurs', text: 'Chercher par poste, âge, championnat' },
  { to: '/galaxy', label: 'Player Galaxy', text: 'La carte des styles de jeu', bar: true },
  { to: '/shortlist', label: 'Shortlist', text: 'Ceux que vous suivez, et votre onze', bar: true },
  { to: '/mission', label: 'Mission', text: 'Remplacer un joueur qui part', roles: CLUB, bar: CLUB },
  { to: '/twins', label: 'Statistical Twin', text: 'Deux joueurs face à face' },
  { to: '/comparer', label: 'Comparer', text: 'Deux à quatre joueurs côte à côte' },
  { to: '/copilot', label: 'Copilot', text: 'Interroger les rapports des scouts', bar: true },
  { to: '/dashboards', label: 'Clubs et ligues', text: 'Valeur, âge et contrats des effectifs' },
  { to: '/datasets', label: 'Cohortes', text: 'Importer et contrôler des fichiers', roles: ['ANALYST', 'ADMIN'] },
  { to: '/qualite', label: 'Qualité des données', text: 'Fraîcheur et couverture', roles: ['ANALYST', 'ADMIN'] },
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
    void useRequests.getState().load()
    const timer = setInterval(() => { if (!document.hidden) { void refreshUnread(); void useRequests.getState().load() } }, UNREAD_POLL_MS)
    return () => { clearInterval(timer); reset(); useRequests.getState().reset() }
    // once per signed-in user
  }, [user.id, load, loadAlerts, refreshUnread, reset])

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0) }, [location.pathname])

  const wide = location.pathname === '/galaxy'
  return (
    <div className="relative isolate flex min-h-full flex-col overflow-x-clip pb-16 md:pb-0">
      <Ground />
      <Moments />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-control focus:bg-action focus:px-4 focus:py-2 focus:text-bg">
        Aller au contenu
      </a>

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line/15 bg-bg/90 px-4 backdrop-blur sm:px-8 lg:px-10">
        <Link to="/" className="mr-1 rounded sm:mr-2" aria-label="ScoutHub, accueil"><Logo className="[&_span]:hidden 2xl:[&_span]:inline" /></Link>
        <MainNav />
        <div className="ml-auto hidden min-w-0 max-w-[17rem] flex-1 sm:block">
          <PlayerSearch label="Ouvrir la fiche d’un joueur" hideLabel shortcut clearOnPick placeholder="Nom d’un joueur"
            onPick={(p) => navigate(`/players/${p.id}`)} />
        </div>
        <div className="ml-auto flex items-center gap-1 sm:ml-0">
          <MobileSearch onPick={(p) => navigate(`/players/${p.id}`)} />
          <AlertBell />
          <AccountMenu user={user} />
          <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-label="Tout le menu" className="group hidden h-11 w-11 place-items-center rounded-full bg-mist hover:bg-accent hover:text-bg md:grid">
            <span aria-hidden="true" className="grid gap-1.5"><i className="block h-0.5 w-5 bg-current transition-transform duration-300 group-hover:translate-x-1" /><i className="block h-0.5 w-5 bg-current transition-transform duration-300 group-hover:-translate-x-1" /></span>
          </button>
        </div>
      </header>

      <main id="contenu" key={location.pathname} tabIndex={-1} className={cx('sh-page flex w-full flex-1 flex-col focus:outline-none', !wide && 'mx-auto max-w-[1360px] px-4 py-5 sm:px-8 sm:py-7 lg:px-10 lg:py-10', compareCount > 0 && '!pb-64 md:!pb-36')}>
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

/** One green mark for the whole bar: it glides to the item under the pointer or the focus, then back to the current page. */
function MainNav() {
  const user = useSession((s) => s.user)
  const { pathname } = useLocation()
  const list = useRef<HTMLUListElement>(null)
  const [pointed, setPointed] = useState<Element | null>(null)
  const [mark, setMark] = useState<{ x: number; width: number } | null>(null)
  // the shortlist count changes the width of its item
  const followed = useShortlist((s) => s.items.length)
  const toSee = useToSee()

  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const place = () => {
      const target = pointed ?? el.querySelector('[aria-current="page"]')
      if (!(target instanceof HTMLElement) || !target.offsetWidth) return setMark(null)
      const inset = 12
      setMark({ x: target.offsetLeft + inset, width: target.offsetWidth - inset * 2 })
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(el)
    return () => resize.disconnect()
  }, [pointed, pathname, followed, toSee])

  const over = (e: { target: EventTarget }) => { if (e.target instanceof Element) setPointed(e.target.closest('a')) }
  return (
    <nav aria-label="Navigation principale" className="hidden lg:block">
      <ul ref={list} className="relative flex items-center" onPointerOver={over} onFocus={over} onPointerLeave={() => setPointed(null)} onBlur={() => setPointed(null)}>
        {NAV.filter((i) => i.bar === true || (!!user && !!i.bar && hasRole(user, ...i.bar))).map((item, i) => (
          <li key={item.to} className={cx(i > 4 && 'max-xl:hidden')}>
            <NavLink to={item.to} className={({ isActive }) => cx('flex h-16 items-center whitespace-nowrap px-3 font-bold transition-colors', isActive ? 'text-accent' : 'text-fg/85 hover:text-fg')}>
              {item.label}<ShortlistCount to={item.to} />{item.to === '/demandes' && <ToSeeCount />}
            </NavLink>
          </li>
        ))}
        {mark && <li aria-hidden="true" className="sh-nav-mark" style={{ width: mark.width, transform: `translateX(${mark.x}px)` }} />}
      </ul>
    </nav>
  )
}

function ShortlistCount({ to }: { to: string }) {
  const count = useShortlist((s) => s.items.length)
  if (to !== '/shortlist' || count === 0) return null
  return <span className="ml-1.5 rounded-full bg-raised px-1.5 text-xs font-bold leading-5 text-fg">{count}<span className="sr-only"> joueurs</span></span>
}

function ToSeeCount() {
  const count = useToSee()
  if (count === 0) return null
  return <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs font-bold leading-5 text-bg">{count}<span className="sr-only"> joueurs à voir</span></span>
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
      <div className="flex min-h-full flex-col overflow-y-auto overscroll-contain px-5 pb-8 pt-4 sm:px-8 lg:px-10">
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
                      <span className={cx('sh-stretch whitespace-nowrap font-display text-[clamp(1.5rem,min(7vw,5.4dvh),6rem)] font-black leading-[0.98] tracking-[-0.045em]', isActive && 'is-on')}>{item.label}</span>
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
  const toSee = useToSee()
  const item = 'flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium'
  const link = ({ isActive }: { isActive: boolean }) => cx(item, isActive ? 'text-accent' : 'text-muted')
  return (
    <nav aria-label="Accès rapide" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-line/25 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavLink to="/matchs" className={link}>{({ isActive }) => <><Ball size={20} className={isActive ? '' : 'opacity-60'} />Matchs</>}</NavLink>
      <NavLink to="/releve" className={link}><Icon name="mission" />La relève</NavLink>
      <NavLink to="/talents" className={link}><Icon name="expand" />Talents</NavLink>
      <NavLink to="/shortlist" className={link}>
        {({ isActive }) => <><Shirt kit={isActive ? 'home' : 'empty-dark'} className="h-5 w-6" />Shortlist</>}
      </NavLink>
      <NavLink to="/copilot" className={link}><Icon name="copilot" />IA</NavLink>
      <button type="button" onClick={onMenu} aria-haspopup="dialog" className={cx(item, 'text-muted')}><span className="relative"><Icon name="menu" />{toSee > 0 && <i aria-hidden="true" className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent" />}</span>Menu</button>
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
              {status === 'error' ? 'Les alertes n’ont pas pu être chargées.' : 'Rien de neuf. Buts, cartons, prochains matchs et changements de valeur arrivent ici.'}
            </p>
          )}
        </section>
      )}
    </div>
  )
}

function MobileSearch({ onPick }: { onPick: (p: { id: number }) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label="Rechercher un joueur" onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-control hover:bg-mist sm:hidden">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-bg/96 px-4 pb-6 pt-4 backdrop-blur-md sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-muted">Rechercher un joueur</p>
            <button type="button" aria-label="Fermer la recherche" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-mist">
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4">
            <PlayerSearch label="Ouvrir la fiche d’un joueur" hideLabel clearOnPick placeholder="Nom d’un joueur"
              onPick={(p) => { onPick(p); setOpen(false) }} />
          </div>
        </div>
      )}
    </>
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
