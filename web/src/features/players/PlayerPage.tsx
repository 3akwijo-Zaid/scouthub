import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { listReports, type ReportSummary } from '@/features/copilot/api'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { useShortlist } from '@/features/shortlist/store'
import { toApiError } from '@/lib/api'
import { day, inline, leagueLabel, money, num, plural, roleLabel } from '@/lib/format'
import { remember } from '@/lib/recent'
import {
  Button, ButtonLink, Crest, Delta, EmptyState, Facts, Icon,
  LoadingRows, PageHeader, Pitch, PlayerPhoto, Section, Shirt, spot,
  StatRow, Tag,
} from '@/ui'
import { getPlayer, type Player } from './api'
import { PeerStrip } from './components/PeerStrip'
import { spotFor } from './roles'
import { DEFAULT_MIN_MINUTES, METRICS, MIN_PEERS, SEASON_LABEL, ageOf, isGoalkeeper, metricValues, percentile, selectPeers, valueGap } from './stats'
import { usePlayers } from './store'

const FEET: Record<string, string> = { right: 'Droit', left: 'Gauche', both: 'Les deux' }

/** One player: who he is, how he compares, what he is worth, and where to go next. */
export function PlayerPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { players, status, load, results, resultsPath } = usePlayers()
  const [fetched, setFetched] = useState<Player | null>(null)
  const [error, setError] = useState('')

  useEffect(() => load(), [load])

  // the list may still be loading: ask for this player alone so the page shows at once
  useEffect(() => {
    let live = true
    setFetched(null)
    setError('')
    getPlayer(id).then((p) => live && setFetched(p)).catch((e) => live && setError(toApiError(e).message))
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
  const role = roleLabel(player.subPosition ?? player.position)
  const place = spotFor(player.subPosition) ?? spotFor({ Goalkeeper: 'Goalkeeper', Defender: 'Centre-Back', Midfield: 'Central Midfield', Attack: 'Centre-Forward' }[player.position ?? ''])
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

      <header className="grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div>
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-7">
            <div className="shrink-0">
              <PlayerPhoto id={player.id} name={player.name} size="xl" />
              <PhotoCredit id={player.id} />
            </div>
            <div className="min-w-0 sm:pt-1">
              <h1 className="text-[2rem] leading-[1.05] sm:text-[2.75rem]">{player.name}</h1>
              <p className="mt-2 text-lg text-muted">
                {role || 'Poste non renseigné'}
                {player.club && <>, <Crest playerId={player.id} className="h-6 w-6" /> {player.league
                  ? <Link className="sh-link" to={`/dashboards?league=${encodeURIComponent(player.league)}&clubName=${encodeURIComponent(player.club)}`}>{player.club}</Link>
                  : player.club}</>}
                {player.league && ` (${leagueLabel(player.league)})`}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <ShortlistButton player={player} />
                {!isGoalkeeper(player) && <ButtonLink variant="secondary" to={`/twins?player=${player.id}`}>Trouver des joueurs similaires</ButtonLink>}
                {!isGoalkeeper(player) && <ButtonLink variant="ghost" to={`/galaxy?player=${player.id}`}>Voir sur la carte</ButtonLink>}
              </div>
            </div>
          </div>
          <Facts className="mt-8 max-w-2xl" items={[
            { label: 'Âge', value: age === null ? null : `${age} ans` },
            { label: 'Minutes jouées', value: player.minutes == null ? null : num(player.minutes) },
            { label: 'Fin de contrat', value: player.contractExpiration ? day(player.contractExpiration) : null },
            { label: 'Nationalité', value: player.nationality },
            { label: 'Pied fort', value: player.foot ? FEET[player.foot.toLowerCase()] ?? player.foot : null },
            { label: 'Taille', value: player.heightCm ? `${player.heightCm} cm` : null },
          ]} />
        </div>
        {place && (
          <Pitch className="hidden w-full max-w-md self-start sm:block">
            <span className="absolute -translate-x-1/2 -translate-y-1/2" style={spot(place.x, place.y)}>
              <Shirt kit="pitch" className="h-11 w-12" />
            </span>
          </Pitch>
        )}
      </header>

      <div className="mt-12 grid gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Performance player={player} players={players} ready={status === 'ready'} />
        <div className="grid content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
          <Value player={player} />
          <Following player={player} />
          <Reports player={player} />
        </div>
      </div>
    </>
  )
}

