import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { missionOf } from '@/features/auth/missions'
import { useSession } from '@/features/auth/session'
import type { Role, User } from '@/features/auth/types'
import { Coming } from '@/features/matches/Coming'
import { FirstTimes } from '@/features/matches/FirstTimes'
import { RequestTicket } from '@/features/requests/RequestTicket'
import { useRequests } from '@/features/requests/store'
import { leavingSoon } from '@/features/mission/leaving'
import { PlayerCard } from '@/features/players/components/PlayerCard'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import type { Player } from '@/features/players/api'
import { ageOf, isGoalkeeper } from '@/features/players/stats'
import { usePlayers } from '@/features/players/store'
import { STAR_AGE } from '@/features/heirs/heirs'
import { AlertList } from '@/features/shortlist/AlertList'
import type { WatchItem } from '@/features/shortlist/api'
import { ElevenBoard } from '@/features/shortlist/ElevenBoard'
import { useShortlist } from '@/features/shortlist/store'
import { listReports } from '@/features/copilot/api'
import { getQuality } from '@/features/insights/api'
import { monthYear, plural, roleLabel } from '@/lib/format'
import { useSaved } from '@/lib/saved'
import { useRecent, type RecentKind } from '@/lib/recent'
import { Button, ButtonLink, CountUp, depth, ErrorState, Icon, Marquee, Scene, Section, WipeLines, showToast, cx } from '@/ui'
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

/** The first question of the day is not the same for everybody. */
const QUESTION: Record<Role, { lines: [string, string]; search: string; to: (id: number) => string }> = {
  SCOUT: { lines: ['Qui est', 'votre star ?'], search: 'On vous montre le jeune qui joue comme lui', to: (id) => `/releve?player=${id}` },
  RECRUITER: { lines: ['Qui devez-vous', 'remplacer ?'], search: 'Le joueur qui part', to: (id) => `/mission?player=${id}` },
  ANALYST: { lines: ['Que disent', 'les chiffres ?'], search: 'Le joueur à étudier', to: (id) => `/players/${id}` },
  ADMIN: { lines: ['Qui devez-vous', 'remplacer ?'], search: 'Le joueur qui part', to: (id) => `/mission?player=${id}` },
}

