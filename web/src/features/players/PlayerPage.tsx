import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { hasRole, useSession } from '@/features/auth/session'
import { CompareButton } from '@/features/compare/CompareButton'
import { STAR_AGE } from '@/features/heirs/heirs'
import { MetricRadar, type RadarSeries } from '@/features/compare/MetricRadar'
import { listReports, type ReportSummary } from '@/features/copilot/api'
import { ObserveDialog } from '@/features/observations/ObserveDialog'
import { Story } from '@/features/matches/Story'
import { PlayerObservations } from '@/features/observations/PlayerObservations'
import { AskButton } from '@/features/requests/AskButton'
import { useRequests } from '@/features/requests/store'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { useShortlist } from '@/features/shortlist/store'
import { getSeasons, type PlayerSeasons } from '@/features/talents/api'
import { twinsForPlayer } from '@/features/twins/api'
import type { TwinMatch } from '@/features/twins/types'
import { api, toApiError } from '@/lib/api'
import { day, inline, leagueLabel, money, num, plural, roleLabel } from '@/lib/format'
import { flag } from '@/lib/flags'
import { remember } from '@/lib/recent'
import {
  Button, ButtonLink, CountUp, Crest, cx, Delta, depth, EmptyState, FaceReveal, Facts, Icon,
  LoadingRows, PageHeader, Pitch, PlayerPhoto, Portrait, Scene, Section, Shirt, spot,
  StatRow, Tag, showToast,
} from '@/ui'
import { getPlayer, type Player } from './api'
import { PeerStrip } from './components/PeerStrip'
import { SeasonBySeason } from './components/SeasonBySeason'
import { VirtualTransfer } from './components/VirtualTransfer'
import { spotFor } from './roles'
import { seasonLabel } from './seasons'
import { DEFAULT_MIN_MINUTES, METRICS, MIN_PEERS, ageOf, isGoalkeeper, metricValues, percentile, selectPeers, valueRange, type MetricKey } from './stats'
import { usePlayers } from './store'

const FEET: Record<string, string> = { right: 'Droit', left: 'Gauche', both: 'Les deux' }

