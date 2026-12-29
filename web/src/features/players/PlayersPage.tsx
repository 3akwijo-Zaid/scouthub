import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { inline, leagueLabel, money, num, plural, roleLabel, searchable } from '@/lib/format'
import { remember } from '@/lib/recent'
import {
  Button, ButtonLink, type Column, DataTable, Dialog, EmptyState, ErrorState,
  Icon, LoadingRows, nextSort, PageHeader, PHONE, PlayerName, Segmented, Select, Tilt,
  type Sort, useMedia,
} from '@/ui'
import type { Player } from './api'
import { FairValue } from './components/FairValue'
import { PlayerCard } from './components/PlayerCard'
import { RolePitch } from './components/RolePitch'
import { LINES, ROLE_SPOTS, rolesOf } from './roles'
import { DEFAULT_MIN_MINUTES, SEASON_LABEL, ageOf, valueGap } from './stats'
import { usePlayers } from './store'

const PAGE = 48
const TEXT_KEYS = ['name']

/** What a player row is sorted on, per column. */
const SORT_VALUE: Record<string, (p: Player) => number | string | null> = {
  name: (p) => p.name,
  age: (p) => ageOf(p),
  minutes: (p) => p.minutes ?? null,
  value: (p) => p.marketValue ?? null,
  gap: valueGap,
}

/**
 * Search. Every filter lives in the URL (?q=&role=&league=&age=&min=&sort=), so a search can be
 * shared, bookmarked and taken up again from the home page.
 */
