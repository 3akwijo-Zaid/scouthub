import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toApiError } from '@/lib/api'
import { Alert, Button, Spinner, cx } from '@/ui'
import { allPlayers, type Player, type ValueSignal } from './api'

const SEASON_LABEL = '2024–25'
// Snapshot season ends 30 June 2025; ages are shown at that date rather than "today".
const SEASON_END = new Date('2025-06-30T00:00:00Z')
const MIN_PEERS = 8
const DEFAULT_MIN_MINUTES = 450
const MAX_TABLE_ROWS = 100
const PIN_KEY = 'scouthub.player-shortlist.v1'

const METRICS = [
  { key: 'goalsP90', label: 'Buts / 90', group: 'Menace' },
  { key: 'xgP90', label: 'xG / 90', group: 'Menace' },
  { key: 'assistsP90', label: 'Passes décisives / 90', group: 'Création' },
  { key: 'progPassesP90', label: 'Passes progressives / 90', group: 'Progression' },
  { key: 'progCarriesP90', label: 'Conduites progressives / 90', group: 'Progression' },
  { key: 'dribblesP90', label: 'Dribbles réussis / 90', group: 'Duel' },
  { key: 'tacklesP90', label: 'Tacles / 90', group: 'Défense' },
  { key: 'interceptionsP90', label: 'Interceptions / 90', group: 'Défense' },
] as const
type MetricKey = (typeof METRICS)[number]['key']
type DossierTab = 'overview' | 'performance' | 'valuation' | 'development'

const TABS: { value: DossierTab; label: string }[] = [
  { value: 'overview', label: 'Aperçu' },
  { value: 'performance', label: 'Performance' },
  { value: 'valuation', label: 'Valorisation' },
  { value: 'development', label: 'Évolution' },
]

const ROLE_LABELS: Record<string, string> = {
  Goalkeeper: 'Gardien',
  Defender: 'Défenseur',
  Midfield: 'Milieu',
  Attack: 'Attaque',
  'Centre-Back': 'Défenseur central',
  'Left-Back': 'Latéral gauche',
  'Right-Back': 'Latéral droit',
  'Defensive Midfield': 'Milieu défensif',
  'Central Midfield': 'Milieu central',
  'Attacking Midfield': 'Milieu offensif',
  'Left Midfield': 'Milieu gauche',
  'Right Midfield': 'Milieu droit',
  'Left Winger': 'Ailier gauche',
  'Right Winger': 'Ailier droit',
  'Centre-Forward': 'Avant-centre',
  'Second Striker': 'Second attaquant',
  Forward: 'Attaquant',
}

const LEAGUE_LABELS: Record<string, string> = {
  FR1: 'Ligue 1',
  ES1: 'LaLiga',
  GB1: 'Premier League',
  IT1: 'Serie A',
  L1: 'Bundesliga',
  PO1: 'Liga Portugal',
  NL1: 'Eredivisie',
  BE1: 'Pro League',
  TR1: 'Süper Lig',
}

const FOOT_LABELS: Record<string, string> = {
  right: 'Droit',
  left: 'Gauche',
  both: 'Les deux',
  Right: 'Droit',
  Left: 'Gauche',
  Both: 'Les deux',
}

const SIGNAL_META: Record<ValueSignal, { label: string; className: string }> = {
  UNDERVALUED: { label: 'Sous-évalué', className: 'border-accent/40 bg-accent/10 text-accent' },
  OVERVALUED: { label: 'Sur-évalué', className: 'border-danger/40 bg-danger/10 text-danger' },
  FAIR: { label: 'À sa juste valeur', className: 'border-line/25 bg-raised/40 text-muted' },
}

const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const deltaFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const compactNumber = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** Compact amount for table cells so all columns stay readable; the dossier shows the exact amount. */
function compactMoney(value: number): string {
  if (value >= 1_000_000) return `${compactNumber.format(value / 1_000_000)} M€`
  if (value >= 1_000) return `${compactNumber.format(value / 1_000)} k€`
  return `${compactNumber.format(value)} €`
}