function Workspace({ user }: { user: User }) {
  const firstName = user.fullName?.split(' ')[0]
  const { items, status, error, alerts, unread, load } = useShortlist()
  const recent = useRecent()
  const navigate = useNavigate()
  const { players, load: loadPlayers } = usePlayers()
  const saved = useSaved((s) => s.items)
  const [reportsCount, setReportsCount] = useState<number | null>(null)
  const [qualityScore, setQualityScore] = useState<number | null>(null)
  const [onboardingHidden, setOnboardingHidden] = useState(() => {
    try { return localStorage.getItem('scouthub.onboarding.done') === '1' } catch { return false }
  })
  useEffect(() => loadPlayers(), [loadPlayers])
  useEffect(() => {
    let live = true
    listReports().then((r) => live && setReportsCount(r.totalItems)).catch(() => undefined)
    getQuality().then((q) => live && setQualityScore(q.overallScore)).catch(() => undefined)
    return () => { live = false }
  }, [])
  const pipelineCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items) m.set(i.status ?? 'TO_WATCH', (m.get(i.status ?? 'TO_WATCH') ?? 0) + 1)
    return m
  }, [items])
  const fan = user.role === 'SCOUT'
  const likely = useMemo(() => (fan ? stars(players) : leavingSoon(players, 14)), [players, fan])
  const start = missionOf(user.role).start
  const ask = QUESTION[user.role]
  const requests = useRequests((s) => s.items)
  const tickets = requests.filter((r) => r.status === 'OPEN' || (!r.received && r.status === 'DONE'))

  return (
    <>
      <Scene as="header" className="relative isolate">
        <p className="text-lg text-muted">{firstName ? `Bonjour ${firstName}. ` : 'Bonjour. '}{summary(items.length, unread)}</p>
        <h1 style={depth(10)} className="sh-depth is-in mt-3 font-black leading-[0.85] tracking-[-0.05em]">
          <span className="block text-[clamp(2.5rem,8.4vw,8.5rem)] [font-stretch:116%]"><WipeLines lines={[ask.lines[0]]} /></span>
          <span className="block text-[clamp(3.3rem,11.6vw,11.6rem)] text-accent [font-stretch:66%]"><WipeLines lines={[ask.lines[1]]} delay={140} /></span>
        </h1>
        <div className="mt-7 grid items-end gap-4 md:grid-cols-[minmax(0,28rem)_auto] md:justify-start">
          <PlayerSearch label={ask.search} onPick={(p) => navigate(ask.to(p.id))} />
          <div className="flex flex-wrap gap-2">
            {user.role !== 'RECRUITER' && <ButtonLink to={start.to} variant="secondary">{start.label}</ButtonLink>}
            <ButtonLink to="/galaxy" variant="secondary">Explorer la carte</ButtonLink>
          </div>
        </div>
      </Scene>

      <Coming className="mt-14" title="Bientôt sur le terrain" />
      {fan && <FirstTimes className="mt-16" />}

      {tickets.length > 0 && (
        <section aria-labelledby="demandes" className="mt-14">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 id="demandes" className="text-section">{tickets[0].received ? 'On compte sur vous' : 'Vos demandes d’observation'}</h2>
            <Link to="/demandes" className="sh-link text-note">Toutes les demandes</Link>
          </div>
          <ul className="grid gap-5 xl:grid-cols-2">{tickets.slice(0, 2).map((r) => <li key={r.id}><RequestTicket request={r} /></li>)}</ul>
        </section>
      )}

      {fan ? <Flair items={items} /> : <section aria-label="Indicateurs de votre espace" className="mt-12">
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi to="/shortlist" label="Shortlist" value={items.length} hint={items.length ? `${pipelineCounts.get('TO_WATCH') ?? 0} à surveiller · ${pipelineCounts.get('NEGOTIATING') ?? 0} en négociation` : 'Aucune cible suivie'} />
          <Kpi to="/shortlist?vue=alertes" label="Alertes non lues" value={unread} hint={unread ? 'Valeur ou rendement ont bougé' : 'Rien au-delà de vos seuils'} tone={unread ? 'warn' : undefined} />
          <Kpi to="/copilot" label="Rapports" value={reportsCount ?? 0} hint="Interrogeables par le Copilot" />
          <Kpi to="/qualite" label="Qualité des données" value={qualityScore == null ? '–' : `${qualityScore} %`} hint="Couverture des champs clés" />
        </ul>
      </section>}

      {!onboardingHidden && items.length === 0 && recent.length === 0 && (
        <section aria-labelledby="demarrer" className="mt-8 rounded-panel border border-accent/30 bg-mist p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="demarrer" className="text-section">Bien démarrer en trois étapes</h2>
              <p className="mt-1 text-note text-muted">Partez d’une star, trouvez sa relève, puis allez la voir jouer.</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => { setOnboardingHidden(true); try { localStorage.setItem('scouthub.onboarding.done', '1') } catch { /* private mode */ } showToast('Guide masqué.') }}>Masquer le guide</Button>
          </div>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {[
              { n: '1', title: 'Choisissez votre star', text: 'ScoutHub trouve le jeune qui joue déjà comme lui.', to: '/releve', cta: 'Trouver sa relève' },
              { n: '2', title: 'Suivez-le', text: 'Vous saurez si sa valeur ou son rendement changent.', to: '/talents', cta: 'Voir les moins de 18 ans' },
              { n: '3', title: 'Faites votre onze', text: 'Vos découvertes entrent sur le terrain, dans la formation de votre choix.', to: '/shortlist', cta: 'Entrer dans le stade' },
            ].map((step) => (
              <li key={step.n} className="rounded-xl bg-bg p-4">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-accent font-display font-black text-bg" aria-hidden="true">{step.n}</span>
                <h3 className="mt-3 font-bold">{step.title}</h3>
                <p className="mt-1 text-note text-muted">{step.text}</p>
                <ButtonLink to={step.to} variant="secondary" size="sm" className="mt-3">{step.cta}</ButtonLink>
              </li>
            ))}
          </ol>
        </section>
      )}

      {likely.length > 0 && (
        <section className="mt-14" aria-labelledby="fin">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 id="fin" className="text-section">{fan ? 'Qui joue comme eux ?' : 'Leur contrat se termine bientôt'}</h2>
            <p className="text-note text-muted">{fan ? 'Prenez une star : voici le jeune qui joue déjà comme elle.' : 'Les plus chers de la base à moins de dix-huit mois de la fin. Cliquez pour chercher leur remplaçant.'}</p>
          </div>
          <Marquee seconds={80} className="-mx-4 mt-5 sm:-mx-8 lg:-mx-10">
            {likely.map((p) => (
              <div key={p.id} className="mr-3 w-44 sm:mr-4 sm:w-60"><PlayerCard player={p} note={fan ? roleLabel(p.subPosition ?? p.position) : monthYear(p.contractExpiration)} actionLabel={fan ? 'Voir sa relève' : 'Le remplacer'} onAction={() => navigate(fan ? `/releve?player=${p.id}` : `/mission?player=${p.id}`)} /></div>
            ))}
          </Marquee>
        </section>
      )}

      {status === 'error' && <div className="mt-10"><ErrorState onRetry={() => void load()}>La shortlist n’a pas pu être chargée. {error}</ErrorState></div>}

      <div className="mt-14 grid gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Section id="onze" title={fan ? 'Le onze de vos découvertes' : 'Votre onze de cibles'}
          actions={items.length > 0 && <Link to="/shortlist" className="sh-link text-note">Voir la shortlist</Link>}>
          <ElevenBoard items={items} compact />
        </Section>

        <div className="grid content-start gap-9 md:grid-cols-2 xl:grid-cols-1">
          <Section id="alertes" title="Ce qui a bougé"
            actions={alerts.length > 0 && <Link to="/shortlist?vue=alertes" className="sh-link text-note">Toutes les alertes</Link>}>
            {alerts.length > 0 ? <AlertList alerts={alerts.slice(0, 4)} /> : (
              <p className="text-note text-muted">Aucune alerte. Elles apparaissent quand la valeur ou le rendement d’un joueur de la shortlist change nettement.</p>
            )}
          </Section>

          <Section id="reprendre" title="Reprendre">
            {saved.length > 0 && (
              <div className="mb-4">
                <p className="mb-1.5 text-note font-semibold text-muted">Vues et recherches enregistrées</p>
                <ul className="flex flex-wrap gap-1.5">
                  {saved.slice(0, 6).map((sv) => (
                    <li key={sv.id}><Link to={sv.path} className="inline-flex max-w-[14rem] truncate rounded-full bg-mist px-3 py-1 text-note font-semibold hover:bg-raised">{sv.label}</Link></li>
                  ))}
                </ul>
              </div>
            )}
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