/** Author and licence are on the photo's page: the licences ask for this link. Hidden when there is no photo. */
function PhotoCredit({ id }: { id: number }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    let live = true
    setShown(false)
    const probe = new Image()
    probe.referrerPolicy = 'no-referrer'
    probe.onload = () => live && setShown(true)
    probe.src = `/api/media/players/${id}?large=true`
    return () => { live = false }
  }, [id])
  if (!shown) return null
  return <a href={`/api/media/players/${id}/credit`} target="_blank" rel="noreferrer" className="sh-link mt-1.5 inline-block text-note">Photo : Wikimedia Commons</a>
}

function Performance({ player, players, ready }: { player: Player; players: Player[]; ready: boolean }) {
  const group = useMemo(() => selectPeers(player, players), [player, players])
  const rows = useMemo(() => METRICS.flatMap((m) => {
    const value = player[m.key]
    if (typeof value !== 'number' || !Number.isFinite(value)) return []
    const values = metricValues(group.peers, m.key)
    return [{ ...m, value, values, percentile: percentile(value, values) }]
  }), [player, group])

  if (isGoalkeeper(player)) {
    return (
      <Section id="perf" title="Performance">
        <p className="text-muted">Les statistiques de gardien (arrêts, buts évités, sorties) ne sont pas dans la base. Pour juger ce joueur, appuyez-vous sur les rapports.</p>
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

  return (
    <Section id="perf" title={strong.length ? `Au-dessus du lot : ${strong.join(' et ')}` : 'Performance'}
      actions={player.subPosition && !group.broadened && <Link className="sh-link text-note" to={`/players?role=${encodeURIComponent(player.subPosition)}`}>Voir les joueurs comparés</Link>}
      note={<>
        Par 90 minutes, saison {SEASON_LABEL}. Comparé à {plural(group.peers.length, 'joueur')} {group.scope}, avec au moins {DEFAULT_MIN_MINUTES} minutes.
        {group.broadened && ` Moins de ${MIN_PEERS} joueurs ont exactement son poste, la comparaison est élargie.`}
      </>}>
      <ul className="divide-y divide-line/15">{rows.map((r) => <PeerStrip key={r.key} label={r.label} value={r.value} values={r.values} percentile={r.percentile} />)}</ul>
      <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-note text-muted">
        <span className="inline-flex items-center gap-2"><span className="h-4 w-[5px] bg-accent" aria-hidden="true" />{player.name}</span>
        <span className="inline-flex items-center gap-2"><span className="h-4 w-px bg-blue/60 shadow-[3px_0_0_rgb(var(--sh-blue)/0.4),6px_0_0_rgb(var(--sh-blue)/0.4)]" aria-hidden="true" /><span className="ml-1.5">Joueurs comparés</span></span>
        <span className="inline-flex items-center gap-2"><span className="h-4 border-l-2 border-dashed border-fg" aria-hidden="true" />Médiane</span>
      </p>
      <p className="mt-3 max-w-[70ch] text-note text-muted">Ces chiffres décrivent ce que le joueur produit avec le ballon. Ils ne disent rien du système de jeu ni des déplacements sans ballon : à vérifier en vidéo ou dans un rapport.</p>
    </Section>
  )
}

function Value({ player }: { player: Player }) {
  const gap = valueGap(player)
  const signal = player.signal === 'UNDERVALUED' ? <Tag tone="up">Sous-évalué</Tag> : player.signal === 'OVERVALUED' ? <Tag tone="down">Surévalué</Tag> : null
  return (
    <Section id="valeur" title="Valeur" actions={signal}>
      <StatRow className="sm:!gap-x-8" items={[
        { label: 'Marché', value: money(player.marketValue) },
        { label: 'Juste valeur', value: money(player.fairValue), note: gap !== null && <Delta pct={gap} /> },
      ]} />
      <p className="mt-3 text-note text-muted">
        {player.fairValue == null
          ? 'Pas d’estimation pour ce joueur : le service de prédiction n’a rien renvoyé.'
          : 'La juste valeur est une estimation de notre modèle, à comparer au prix demandé. Salaire et indemnités ne sont pas compris.'}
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
    <Section id="rapports" title="Rapports" actions={<Link className="sh-link text-note" to={`/copilot?ecrire=1&player=${player.id}`}>Écrire un rapport</Link>}>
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