function roleLabel(value?: string | null): string {
  if (!value) return ''
  return ROLE_LABELS[value] ?? value
}

function leagueLabel(value?: string | null): string {
  if (!value) return ''
  return LEAGUE_LABELS[value.toUpperCase()] ?? value
}

function footLabel(value?: string | null): string {
  if (!value) return ''
  return FOOT_LABELS[value] ?? value
}

function searchable(value: string): string {
  return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function ageAtSeasonEnd(birthDate?: string | null): number | null {
  if (!birthDate) return null
  const birth = new Date(`${birthDate}T00:00:00Z`)
  if (Number.isNaN(birth.getTime())) return null
  let age = SEASON_END.getUTCFullYear() - birth.getUTCFullYear()
  if (
    SEASON_END.getUTCMonth() < birth.getUTCMonth()
    || (SEASON_END.getUTCMonth() === birth.getUTCMonth() && SEASON_END.getUTCDate() < birth.getUTCDate())
  ) age--
  return age
}

function readPins(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is number => Number.isInteger(id)) : []
  } catch {
    return []
  }
}

function writePins(pins: number[]) {
  try {
    localStorage.setItem(PIN_KEY, JSON.stringify(pins))
  } catch {
    // storage blocked (private mode): pins still work for the current tab
  }
}

function percentile(value: number, peers: Player[], key: MetricKey): number | null {
  const values = peers
    .map((player) => player[key])
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
  if (values.length < MIN_PEERS) return null
  const below = values.filter((n) => n < value).length
  const tied = values.filter((n) => n === value).length
  return Math.round(((below + (tied + 1) / 2) / (values.length + 1)) * 100)
}