/** Did he have the eye? What became of the ones he followed first. */
function Flair({ items }: { items: WatchItem[] }) {
  const moved = items.filter((i) => i.valueChangePct != null && Math.round(i.valueChangePct) !== 0)
  const risen = moved.filter((i) => i.valueChangePct! > 0).sort((a, b) => b.valueChangePct! - a.valueChangePct!)
  if (items.length === 0) return null
  const best = risen[0]
  return (
    <section aria-labelledby="flair" className="mt-16">
      <h2 id="flair" className="sr-only">Votre flair</h2>
      {best ? (
        <Link to={`/players/${best.playerId}`} className="group block">
          <span className="block text-lg text-muted">Vous aviez vu {best.name} avant les autres</span>
          <span className="block font-display text-[clamp(4rem,17vw,15rem)] font-black leading-[0.84] tracking-[-0.06em] text-accent transition-[font-stretch] duration-500 [font-stretch:75%] group-hover:[font-stretch:112%]"><CountUp value={best.valueChangePct!} format={(n) => `+${Math.round(n)} %`} /></span>
          <span className="mt-2 block text-lg">de valeur depuis que vous le suivez{moved.length > 1 && <>, et vous avez eu raison <strong>{risen.length} fois sur {moved.length}</strong></>}.</span>
        </Link>
      ) : (
        <p className="max-w-[40ch] font-display text-[clamp(1.6rem,3.6vw,3rem)] font-black leading-[1] tracking-[-0.04em]">Vous suivez {plural(items.length, 'joueur')}. Dès que l’un d’eux prendra de la valeur, vous pourrez dire que vous l’aviez vu avant tout le monde.</p>
      )}
    </section>
  )
}

const stars = (players: Player[]) => players.filter((p) => !isGoalkeeper(p) && p.goalsP90 != null && (ageOf(p) ?? 0) >= STAR_AGE).sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0)).slice(0, 14)

function Kpi({ to, label, value, hint, tone }: { to: string; label: string; value: string | number; hint: string; tone?: 'warn' }) {
  return (
    <li>
      <Link to={to} className={cx('group flex h-full flex-col rounded-2xl border p-4 transition-colors hover:border-accent', tone === 'warn' ? 'border-warn/40 bg-warn/5' : 'border-line/20 bg-surface')}>
        <span className="flex items-center justify-between gap-2 text-note font-semibold text-muted">
          {label}<Icon name="next" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
        <span className={cx('mt-2 font-display text-4xl font-black leading-none tracking-[-0.04em]', tone === 'warn' ? 'text-warn' : 'text-fg')}>{value}</span>
        <span className="mt-2 text-note text-muted">{hint}</span>
      </Link>
    </li>
  )
}

function summary(players: number, unread: number): string {
  if (players === 0) return 'Votre shortlist est vide.'
  const list = `${plural(players, 'joueur')} dans votre shortlist`
  return unread ? `${list}, ${plural(unread, 'alerte non lue', 'alertes non lues')}.` : `${list}, aucune nouvelle alerte.`
}