export function PlayersPage() {
  const { players, status, error, load, setResults } = usePlayers()
  const [params, setParams] = useSearchParams()
  const [sheet, setSheet] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const phone = useMedia(PHONE)

  useEffect(() => load(), [load])

  const q = params.get('q') ?? ''
  const roleParam = params.get('role') ?? ''
  const roles = useMemo(() => roleParam.split(',').filter((r) => ROLE_SPOTS.some((s) => s.role === r)), [roleParam])
  const league = params.get('league') ?? ''
  const maxAge = Number(params.get('age')) || 0
  const minMinutes = params.has('min') ? Math.max(0, Number(params.get('min')) || 0) : DEFAULT_MIN_MINUTES
  const cards = params.get('vue') !== 'liste'
  const [sortKey, sortDir] = (params.get('sort') ?? 'value-desc').split('-')
  const sort = useMemo<Sort>(() => ({ key: sortKey in SORT_VALUE ? sortKey : 'value', dir: sortDir === 'asc' ? 'asc' : 'desc' }), [sortKey, sortDir])

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
    setShown(PAGE)
  }

  const leagues = useMemo(() => [...new Set(players.map((p) => p.league).filter((l): l is string => !!l))]
    .sort((a, b) => leagueLabel(a).localeCompare(leagueLabel(b), 'fr')), [players])

  /** Everything except the role filter: the pitch shows how many players each role would give. */
  const beforeRole = useMemo(() => {
    const term = searchable(q.trim())
    return players.filter((p) => {
      if (term && !searchable([p.name, p.club, p.nationality, roleLabel(p.subPosition), roleLabel(p.position)].filter(Boolean).join(' ')).includes(term)) return false
      if (league && p.league !== league) return false
      if ((p.minutes ?? 0) < minMinutes) return false
      if (maxAge) {
        const age = ageOf(p)
        if (age === null || age > maxAge) return false
      }
      return true
    })
  }, [players, q, league, minMinutes, maxAge])

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of beforeRole) if (p.subPosition) m.set(p.subPosition, (m.get(p.subPosition) ?? 0) + 1)
    return m
  }, [beforeRole])

  const results = useMemo(() => {
    const matches = roles.length === 0 ? beforeRole : beforeRole.filter((p) => (p.subPosition && ROLE_SPOTS.some((s) => s.role === p.subPosition)
      ? roles.includes(p.subPosition)
      // no detailed role: kept only when the whole line is selected
      : Boolean(p.position) && rolesOf(p.position!).length > 0 && rolesOf(p.position!).every((r) => roles.includes(r))))
    const value = SORT_VALUE[sort.key]
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...matches].sort((a, b) => {
      const x = value(a)
      const y = value(b)
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1 // unknown values last
      const c = typeof x === 'string' ? x.localeCompare(String(y), 'fr') : x - (y as number)
      return c * dir || a.name.localeCompare(b.name, 'fr')
    })
  }, [beforeRole, roles, sort])

  const active = [q.trim(), roles.length, league, maxAge, minMinutes !== DEFAULT_MIN_MINUTES].filter(Boolean).length
  const path = `/players${params.size ? `?${params}` : ''}`
  const title = describe(roles, league, maxAge, q)

  useEffect(() => {
    if (status !== 'ready') return
    setResults(results.map((p) => p.id), path)
    if (!active) return
    const timer = setTimeout(() => remember({ kind: 'search', to: path, label: title, detail: plural(results.length, 'joueur') }), 800)
    return () => clearTimeout(timer)
  }, [results, path, status, active, title, setResults])

  const reset = () => { setParams({}, { replace: true }); setShown(PAGE) }

  const filters = (
    <div className="grid gap-5">
      <RolePitch value={roles} counts={counts} onChange={(r) => set({ role: r.join(',') || null })} />
      <Select label="Championnat" value={league} onChange={(v) => set({ league: v || null })}>
        <option value="">Tous</option>
        {leagues.map((l) => <option key={l} value={l}>{leagueLabel(l)}</option>)}
      </Select>
      <Select label="Âge" value={maxAge || ''} onChange={(v) => set({ age: v || null })}>
        <option value="">Tous</option>
        {[19, 21, 23, 25, 28, 30].map((a) => <option key={a} value={a}>{a} ans et moins</option>)}
      </Select>
      <Select label="Temps de jeu" value={minMinutes} onChange={(v) => set({ min: Number(v) === DEFAULT_MIN_MINUTES ? null : v })}>
        {[...new Set([0, 450, 900, 1800, 2700, minMinutes])].sort((a, b) => a - b).map((m) => (
          <option key={m} value={m}>{m === 0 ? 'Peu importe' : `${m.toLocaleString('fr-FR')} minutes et plus`}</option>
        ))}
      </Select>
      {active > 0 && <Button variant="secondary" onClick={reset}>Effacer les filtres</Button>}
    </div>
  )

  const search = (
    <label className="block min-w-0 flex-1">
      <span className="sr-only">Nom, club ou nationalité</span>
      <span className="relative block">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input type="search" className="sh-input !pl-9" placeholder="Nom, club, pays" value={q} onChange={(e) => set({ q: e.target.value || null })} />
      </span>
    </label>
  )

  return (
    <>
      <PageHeader title="Trouver un joueur"
        lead={`Choisissez un poste sur le terrain, puis affinez. Statistiques de la saison ${SEASON_LABEL}.`} />

      <div className="grid items-start gap-x-10 md:grid-cols-[15rem_minmax(0,1fr)]">
        {!phone && <aside aria-label="Filtres">{filters}</aside>}
        <div className="min-w-0">
          <div className="flex items-end gap-2">
            {search}
            {phone && <Button variant="secondary" onClick={() => setSheet(true)}><Icon name="filters" className="h-4 w-4" />Filtres{active > 0 && ` (${active})`}</Button>}
          </div>

          {status === 'error' ? <div className="mt-5"><ErrorState onRetry={() => load(true)}>{error}</ErrorState></div>
            : status !== 'ready' ? <div className="mt-5"><LoadingRows rows={9} label="Chargement des joueurs" /></div>
              : players.length === 0 ? (
                <div className="mt-5">
                  <EmptyState title="Aucun joueur dans la base" action={<ButtonLink to="/datasets" variant="secondary">Voir les cohortes</ButtonLink>}>
                    La recherche fonctionnera après l’import des joueurs par un administrateur.
                  </EmptyState>
                </div>
              ) : (
                <>
                  <div className="mb-4 mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-note text-muted" aria-live="polite">
                    <strong className="font-semibold text-fg">{plural(results.length, 'joueur')}</strong>
                    {active > 0 ? `, ${roles.length > 0 ? inline(title) : title}` : `, avec au moins ${DEFAULT_MIN_MINUTES} minutes jouées`}
                  </p>
                  <div className="flex items-end gap-2">
                    {cards && (
                      <label className="flex items-center gap-2 text-note text-muted">Trier par
                        <select className="sh-input !h-9 !w-auto !text-note" value={`${sort.key}-${sort.dir}`} onChange={(e) => set({ sort: e.target.value === 'value-desc' ? null : e.target.value })}>
                          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          {!SORTS.some(([v]) => v === `${sort.key}-${sort.dir}`) && <option value={`${sort.key}-${sort.dir}`}>Ordre de la liste</option>}
                        </select>
                      </label>
                    )}
                    <Segmented label="Affichage" value={cards ? 'cartes' : 'liste'} onChange={(v) => set({ vue: v === 'liste' ? 'liste' : null })} options={[{ value: 'cartes', label: 'Cartes' }, { value: 'liste', label: 'Liste' }]} />
                  </div>
                  </div>
                  {results.length === 0 ? (
                    <EmptyState title="Personne ne correspond" action={<Button variant="secondary" onClick={reset}>Effacer les filtres</Button>}>
                      Essayez un âge plus large, moins de temps de jeu ou un poste voisin.
                    </EmptyState>
                  ) : (
                    <>
                      {cards ? (
                        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                          {results.slice(0, shown).map((p) => <li key={p.id}><Tilt><PlayerCard player={p} /></Tilt></li>)}
                        </ul>
                      ) : <DataTable label="Joueurs trouvés" columns={COLUMNS} rows={results.slice(0, shown)} rowKey={(p) => p.id} sort={sort}
                        onSort={(key) => { const s = nextSort(sort, key, TEXT_KEYS); set({ sort: s.key === 'value' && s.dir === 'desc' ? null : `${s.key}-${s.dir}` }) }} />}
                      {results.length > shown && (
                        <div className="mt-5 flex flex-wrap items-center gap-4">
                          <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Afficher {Math.min(PAGE, results.length - shown)} joueurs de plus</Button>
                          <span className="text-note text-muted">{shown} sur {num(results.length)}</span>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
        </div>
      </div>

      {phone && sheet && (
        <Dialog title="Filtres" onClose={() => setSheet(false)}>
          {filters}
          <Button className="mt-5 w-full" onClick={() => setSheet(false)}>Voir {plural(results.length, 'joueur')}</Button>
        </Dialog>
      )}
    </>
  )
}

const SORTS: [string, string][] = [['value-desc', 'Valeur'], ['gap-desc', 'Meilleure affaire'], ['age-asc', 'Âge'], ['minutes-desc', 'Temps de jeu'], ['name-asc', 'Nom']]

const COLUMNS: Column<Player>[] = [
  { key: 'name', label: 'Joueur', card: 'title', sortable: true, render: (p) => (
    <PlayerName id={p.id} name={p.name} to={`/players/${p.id}`} line={[p.club, leagueLabel(p.league)].filter(Boolean).join(', ') || 'Club inconnu'} />
  ) },
  { key: 'role', label: 'Poste', render: (p) => roleLabel(p.subPosition ?? p.position) || '–' },
  { key: 'age', label: 'Âge', numeric: true, sortable: true, render: (p) => ageOf(p) ?? '–' },
  { key: 'minutes', label: 'Minutes', numeric: true, sortable: true, render: (p) => num(p.minutes) },
  { key: 'value', label: 'Valeur', numeric: true, sortable: true, render: (p) => money(p.marketValue) },
  { key: 'gap', label: 'Juste valeur', numeric: true, sortable: true, render: (p) => <FairValue player={p} /> },
  { key: 'shortlist', label: 'Shortlist', numeric: true, card: 'action', render: (p) => <ShortlistButton compact player={p} /> },
]

/** The search in words: "Latéral gauche, Ligue 1, 23 ans et moins". */
function describe(roles: string[], league: string, maxAge: number, q: string): string {
  const lines = LINES.filter(({ line }) => rolesOf(line).every((r) => roles.includes(r)))
  const rest = roles.filter((r) => !lines.some(({ line }) => rolesOf(line).includes(r)))
  const parts = [
    ...lines.map((l) => l.label),
    ...rest.map((r, i) => (i + lines.length > 0 ? inline(roleLabel(r)) : roleLabel(r))),
    league && leagueLabel(league),
    maxAge ? `${maxAge} ans et moins` : '',
    q.trim() && `« ${q.trim()} »`,
  ].filter(Boolean) as string[]
  return parts.length > 4 ? `${parts.slice(0, 3).join(', ')} et ${parts.length - 3} autres critères` : parts.join(', ') || 'Tous les joueurs'
}