function dateLabel(date?: string | null, style: 'short' | 'long' = 'short'): string {
  if (!date) return 'Non renseigné'
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return 'Non renseigné'
  return parsed.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function loadErrorMessage(error: unknown): string {
  const { status, message } = toApiError(error)
  if (status === null) return 'Impossible de charger les joueurs : le serveur est injoignable.'
  return message === 'Une erreur inattendue est survenue.' ? 'Impossible de charger les joueurs.' : message
}

interface PeerGroup {
  peers: Player[]
  scope: string
  broadened: boolean
}

function selectPeers(current: Player, players: Player[], minimumMinutes: number, league: string): PeerGroup {
  const base = players.filter((player) =>
    player.id !== current.id
    && (player.minutes ?? 0) >= minimumMinutes
    && (!league || player.league === league),
  )
  const role = roleLabel(current.subPosition)
  const position = roleLabel(current.position)
  const scopeSuffix = league ? ` dans ${leagueLabel(league)}` : ''

  let sameRole: Player[] = []
  if (current.subPosition) {
    sameRole = base.filter((player) => player.subPosition === current.subPosition)
    if (sameRole.length >= MIN_PEERS) return { peers: sameRole, scope: `rôle ${role}${scopeSuffix}`, broadened: false }
  }
  let samePosition: Player[] = []
  if (current.position) {
    samePosition = base.filter((player) => player.position === current.position)
    if (samePosition.length >= MIN_PEERS) {
      return { peers: samePosition, scope: `poste ${position}${scopeSuffix}`, broadened: Boolean(current.subPosition) }
    }
  }
  if (current.position && current.subPosition) {
    const related = base.filter((player) =>
      player.position === current.position || player.subPosition === current.subPosition,
    )
    return { peers: related, scope: `postes ou rôles proches${scopeSuffix}`, broadened: true }
  }
  if (current.subPosition) return { peers: sameRole, scope: `rôle ${role}${scopeSuffix}`, broadened: false }
  if (current.position) return { peers: samePosition, scope: `poste ${position}${scopeSuffix}`, broadened: false }
  return { peers: base, scope: `cohorte filtrée${scopeSuffix}`, broadened: false }
}

export function PlayersPage() {
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('')
  const [maximumAge, setMaximumAge] = useState('')
  const [league, setLeague] = useState('')
  const [minimumMinutes, setMinimumMinutes] = useState(DEFAULT_MIN_MINUTES)
  const [selected, setSelected] = useState<number | null>(null)
  const [pins, setPins] = useState<number[]>(readPins)
  const [pinsOnly, setPinsOnly] = useState(false)
  const [tab, setTab] = useState<DossierTab>('overview')
  const dossierRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    allPlayers(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setPlayers(data)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reloadKey])

  useEffect(() => { writePins(pins) }, [pins])

  const mainPositions = useMemo(() => {
    const values = new Set(
      players.map((player) => player.position).filter((v): v is string => typeof v === 'string' && v.length > 0),
    )
    return [...values].sort((a, b) => roleLabel(a).localeCompare(roleLabel(b), 'fr'))
  }, [players])

  const subPositions = useMemo(() => {
    const main = new Set(mainPositions)
    const values = new Set(
      players
        .map((player) => player.subPosition)
        .filter((v): v is string => typeof v === 'string' && v.length > 0 && !main.has(v)),
    )
    return [...values].sort((a, b) => roleLabel(a).localeCompare(roleLabel(b), 'fr'))
  }, [players, mainPositions])

  const leagues = useMemo(() => {
    const values = new Set(
      players.map((player) => player.league).filter((v): v is string => typeof v === 'string' && v.length > 0),
    )
    return [...values].sort((a, b) => leagueLabel(a).localeCompare(leagueLabel(b), 'fr'))
  }, [players])

  const filtered = useMemo(() => {
    const q = searchable(query.trim())
    const maxAge = maximumAge ? Number(maximumAge) : null
    return players
      .filter((player) => {
        if (q) {
          const haystack = searchable([
            player.name,
            player.club,
            player.position,
            player.subPosition,
            player.league,
            player.nationality,
            roleLabel(player.position),
            roleLabel(player.subPosition),
            player.league ? leagueLabel(player.league) : '',
          ].filter(Boolean).join(' '))
          if (!haystack.includes(q)) return false
        }
        if (position && player.position !== position && player.subPosition !== position) return false
        if (league && player.league !== league) return false
        if ((player.minutes ?? 0) < minimumMinutes) return false
        if (maxAge !== null) {
          const age = ageAtSeasonEnd(player.birthDate)
          if (age === null || age > maxAge) return false
        }
        if (pinsOnly && !pins.includes(player.id)) return false
        return true
      })
      .sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1) || a.name.localeCompare(b.name, 'fr'))
  }, [players, query, position, league, minimumMinutes, maximumAge, pinsOnly, pins])

  const current = filtered.find((player) => player.id === selected) ?? filtered[0] ?? null

  const peerGroup = useMemo(() => {
    if (!current) return { peers: [] as Player[], scope: '', broadened: false }
    return selectPeers(current, players, minimumMinutes, league)
  }, [current, players, minimumMinutes, league])

  const isGoalkeeper = Boolean(current && /(goalkeeper|gardien)/i.test(`${current.position ?? ''} ${current.subPosition ?? ''}`))
  const metrics = current && !isGoalkeeper
    ? METRICS.flatMap((metric) => {
      const value = current[metric.key]
      if (typeof value !== 'number' || !Number.isFinite(value)) return []
      return [{ ...metric, value, percentile: percentile(value, peerGroup.peers, metric.key) }]
    })
    : []

  const hasActiveFilters = Boolean(
    query.trim()
    || position
    || league
    || maximumAge
    || minimumMinutes !== DEFAULT_MIN_MINUTES
    || pinsOnly,
  )

  function resetFilters() {
    setQuery('')
    setPosition('')
    setLeague('')
    setMaximumAge('')
    setMinimumMinutes(DEFAULT_MIN_MINUTES)
    setPinsOnly(false)
  }

  function togglePin(id: number) {
    setPins((old) => (old.includes(id) ? old.filter((value) => value !== id) : [...old, id]))
  }

  function selectPlayer(id: number) {
    setSelected(id)
    // Below the side-by-side breakpoint the dossier sits underneath the table: bring it into view.
    if (window.matchMedia('(max-width: 1759px)').matches) {
      requestAnimationFrame(() => dossierRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sh-label">Espace recrutement · cohorte {SEASON_LABEL}</p>
          <h1 className="mt-1 text-4xl font-bold sm:text-5xl">Explorer les profils</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">
            Partez d’un besoin, filtrez une population comparable, puis examinez les valeurs observées et leur contexte.
            Les percentiles décrivent une statistique précise ; ils ne notent pas la qualité globale d’un joueur.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <span className="rounded-lg border border-line/15 bg-surface px-3 py-2">Saison {SEASON_LABEL}</span>
          <span aria-live="polite">
            {loading
              ? 'Chargement…'
              : error
                ? '—'
                : `${filtered.length.toLocaleString('fr-FR')} résultat${filtered.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </header>

      <section
        className="grid gap-3 rounded-xl border border-line/15 bg-surface p-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.15fr_.95fr_1fr_auto]"
        aria-label="Construire une population de comparaison"
      >
        <label className="text-xs text-muted">
          Nom, club ou rôle
          <input
            className="sh-input mt-1"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ex. Hakimi, Paris, latéral droit"
            type="search"
          />
        </label>
        <label className="text-xs text-muted">
          Poste ou rôle
          <select className="sh-input mt-1" value={position} onChange={(event) => setPosition(event.target.value)}>
            <option value="">Tous</option>
            {mainPositions.length > 0 && (
              <optgroup label="Postes">
                {mainPositions.map((value) => <option key={`position-${value}`} value={value}>{roleLabel(value)}</option>)}
              </optgroup>
            )}
            {subPositions.length > 0 && (
              <optgroup label="Rôles détaillés">
                {subPositions.map((value) => <option key={`sub-${value}`} value={value}>{roleLabel(value)}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        <label className="text-xs text-muted">
          Championnat
          <select className="sh-input mt-1" value={league} onChange={(event) => setLeague(event.target.value)}>
            <option value="">Tous les championnats</option>
            {leagues.map((value) => <option key={value} value={value}>{leagueLabel(value)}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">
          Âge maximal · fin {SEASON_LABEL}
          <select className="sh-input mt-1" value={maximumAge} onChange={(event) => setMaximumAge(event.target.value)}>
            <option value="">Tous les âges</option>
            <option value="19">≤ 19 ans</option>
            <option value="21">≤ 21 ans</option>
            <option value="23">≤ 23 ans</option>
            <option value="25">≤ 25 ans</option>
          </select>
        </label>
        <label className="text-xs text-muted">
          Exposition minimale <span className="font-semibold text-fg">{minimumMinutes.toLocaleString('fr-FR')} min</span>
          <input
            className="mt-3 w-full accent-accent"
            type="range"
            min="0"
            max="1800"
            step="90"
            value={minimumMinutes}
            aria-valuetext={`${minimumMinutes} minutes minimum`}
            onChange={(event) => setMinimumMinutes(Number(event.target.value))}
          />
        </label>
        <button
          type="button"
          aria-pressed={pinsOnly}
          onClick={() => setPinsOnly((value) => !value)}
          className={cx(
            'self-end rounded-lg border px-3 py-2 text-sm',
            pinsOnly ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line/15 text-muted hover:text-fg',
          )}
        >
          Épinglés · {pins.length}
        </button>
      </section>

      {loading && (
        <div className="sh-card grid min-h-[240px] place-items-center text-muted" role="status">
          <div className="flex items-center gap-3">
            <Spinner />
            <span>Chargement des joueurs…</span>
          </div>
        </div>
      )}

      {error && (
        <Alert tone="danger" className="flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
            Réessayer
          </Button>
        </Alert>
      )}

      {!loading && !error && players.length === 0 && (
        <section className="sh-card p-7">
          <h2 className="text-2xl font-semibold">Aucune donnée joueur importée</h2>
          <p className="mt-2 max-w-xl text-muted">
            La recherche et les comparaisons apparaîtront après l’import des exports joueurs validés. Les données
            player-season de préparation restent séparées tant que leur contrat n’est pas intégré.
          </p>
          <Link className="sh-link mt-4 inline-block" to="/datasets">Voir les datasets →</Link>
        </section>
      )}

      {!loading && !error && players.length > 0 && (
        <div className="grid items-start gap-4 3xl:grid-cols-[minmax(0,1.5fr)_minmax(380px,.75fr)]">
          <section className="sh-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/10 px-5 py-4">
              <div>
                <h2 className="text-xl font-semibold">Résultats comparables</h2>
                <p className="mt-1 text-xs text-muted">Triés par exposition · épinglez les profils à revoir.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {hasActiveFilters && (
                  <button type="button" onClick={resetFilters} className="text-xs font-medium text-accent hover:underline">
                    Réinitialiser les filtres
                  </button>
                )}
                <span className="rounded-full bg-raised px-3 py-1 text-xs text-muted">
                  {filtered.length.toLocaleString('fr-FR')} joueur{filtered.length === 1 ? '' : 's'} sur {players.length.toLocaleString('fr-FR')}
                </span>
              </div>
            </div>
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">
                Aucun profil ne correspond. Élargissez les filtres ou retirez le filtre des épinglés.
              </p>
            ) : (
              <>
                <div className="relative overflow-auto">
                  <table className="w-full min-w-[760px] text-left text-sm" aria-label="Joueurs comparables">
                    <thead className="bg-surface text-xs text-muted">
                      <tr>
                        <th className="px-4 py-3">Joueur</th>
                        <th className="px-3 py-3">Rôle</th>
                        <th className="px-3 py-3">Club · championnat</th>
                        <th className="px-3 py-3 text-right">Minutes</th>
                        <th className="px-3 py-3 text-right">Valeur marché</th>
                        <th className="px-3 py-3 text-right">Juste valeur</th>
                        <th className="px-3 py-3">Signal</th>
                        <th className="w-12 px-3 py-3"><span className="sr-only">Épingler</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(0, MAX_TABLE_ROWS).map((player) => {
                        const age = ageAtSeasonEnd(player.birthDate)
                        return (
                          <tr
                            key={player.id}
                            onClick={() => selectPlayer(player.id)}
                            onKeyDown={(event) => {
                              if (event.target !== event.currentTarget) return
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                selectPlayer(player.id)
                              }
                            }}
                            tabIndex={0}
                            className={cx(
                              'cursor-pointer border-t border-line/10 hover:bg-raised/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                              player.id === current?.id && 'bg-raised/70',
                            )}
                          >
                            <td className="px-4 py-3 font-medium">
                              {player.name}
                              <span className="ml-2 text-xs font-normal text-muted">{age === null ? '—' : `${age} ans`}</span>
                            </td>
                            <td className="px-3 py-3 text-muted">{roleLabel(player.subPosition ?? player.position) || '—'}</td>
                            <td className="px-3 py-3">
                              <span className="block">{player.club ?? 'Club inconnu'}</span>
                              <span className="text-xs text-muted">{player.league ? leagueLabel(player.league) : 'Championnat inconnu'}</span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                              {player.minutes?.toLocaleString('fr-FR') ?? '—'}
                            </td>
                            <td
                              className="whitespace-nowrap px-3 py-3 text-right tabular-nums"
                              title={typeof player.marketValue === 'number' ? money.format(player.marketValue) : undefined}
                            >
                              {typeof player.marketValue === 'number' ? compactMoney(player.marketValue) : '—'}
                            </td>
                            <td
                              className="whitespace-nowrap px-3 py-3 text-right tabular-nums"
                              title={typeof player.fairValue === 'number' ? money.format(player.fairValue) : undefined}
                            >
                              {typeof player.fairValue === 'number' ? compactMoney(player.fairValue) : '—'}
                            </td>
                            <td className="px-3 py-3"><SignalBadge signal={player.signal} /></td>
                            <td className="px-3 py-3 text-right">
                              <button
                                type="button"
                                aria-label={`${pins.includes(player.id) ? 'Retirer' : 'Épingler'} ${player.name}`}
                                aria-pressed={pins.includes(player.id)}
                                title={pins.includes(player.id) ? 'Retirer de la shortlist' : 'Épingler dans la shortlist'}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  togglePin(player.id)
                                }}
                                className={cx(
                                  'rounded px-2 py-1 text-base leading-none',
                                  pins.includes(player.id) ? 'text-accent' : 'text-muted hover:text-fg',
                                )}
                              >
                                {pins.includes(player.id) ? '★' : '☆'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                {filtered.length > MAX_TABLE_ROWS && (
                  <p className="px-4 py-3 text-xs text-muted">
                    {MAX_TABLE_ROWS} premiers résultats affichés sur {filtered.length.toLocaleString('fr-FR')}. Ajoutez des
                    filtres pour réduire la liste.
                  </p>
                )}
              </>
            )}
          </section>

          {current && (
            <aside
              ref={dossierRef}
              className="sh-card scroll-mt-4 overflow-hidden"
              aria-label={`Dossier de ${current.name}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
                <div className="min-w-0">
                  <p className="sh-label">Dossier joueur · snapshot {SEASON_LABEL}</p>
                  <h2 className="mt-1 break-words text-3xl font-bold">{current.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {roleLabel(current.subPosition ?? current.position) || 'Rôle non renseigné'}
                    {' · '}{current.club ?? 'club inconnu'}
                    {' · '}{current.league ? leagueLabel(current.league) : 'championnat inconnu'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={pins.includes(current.id)}
                  onClick={() => togglePin(current.id)}
                  className={cx(
                    'rounded-lg border px-3 py-2 text-sm',
                    pins.includes(current.id)
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-line/20 hover:bg-raised',
                  )}
                >
                  {pins.includes(current.id) ? '★ Épinglé' : '☆ Épingler'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1 border-y border-line/10 px-4" role="tablist" aria-label="Sections du dossier">
                {TABS.map(({ value, label }, index) => (
                  <button
                    key={value}
                    id={`player-tab-${value}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    aria-controls="player-tabpanel"
                    tabIndex={tab === value ? 0 : -1}
                    onClick={() => setTab(value)}
                    onKeyDown={(event) => handleTabKey(event, index)}
                    className={cx(
                      'shrink-0 border-b-2 px-3 py-3 text-xs font-medium',
                      tab === value ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div
                id="player-tabpanel"
                role="tabpanel"
                aria-labelledby={`player-tab-${tab}`}
                className="space-y-4 p-5"
              >
                <DossierPanel
                  tab={tab}
                  player={current}
                  peers={peerGroup}
                  metrics={metrics}
                  minimumMinutes={minimumMinutes}
                  league={league}
                  isGoalkeeper={isGoalkeeper}
                />
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  )

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = TABS.length - 1
    const next = TABS[nextIndex].value
    setTab(next)
    document.getElementById(`player-tab-${next}`)?.focus()
  }
}

interface DossierPanelProps {
  tab: DossierTab
  player: Player
  peers: PeerGroup
  metrics: Array<(typeof METRICS)[number] & { value: number; percentile: number | null }>
  minimumMinutes: number
  league: string
  isGoalkeeper: boolean
}

function DossierPanel({ tab, player, peers, metrics, minimumMinutes, league, isGoalkeeper }: DossierPanelProps) {
  if (tab === 'performance') {
    return (
      <>
        {isGoalkeeper ? (
          <ContextNote>
            Les mesures de gardien (arrêts, pourcentage d’arrêts, buts évités et sorties) ne sont pas présentes. Les
            statistiques de joueurs de champ sont donc masquées.
          </ContextNote>
        ) : (
          <>
            <div className="rounded-lg bg-raised/35 p-3 text-xs leading-relaxed text-muted">
              Comparaison avec <strong className="text-fg">{peers.peers.length} pair{peers.peers.length === 1 ? '' : 's'}</strong>
              {peers.scope ? ` — ${peers.scope}` : ''}, ayant au moins {minimumMinutes.toLocaleString('fr-FR')} minutes jouées
              {league ? '' : ' (tous championnats confondus)'}.
              {peers.broadened && ` Le rôle exact compte moins de ${MIN_PEERS} pairs : le groupe est élargi.`}
              {peers.peers.length < MIN_PEERS && ` Groupe insuffisant : au moins ${MIN_PEERS} pairs sont nécessaires pour calculer un percentile.`}
              {' '}Un percentile élevé signifie une valeur observée élevée sur cette mesure.
            </div>
            {metrics.length === 0 ? (
              <p className="text-sm text-muted">Aucune statistique par 90 minutes n’est renseignée pour ce joueur.</p>
            ) : (
              <div className="space-y-3">
                {metrics.map((metric) => (
                  <div
                    key={metric.key}
                    className="grid grid-cols-[minmax(100px,1fr)_minmax(80px,1.3fr)_100px] items-center gap-3 text-xs"
                  >
                    <div>
                      <span className="block font-medium">{metric.label}</span>
                      <span className="text-[10px] text-muted">{metric.group}</span>
                    </div>
                    <div className="relative h-2 rounded-full bg-raised" aria-hidden="true">
                      <span className="absolute left-1/2 top-[-3px] h-3.5 w-px bg-muted/60" />
                      {metric.percentile !== null && (
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${metric.percentile}%` }} />
                      )}
                    </div>
                    <div className="text-right tabular-nums">
                      <strong>{fmt.format(metric.value)}</strong>
                      <span className="ml-1 text-muted">· {metric.percentile === null ? 'n/d' : `P${metric.percentile}`}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {metrics.some((metric) => metric.percentile === null) && (
              <p className="text-[11px] leading-relaxed text-warn">
                Percentiles indisponibles pour certaines mesures : il faut au moins {MIN_PEERS} valeurs renseignées dans
                le groupe de pairs.
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-muted">
              Valeurs brutes et percentiles restent affichés ensemble. Les taux /90 décrivent une production rapportée au
              temps de jeu ; ils ne décrivent pas la régularité, le rôle tactique ou les actions sans ballon.
            </p>
          </>
        )}
      </>
    )
  }

  if (tab === 'valuation') return <ValuationPanel player={player} />

  if (tab === 'development') {
    return (
      <>
        <div className="rounded-xl border border-line/15 bg-raised/20 p-5">
          <p className="sh-label">Historique disponible</p>
          <h3 className="mt-2 text-xl font-semibold">Une seule saison chargée</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Le snapshot courant décrit {SEASON_LABEL}. Il ne permet pas de distinguer progression, baisse de forme ou
            changement de rôle dans le temps.
          </p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <Fact label="Saison" value={SEASON_LABEL} />
            <Fact label="Minutes" value={player.minutes?.toLocaleString('fr-FR')} />
            <Fact label="Saisons antérieures" value="Non chargées" />
          </div>
        </div>
        <ContextNote>
          Pour une lecture de progression, il faudra relier plusieurs saisons comparables et signaler les changements de
          championnat, club et exposition. Aucun potentiel futur n’est inféré de cette fiche seule.
        </ContextNote>
      </>
    )
  }

  const age = ageAtSeasonEnd(player.birthDate)
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Fact label="Poste" value={roleLabel(player.position)} />
        <Fact label="Rôle détaillé" value={roleLabel(player.subPosition)} />
        <Fact label={`Âge · 30 juin 2025`} value={age === null ? null : `${age} ans`} />
        <Fact label="Minutes jouées" value={player.minutes?.toLocaleString('fr-FR')} />
        <Fact label="Pied préféré" value={footLabel(player.foot)} />
        <Fact label="Nationalité" value={player.nationality} />
        <Fact label="Taille" value={typeof player.heightCm === 'number' ? `${player.heightCm} cm` : null} />
        <Fact
          label="Valeur marché · snapshot"
          value={typeof player.marketValue === 'number' ? money.format(player.marketValue) : null}
        />
        <Fact
          label="Juste valeur estimée"
          value={typeof player.fairValue === 'number' ? money.format(player.fairValue) : null}
          fallback="Non disponible"
        />
        <Fact
          label="Signal de valeur"
          value={player.signal ? <SignalBadge signal={player.signal} /> : null}
          fallback="Non disponible"
        />
        <Fact label="Contrat jusqu’au" value={dateLabel(player.contractExpiration)} />
        <Fact label="Pays de naissance" value={player.countryOfBirth} />
      </div>
      <ContextNote>
        Ce dossier décrit les informations présentes dans l’export. Une valeur de marché et un volume de minutes ne
        constituent ni une recommandation de transfert ni une évaluation de potentiel. La juste valeur et le signal
        proviennent du service ML lorsqu’une prédiction est disponible.
      </ContextNote>
    </>
  )
}

function ValuationPanel({ player }: { player: Player }) {
  const hasMarket = typeof player.marketValue === 'number' && Number.isFinite(player.marketValue)
  const hasFair = typeof player.fairValue === 'number' && Number.isFinite(player.fairValue)
  const delta = hasMarket && hasFair && player.marketValue! > 0
    ? ((player.fairValue! - player.marketValue!) / player.marketValue!) * 100
    : null
  const age = ageAtSeasonEnd(player.birthDate)
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Fact
          label="Valeur de marché · snapshot"
          value={hasMarket ? money.format(player.marketValue!) : null}
        />
        <Fact
          label="Juste valeur estimée · modèle"
          value={hasFair ? money.format(player.fairValue!) : null}
          fallback="Non disponible"
        />
        <Fact
          label="Signal de valeur"
          value={player.signal ? <SignalBadge signal={player.signal} /> : null}
          fallback="Non disponible"
        />
        <Fact
          label="Écart juste valeur / marché"
          value={delta === null ? null : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${deltaFormat.format(Math.abs(delta))} % vs marché`}
          fallback="Non calculable"
        />
        <Fact label="Contrat jusqu’au" value={dateLabel(player.contractExpiration, 'long')} />
        <Fact label="Âge fin de saison" value={age === null ? null : `${age} ans`} />
      </div>
      {(hasFair || player.signal) && (
        <p className="rounded-lg border border-line/10 bg-raised/20 p-3 text-[11px] leading-relaxed text-muted">
          <strong className="text-fg">Lecture du signal :</strong> « Sous-évalué » lorsque la juste valeur estimée dépasse
          la valeur de marché au-delà de la marge de tolérance configurée côté serveur ; « Sur-évalué » lorsqu’elle se
          situe en dessous ; « À sa juste valeur » lorsqu’elle reste dans cette marge. Le signal est indicatif et ne
          constitue pas une recommandation de transfert.
        </p>
      )}
      <ContextNote>
        Les conditions salariales, le coût total du transfert et la date de capture de la valeur ne figurent pas ici.
        La valeur de marché est un repère de l’export, pas une estimation de ScoutHub. La juste valeur et le signal sont
        fournis par le service ML lorsqu’une prédiction est disponible ; leur absence ne signifie pas que le joueur est
        sans valeur.
      </ContextNote>
      {!hasFair && (
        <p className="text-[11px] leading-relaxed text-muted">
          Aucune prédiction de juste valeur n’est disponible pour ce joueur : le service ML est peut-être désactivé ou
          n’a pas renvoyé de résultat.
        </p>
      )}
    </>
  )
}

function SignalBadge({ signal }: { signal?: string | null }) {
  if (!signal) return <span className="text-muted">—</span>
  const meta = SIGNAL_META[signal as ValueSignal]
  return (
    <span
      className={cx(
        'inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium',
        meta?.className ?? 'border-line/25 bg-raised/40 text-muted',
      )}
    >
      {meta?.label ?? signal}
    </span>
  )
}

function Fact({
  label,
  value,
  fallback = 'Non renseigné',
}: {
  label: string
  value: ReactNode
  fallback?: string
}) {
  const empty = value === null || value === undefined || value === ''
  return (
    <div className="rounded-lg border border-line/10 bg-raised/30 p-3">
      <p className="text-[10px] text-muted">{label}</p>
      <div className="mt-1 text-sm font-medium">{empty ? fallback : value}</div>
    </div>
  )
}

function ContextNote({ children }: { children: string }) {
  return (
    <p className="rounded-lg border-l-2 border-accent bg-raised/30 px-3 py-2.5 text-xs leading-relaxed text-muted">
      {children}
    </p>
  )
}