/** One player: who he is, how he compares, what he is worth, and where to go next. */
export function PlayerPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const user = useSession((s) => s.user)
  const { players, status, load, results, resultsPath } = usePlayers()
  const [fetched, setFetched] = useState<Player | null>(null)
  const [error, setError] = useState('')
  const [twin, setTwin] = useState<TwinMatch | null>(null)

  useEffect(() => load(), [load])

  // the list may still be loading: ask for this player alone so the page shows at once
  useEffect(() => {
    let live = true
    setFetched(null)
    setError('')
    getPlayer(id).then((p) => live && setFetched(p)).catch((e) => live && setError(toApiError(e).message))
    return () => { live = false }
  }, [id])

  // no twin for goalkeepers and unverified statistics: the page then shows the photo alone
  useEffect(() => {
    let live = true
    setTwin(null)
    twinsForPlayer(id, { excludeOwnClub: true }, 1).then((r) => live && setTwin(r.twins[0] ?? null)).catch(() => {})
    return () => { live = false }
  }, [id])

  const [pdf, setPdf] = useState(false)
  const [seasons, setSeasons] = useState<PlayerSeasons | null>(null)
  useEffect(() => {
    let live = true
    setSeasons(null)
    getSeasons(id).then((s) => live && setSeasons(s)).catch(() => {}) // the page still describes the player without them
    return () => { live = false }
  }, [id])

  const player = (fetched?.id === id ? fetched : null) ?? players.find((p) => p.id === id) ?? null

  useEffect(() => {
    if (player) remember({ kind: 'player', to: `/players/${player.id}`, label: player.name, detail: [roleLabel(player.subPosition ?? player.position), player.club].filter(Boolean).join(', ') })
  }, [player])

  const back = { to: resultsPath, label: 'Résultats de la recherche' }

  if (!player) {
    return error ? (
      <>
        <PageHeader title="Fiche introuvable" back={back} />
        <EmptyState title="Ce joueur n’a pas pu être ouvert" action={<ButtonLink to="/players">Chercher un joueur</ButtonLink>}>{error}</EmptyState>
      </>
    ) : <LoadingRows rows={5} className="h-16" label="Chargement de la fiche" />
  }

  const age = ageOf(player)
  const club = hasRole(user, 'RECRUITER', 'ANALYST', 'ADMIN')
  // an established player leads to his heir; only a young one is worth a trip to the stadium
  const established = (age ?? 0) >= STAR_AGE
  const role = roleLabel(player.subPosition ?? player.position)
  const share = async () => {
    const url = `${window.location.origin}/players/${player.id}`
    try {
      if (navigator.share) await navigator.share({ title: player.name, text: `Fiche ScoutHub de ${player.name}`, url })
      else { await navigator.clipboard.writeText(url); showToast('Lien de la fiche copié.') }
    } catch { /* the user closed the share sheet */ }
  }
  const place = spotFor(player.subPosition) ?? spotFor({ Goalkeeper: 'Goalkeeper', Defender: 'Centre-Back', Midfield: 'Central Midfield', Attack: 'Centre-Forward' }[player.position ?? ''])
  // The report is written and compiled as LaTeX by the backend; the browser only downloads it.
  const downloadPdf = async () => {
    setPdf(true)
    try {
      const answer = await api.get(`/reports/players/${player.id}/pdf`, { responseType: 'blob' })
      const address = URL.createObjectURL(answer.data as Blob)
      const link = document.createElement('a')
      link.href = address
      link.download = reportFileName(player)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(address)
    } catch (e) {
      showToast(toApiError(e).message)
    } finally {
      setPdf(false)
    }
  }
  const index = results.indexOf(id)
  const neighbour = (step: number) => (index >= 0 ? results[index + step] : undefined)

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <Link to={back.to} className="-ml-1 mb-4 inline-flex items-center gap-1 rounded text-note font-medium text-muted hover:text-fg">
          <Icon name="back" className="h-4 w-4" />{back.label}
        </Link>
        {index >= 0 && results.length > 1 && (
          <div className="flex items-center gap-1 text-note text-muted">
            <span className="mr-1 hidden sm:inline">{num(index + 1)} sur {num(results.length)}</span>
            <Button variant="ghost" size="sm" aria-label="Joueur précédent" disabled={neighbour(-1) === undefined} onClick={() => navigate(`/players/${neighbour(-1)}`)}><Icon name="back" className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" aria-label="Joueur suivant" disabled={neighbour(1) === undefined} onClick={() => navigate(`/players/${neighbour(1)}`)}><Icon name="next" className="h-4 w-4" /></Button>
          </div>
        )}
      </div>

      <header className="grid overflow-hidden rounded-[1.75rem] bg-mist lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Cover player={player} twin={twin}>
          <div className="pointer-events-none absolute inset-x-5 bottom-5 sm:inset-x-8 sm:bottom-7">
            <h1 className="text-[clamp(2.75rem,7vw,6.5rem)] font-black leading-[0.86] tracking-[-0.05em]">{player.name}</h1>
            <p className="mt-3 text-lg text-fg/90">
              {role || 'Poste non renseigné'}
              {player.club && <>, <Crest playerId={player.id} className="h-7 w-7" /> {player.league
                ? <Link className="pointer-events-auto font-bold text-accent hover:opacity-75" to={`/dashboards?league=${encodeURIComponent(player.league)}&clubName=${encodeURIComponent(player.club)}`}>{player.club}</Link>
                : player.club}</>}
              {player.league && ` (${leagueLabel(player.league)})`}
            </p>
          </div>
        </Cover>
        <div className="flex flex-col justify-between gap-8 p-5 sm:p-8">
          <Facts className="!grid-cols-2" items={[
            { label: 'Âge', value: age === null ? null : `${age} ans` },
            { label: 'Minutes jouées', value: player.minutes == null ? null : num(player.minutes) },
            { label: 'Fin de contrat', value: player.contractExpiration ? day(player.contractExpiration) : null },
            { label: 'Nationalité', value: player.nationality ? `${flag(player.nationality)} ${player.nationality}`.trim() : null },
            { label: 'Pied fort', value: player.foot ? FEET[player.foot.toLowerCase()] ?? player.foot : null },
            { label: 'Taille', value: player.heightCm ? `${player.heightCm} cm` : null },
            { label: 'Numéro', value: player.shirtNumber ?? null },
            { label: player.marketValue == null ? 'Valeur estimée' : 'Valeur', value: player.marketValue ?? player.estimatedValue ? money(player.marketValue ?? player.estimatedValue) : null },
          ].filter((f) => f.value != null)} />
          {twin && twin.player.id != null && (
            <Link to={`/twins?player=${player.id}&twin=${twin.player.id}`} className="group flex items-center gap-4 rounded-2xl bg-raised p-3 transition-colors hover:bg-accent hover:text-bg">
              <PlayerPhoto id={twin.player.id} name={twin.player.name} size="lg" className="ring-[3px] ring-accent transition-transform duration-300 group-hover:scale-110 group-hover:ring-bg" />
              <span className="min-w-0 flex-1">
                <span className="block text-note">Son Statistical Twin{seasons?.statsSeason && `, saison ${seasonLabel(seasons.statsSeason)}`}</span>
                <span className="block truncate text-xl font-black tracking-[-0.03em]">{twin.player.name}</span>
                <span className="block text-note">{num(twin.score, 1)} % de profil commun, {money(twin.player.marketValue)}</span>
              </span>
              <Icon name="next" className="h-6 w-6 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          )}
          {place && !twin && (
            <Pitch className="hidden w-full max-w-sm sm:block">
              <span className="absolute -translate-x-1/2 -translate-y-1/2" style={spot(place.x, place.y)}><Shirt kit="pitch" className="h-11 w-12" /></span>
            </Pitch>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 [&>*]:w-full [&>*]:min-w-0">
            {established && !isGoalkeeper(player) && player.goalsP90 != null ? <ButtonLink to={`/releve?player=${player.id}`}>Voir sa relève</ButtonLink> : <FieldButton player={player} />}
            {!isGoalkeeper(player) && player.goalsP90 != null && club && <ButtonLink variant="secondary" to={`/mission?player=${player.id}`}>Le remplacer</ButtonLink>}
            <ShortlistButton player={player} />
            <CompareButton player={player} />
            <Button variant="secondary" onClick={() => void share()}>Partager</Button>
            <Button variant="secondary" loading={pdf} onClick={() => void downloadPdf()}>Rapport PDF</Button>
            {!isGoalkeeper(player) && player.goalsP90 != null && <ButtonLink variant="secondary" to={`/galaxy?player=${player.id}`}>Voir sur la carte</ButtonLink>}
            {!isGoalkeeper(player) && player.goalsP90 != null && <ButtonLink variant="secondary" className="sm:col-span-2" to={`/twins?player=${player.id}`}>Tous ses twins</ButtonLink>}
          </div>
        </div>
      </header>

      <Story player={player} age={age} />
      <SeasonBySeason key={player.id} data={seasons} goalkeeper={isGoalkeeper(player)} />

      <div className="mt-12 grid gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Performance player={player} players={players} ready={status === 'ready'} season={player.statsSeason ?? seasons?.statsSeason} />
        <div className="grid content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
          <Value player={player} />
          <Following player={player} />
          <Reports player={player} />
        </div>
      </div>
      {status === 'ready' && <VirtualTransfer player={player} players={players} />}
      <PlayerObservations player={player} />
    </>
  )
}

/** Same formal name the backend puts in the PDF's Content-Disposition header. */
function reportFileName(player: Player): string {
  const slug = player.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `joueur-${player.id}`
  return `scouthub-fiche-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`
}

/** The recruiter sends somebody, the scout writes what he saw. */
function FieldButton({ player }: { player: Player }) {
  const user = useSession((s) => s.user)
  const asked = useRequests((s) => s.items.find((r) => r.playerId === player.id && r.status === 'OPEN' && r.received))
  const [open, setOpen] = useState(false)
  if (hasRole(user, 'RECRUITER', 'ADMIN')) return <AskButton player={player} />
  if (!hasRole(user, 'SCOUT')) return null
  return (
    <>
      <Button onClick={() => setOpen(true)}>{asked ? `Répondre à ${asked.requester}` : 'Observer'}</Button>
      {open && <ObserveDialog player={player} matchLabel={asked?.matchLabel} question={asked?.question} onClose={() => setOpen(false)}
        onSent={() => { void useRequests.getState().load(); window.dispatchEvent(new CustomEvent('scouthub:observed', { detail: player.id })) }} />}
    </>
  )
}

/** The photo; when the engine knows his Statistical Twin, the pointer uncovers him. */
function Cover({ player, twin, children }: { player: Player; twin: TwinMatch | null; children: ReactNode }) {
  const shade = <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-transparent" />
  const box = 'min-h-[25rem] sm:min-h-[34rem]'
  return (
    <div className="relative">
      {twin ? <FaceReveal photo front={player} back={twin.player} className={cx(box, 'h-full')}>{shade}</FaceReveal>
        : <Scene className={cx(box, 'relative h-full overflow-hidden')}><span className="sh-depth absolute -inset-8" style={depth(-26)}><Portrait id={player.id} name={player.name} alt={`Photo de ${player.name}`} grain /></span>{shade}</Scene>}
      {children}
    </div>
  )
}

function Performance({ player, players, ready, season }: { player: Player; players: Player[]; ready: boolean; season?: string }) {
  const [minMinutes, setMinMinutes] = useState(DEFAULT_MIN_MINUTES)
  const group = useMemo(() => selectPeers(player, players, minMinutes), [player, players, minMinutes])
  const rows = useMemo(() => METRICS.flatMap((m) => {
    const value = player[m.key]
    if (typeof value !== 'number' || !Number.isFinite(value)) return []
    const values = metricValues(group.peers, m.key)
    return [{ ...m, value, values, percentile: percentile(value, values) }]
  }), [player, group])

  if (isGoalkeeper(player)) {
    return (
      <Section id="perf" title="Performance">
        <p className="text-muted">Les statistiques de gardien (arrêts, buts évités, sorties) ne sont pas dans la base. Pour juger ce joueur, appuyez-vous sur les rapports et les observations.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink variant="secondary" size="sm" to={`/copilot?ecrire=1&player=${player.id}&modele=gardien`}>Préparer un rapport gardien</ButtonLink>
          <CompareButton player={player} />
        </div>
      </Section>
    )
  }
  if (!ready) return <Section id="perf" title="Performance"><LoadingRows rows={8} label="Chargement des joueurs comparés" /></Section>
  if (rows.length === 0) {
    return (
      <Section id="perf" title="Performance">
        <p className="text-muted">Les statistiques de ce joueur n’ont pas pu être vérifiées, elles ne sont donc pas affichées.</p>
      </Section>
    )
  }
  const best = rows.filter((r) => r.percentile !== null).sort((a, b) => b.percentile! - a.percentile!)
  const strong = best.filter((r) => r.percentile! >= 80).slice(0, 2).map((r) => inline(r.label))
  const ranked = best.map((r) => r.percentile!)
  const top = ranked.length ? ranked[0] : null
  const average = ranked.length ? Math.round(ranked.reduce((s, v) => s + v, 0) / ranked.length) : 0
  const forces = ranked.filter((v) => v >= 80).length
  const radarValues = Object.fromEntries(METRICS.map((m) => [m.key, rows.find((r) => r.key === m.key)?.percentile ?? null])) as Record<MetricKey, number | null>
  const radarSeries: RadarSeries[] = [{ id: `p${player.id}`, name: player.name, color: '#22c55e', values: radarValues }]

  return (
    <section id="perf" aria-labelledby="perf-title" className="relative isolate overflow-hidden rounded-[1.75rem] bg-mist">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <span className="sh-mown absolute -inset-[30%] opacity-60" />
        <span className="absolute -left-40 -top-48 h-[30rem] w-[30rem] rounded-full bg-blue/20 blur-[120px]" />
        <span className="absolute -bottom-56 -right-32 h-[30rem] w-[30rem] rounded-full bg-accent/20 blur-[120px]" />
      </span>

      <div className="p-5 sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <h2 id="perf-title" className="max-w-[34rem] text-[clamp(1.9rem,3.4vw,2.9rem)] font-black leading-[0.92] tracking-[-0.045em]">
            {strong.length ? <>Au-dessus du lot{'\u00A0:'}{'\u00A0'}<span className="text-accent">{strong.join(' et ')}</span></> : 'Performance'}
          </h2>
          <div className="flex flex-wrap items-center gap-2" aria-label="Actions de la section">
            {player.subPosition && !group.broadened && (
              <Link to={`/players?role=${encodeURIComponent(player.subPosition)}`} className="rounded-full bg-bg px-3 py-1.5 text-note font-semibold transition-colors hover:bg-raised">Voir les joueurs comparés</Link>
            )}
            <Link to={`/comparer?ids=${player.id}`} className="rounded-full bg-bg px-3 py-1.5 text-note font-semibold transition-colors hover:bg-raised">Comparer avec un autre joueur</Link>
          </div>
        </div>
        <p className="mt-3 max-w-[70ch] text-note text-muted">
          Par 90 minutes{season && `, saison ${seasonLabel(season)}`}. Comparé à {plural(group.peers.length, 'joueur')} {group.scope}.
          {group.broadened && ` Moins de ${MIN_PEERS} joueurs ont exactement son poste, la comparaison est élargie.`}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <label className="flex items-center gap-2 text-note text-muted">Minimum de minutes
            <select className="sh-input !h-9 !w-auto !rounded-full !text-note" value={minMinutes} onChange={(e) => setMinMinutes(Number(e.target.value))}>
              {[DEFAULT_MIN_MINUTES, 900, 1800, 2700].map((m) => <option key={m} value={m}>{m.toLocaleString('fr-FR')} min</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2" aria-label="Légende">
            <span className="inline-flex items-center gap-2 rounded-full bg-bg/60 px-3 py-1 text-note font-semibold"><span className="h-4 w-[5px] bg-accent" aria-hidden="true" />{player.name}</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-bg/60 px-3 py-1 text-note font-semibold"><span className="h-4 w-px bg-blue/60 shadow-[3px_0_0_rgb(var(--sh-blue)/0.4),6px_0_0_rgb(var(--sh-blue)/0.4)]" aria-hidden="true" /><span className="ml-1.5">Joueurs comparés</span></span>
            <span className="inline-flex items-center gap-2 rounded-full bg-bg/60 px-3 py-1 text-note font-semibold"><span className="h-4 border-l-2 border-dashed border-fg" aria-hidden="true" />Médiane</span>
          </div>
        </div>

        <div className="mt-6 grid gap-7 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-center xl:gap-10">
          <ul className="grid gap-1">{rows.map((r) => <PeerStrip key={r.key} metricKey={r.key} label={r.label} value={r.value} values={r.values} percentile={r.percentile} />)}</ul>
          <figure className="rounded-panel bg-bg/60 p-3 ring-1 ring-line/20">
            <MetricRadar series={radarSeries} metrics={METRICS} height={330} narrow ariaLabel={`Radar des percentiles de ${player.name}`} />
            <figcaption className="px-2 pb-1 text-center text-note text-muted">Percentiles parmi les pairs sélectionnés</figcaption>
          </figure>
        </div>

        <div className="mt-8 grid grid-cols-3 gap-4 border-t border-line/20 pt-6 sm:gap-10" aria-label="Résumé de la performance">
          <Summary value={top ?? 0} label={top === null ? 'pas de comparaison' : 'meilleur rang'} note={`devant ${top ?? 0} % des joueurs comparés`} tone="text-accent" />
          <Summary value={average} label="rang moyen" note={`sur les ${rows.length} statistiques`} tone="text-fg" />
          <Summary value={forces} label={forces > 1 ? 'forces' : 'force'} note="devant au moins 80 % des pairs" tone={forces > 0 ? 'text-up' : 'text-fg'} />
        </div>

        <p className="mt-6 max-w-[70ch] text-note text-muted">Ces chiffres décrivent ce que le joueur produit avec le ballon. Ils ne disent rien du système de jeu ni des déplacements sans ballon : à vérifier en vidéo ou dans un rapport.</p>
      </div>
    </section>
  )
}

/** One headline number of the performance panel, counted up like the rest of the site. */
function Summary({ value, label, note, tone }: { value: number; label: string; note: string; tone: string }) {
  return (
    <div className="min-w-0">
      <span className={cx('block font-display text-3xl font-black leading-none tracking-[-0.03em] [font-stretch:72%] sm:text-5xl', tone)}>
        <CountUp value={value} format={(n) => String(Math.round(n))} />
      </span>
      <span className="mt-1.5 block text-note font-semibold leading-tight text-fg sm:text-body">{label}</span>
      <span className="mt-0.5 hidden text-note leading-snug text-muted sm:block">{note}</span>
    </div>
  )
}

function Value({ player }: { player: Player }) {
  const signal = player.signal === 'UNDERVALUED' ? <Tag tone="up">Sous-évalué</Tag> : player.signal === 'OVERVALUED' ? <Tag tone="down">Surévalué</Tag> : null
  return (
    <Section id="valeur" title="Valeur" actions={signal}>
      <StatRow className="sm:!gap-x-8" items={[
        player.marketValue == null && player.estimatedValue ? { label: 'Estimation FotMob', value: money(player.estimatedValue) } : { label: 'Marché', value: money(player.marketValue) },
        { label: 'Notre estimation', value: valueRange(player.fairValue) },
      ]} />
      <p className="mt-3 text-note text-muted">
        {player.marketValue == null
          ? player.estimatedValue
            ? 'Il est arrivé avec la saison en cours : nous n’avons pas sa valeur Transfermarkt. Celle-ci vient de FotMob, qui la calcule autrement.'
            : 'Ce joueur est arrivé avec la saison en cours : sa valeur marchande n’est pas dans la base.'
          : player.fairValue == null
          ? 'Pas d’estimation pour ce joueur : le service de prédiction n’a rien renvoyé.'
          : `Notre modèle estime ${money(player.fairValue)}, avec une grande marge d’erreur : il ignore le salaire, les blessures et la concurrence entre clubs. Nous ne disons « sous-évalué » ou « surévalué » que hors de cette fourchette. Valeur de marché du 30 juin 2025.`}
      </p>
    </Section>
  )
}

/** Shortlist and alert context, only when the player is followed. */
function Following({ player }: { player: Player }) {
  const item = useShortlist((s) => s.items.find((i) => i.playerId === player.id))
  const alerts = useShortlist((s) => s.alerts)
  if (!item) return null
  const mine = alerts.filter((a) => a.playerId === player.id)
  return (
    <Section id="suivi" title="Dans votre shortlist" actions={<Link className="sh-link text-note" to="/shortlist">Régler l’alerte</Link>}>
      <p className="text-muted">
        Depuis le {day(item.followedAt)}. Valeur depuis l’ajout : <Delta pct={item.valueChangePct} />. Alerte à partir de {item.valueThresholdPct} %.
      </p>
      {mine.length > 0 && <p className="mt-2 text-note text-muted">{plural(mine.length, 'alerte reçue', 'alertes reçues')}, la dernière le {day(mine[0].createdAt)}.</p>}
    </Section>
  )
}

function Reports({ player }: { player: Player }) {
  const [reports, setReports] = useState<ReportSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    listReports().then((p) => live && setReports(p.content.filter((r) => r.playerId === player.id))).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [player.id])

  return (
    <Section id="rapports" title="Rapports" actions={<span className="flex items-center gap-4"><Link className="sh-link text-note" to={`/copilot?ecrire=1&player=${player.id}&modele=analyse`}>Préparer une analyse</Link><Link className="sh-link text-note" to={`/copilot?ecrire=1&player=${player.id}`}>Écrire</Link></span>}>
      {failed ? <p className="text-note text-down">Les rapports n’ont pas pu être chargés.</p>
        : !reports ? <LoadingRows rows={2} label="Chargement des rapports" />
          : reports.length === 0 ? <p className="text-muted">Personne n’a encore écrit sur ce joueur.</p> : (
            <ul className="divide-y divide-line/20">
              {reports.map((r) => (
                <li key={r.id}>
                  <Link to={`/copilot?rapport=${r.id}`} className="block rounded px-1 py-2.5 hover:bg-mist">
                    <span className="block font-semibold">{r.title}</span><span className="text-note text-muted">{day(r.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
    </Section>
  )
}
