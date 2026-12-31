import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CompareButton } from '@/features/compare/CompareButton'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { downloadCsv, slugify } from '@/lib/csv'
import { inline, leagueLabel, money, num, plural, roleLabel, searchable } from '@/lib/format'
import { remember } from '@/lib/recent'
import { useSaved } from '@/lib/saved'
import {
  Button, ButtonLink, type Column, DataTable, Dialog, EmptyState, ErrorState,
  Icon, LoadingRows, nextSort, PageHeader, PHONE, PlayerName, Segmented, Select, Tilt,
  type Sort, useMedia, showToast,
} from '@/ui'
import type { Player } from './api'
import { FairValue } from './components/FairValue'
import { PlayerCard } from './components/PlayerCard'
import { RolePitch } from './components/RolePitch'
import { LINES, ROLE_SPOTS, rolesOf } from './roles'
import { DEFAULT_MIN_MINUTES, ageOf, valueGap } from './stats'
import { useStatsSeason } from './seasons'
import { usePlayers } from './store'

const PAGE = 48
const TEXT_KEYS = ['name']
const FEET = [['left', 'Gauche'], ['right', 'Droit'], ['both', 'Les deux']] as const

/** What a player row is sorted on, per column. */
const SORT_VALUE: Record<string, (p: Player) => number | string | null> = {
  name: (p) => p.name,
  age: (p) => ageOf(p),
  minutes: (p) => p.minutes ?? null,
  value: (p) => p.marketValue ?? null,
  gap: valueGap,
  contract: (p) => p.contractExpiration ?? null,
  height: (p) => p.heightCm ?? null,
  goals: (p) => p.goalsP90 ?? null,
  assists: (p) => p.assistsP90 ?? null,
  xg: (p) => p.xgP90 ?? null,
  progPasses: (p) => p.progPassesP90 ?? null,
  progCarries: (p) => p.progCarriesP90 ?? null,
  dribbles: (p) => p.dribblesP90 ?? null,
  tackles: (p) => p.tacklesP90 ?? null,
  interceptions: (p) => p.interceptionsP90 ?? null,
}

/**
 * Search. Every filter lives in the URL (?q=&role=&league=&age=&min=&foot=&nat=&vmin=&vmax=&contrat=&sort=),
 * so a search can be shared, bookmarked and saved.
 */
export function PlayersPage() {
  const { players, status, error, load, setResults } = usePlayers()
  const season = useStatsSeason()
  const [params, setParams] = useSearchParams()
  const [sheet, setSheet] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const phone = useMedia(PHONE)
  const saved = useSaved((s) => s.items)
  const saveSearch = useSaved((s) => s.save)
  const removeSaved = useSaved((s) => s.remove)

  useEffect(() => load(), [load])

  const q = params.get('q') ?? ''
  const roleParam = params.get('role') ?? ''
  const roles = useMemo(() => roleParam.split(',').filter((r) => ROLE_SPOTS.some((s) => s.role === r)), [roleParam])
  const league = params.get('league') ?? ''
  const maxAge = Number(params.get('age')) || 0
  const minMinutes = params.has('min') ? Math.max(0, Number(params.get('min')) || 0) : DEFAULT_MIN_MINUTES
  const foot = (params.get('foot') ?? '').toLowerCase()
  const nat = params.get('nat') ?? ''
  const vmin = Number(params.get('vmin')) || 0
  const vmax = Number(params.get('vmax')) || 0
  const contract = params.get('contrat') ?? ''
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
  const reset = () => { setParams({}, { replace: true }); setShown(PAGE) }

  const leagues = useMemo(() => [...new Set(players.map((p) => p.league).filter((l): l is string => !!l))]
    .sort((a, b) => leagueLabel(a).localeCompare(leagueLabel(b), 'fr')), [players])
  const nationalities = useMemo(() => [...new Set(players.map((p) => p.nationality).filter((n): n is string => !!n))]
    .sort((a, b) => a.localeCompare(b, 'fr')), [players])

  // contract end cut-offs, from today
  const contractBefore = useMemo(() => {
    if (!contract || contract === 'expired') return null
    const d = new Date(); d.setMonth(d.getMonth() + Number(contract))
    return d.toISOString().slice(0, 10)
  }, [contract])
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])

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
      if (foot && (p.foot ?? '').toLowerCase() !== foot) return false
      if (nat && p.nationality !== nat) return false
      if (vmin && (p.marketValue ?? 0) < vmin * 1_000_000) return false
      if (vmax && (p.marketValue ?? 0) > vmax * 1_000_000) return false
      if (contract === 'expired' && !(p.contractExpiration && p.contractExpiration < today)) return false
      if (contractBefore && !(p.contractExpiration && p.contractExpiration <= contractBefore)) return false
      return true
    })
  }, [players, q, league, minMinutes, maxAge, foot, nat, vmin, vmax, contract, contractBefore, today])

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
    const value = SORT_VALUE[sort.key] ?? SORT_VALUE.value
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...matches].sort((a, b) => {
      const x = value(a)
      const y = value(b)
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1 // unknown values last
      const c = typeof x === 'string' ? x.localeCompare(String(y), 'fr') : x - (y as number)
      return c * dir || a.name.localeCompare(b.name, 'fr')
    })
  }, [beforeRole, roles, sort])

  const active = [q.trim(), roles.length, league, maxAge, minMinutes !== DEFAULT_MIN_MINUTES, foot, nat, vmin, vmax, contract].filter(Boolean).length
  const path = `/players${params.size ? `?${params}` : ''}`
  const title = describe(roles, league, maxAge, q, { foot, nat, vmin, vmax, contract })

  useEffect(() => {
    if (status !== 'ready') return
    setResults(results.map((p) => p.id), path)
    if (!active) return
    const timer = setTimeout(() => remember({ kind: 'search', to: path, label: title, detail: plural(results.length, 'joueur') }), 800)
    return () => clearTimeout(timer)
  }, [results, path, status, active, title, setResults])

  const mySaved = saved.filter((s) => s.kind === 'players')
  const isSaved = mySaved.some((s) => s.path === path)

  const exportCsv = () => {
    if (results.length === 0) { showToast('Aucun joueur à exporter.'); return }
    const rows = results.map((p) => ({
      name: p.name, role: roleLabel(p.subPosition ?? p.position), club: p.club ?? '', league: leagueLabel(p.league),
      age: ageOf(p) ?? '', nationality: p.nationality ?? '', foot: p.foot ?? '', height: p.heightCm ?? '',
      minutes: p.minutes ?? '', value: p.marketValue ?? '', fairValue: p.fairValue ?? '',
      contract: p.contractExpiration ?? '', goalsP90: p.goalsP90 ?? '', assistsP90: p.assistsP90 ?? '', xgP90: p.xgP90 ?? '',
      progPassesP90: p.progPassesP90 ?? '', progCarriesP90: p.progCarriesP90 ?? '', dribblesP90: p.dribblesP90 ?? '',
      tacklesP90: p.tacklesP90 ?? '', interceptionsP90: p.interceptionsP90 ?? '',
    }))
    const columns = [
      { key: 'name', label: 'Joueur' }, { key: 'role', label: 'Poste' }, { key: 'club', label: 'Club' }, { key: 'league', label: 'Championnat' },
      { key: 'age', label: 'Âge' }, { key: 'nationality', label: 'Nationalité' }, { key: 'foot', label: 'Pied fort' }, { key: 'height', label: 'Taille (cm)' },
      { key: 'minutes', label: 'Minutes' }, { key: 'value', label: 'Valeur (€)' }, { key: 'fairValue', label: 'Juste valeur (€)' },
      { key: 'contract', label: 'Fin de contrat' }, { key: 'goalsP90', label: 'Buts / 90' }, { key: 'assistsP90', label: 'Passes déc. / 90' },
      { key: 'xgP90', label: 'xG / 90' }, { key: 'progPassesP90', label: 'Passes progressives / 90' }, { key: 'progCarriesP90', label: 'Conduites progressives / 90' },
      { key: 'dribblesP90', label: 'Dribbles / 90' }, { key: 'tacklesP90', label: 'Tacles / 90' }, { key: 'interceptionsP90', label: 'Interceptions / 90' },
    ]
    downloadCsv(`joueurs-${slugify(title) || 'recherche'}-${results.length}.csv`, columns, rows)
    showToast(`${plural(results.length, 'joueur')} ${results.length > 1 ? 'exportés' : 'exporté'} en CSV.`)
  }

  const chips: { key: string; label: string; clear: Record<string, string | null> }[] = []
  if (q.trim()) chips.push({ key: 'q', label: `« ${q.trim()} »`, clear: { q: null } })
  roles.forEach((r) => chips.push({ key: `role-${r}`, label: roleLabel(r), clear: { role: roles.filter((x) => x !== r).join(',') || null } }))
  if (league) chips.push({ key: 'league', label: leagueLabel(league), clear: { league: null } })
  if (maxAge) chips.push({ key: 'age', label: `${maxAge} ans et moins`, clear: { age: null } })
  if (minMinutes !== DEFAULT_MIN_MINUTES) chips.push({ key: 'min', label: `${minMinutes} min et plus`, clear: { min: null } })
  if (foot) chips.push({ key: 'foot', label: `Pied ${FEET.find(([v]) => v === foot)?.[1].toLowerCase() ?? foot}`, clear: { foot: null } })
  if (nat) chips.push({ key: 'nat', label: nat, clear: { nat: null } })
  if (vmin) chips.push({ key: 'vmin', label: `≥ ${vmin} M€`, clear: { vmin: null } })
  if (vmax) chips.push({ key: 'vmax', label: `≤ ${vmax} M€`, clear: { vmax: null } })
  if (contract) chips.push({ key: 'contrat', label: contract === 'expired' ? 'Contrat expiré' : `Contrat < ${contract} mois`, clear: { contrat: null } })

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
      <Select label="Pied fort" value={foot} onChange={(v) => set({ foot: v || null })}>
        <option value="">Tous</option>
        {FEET.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
      <Select label="Nationalité" value={nat} onChange={(v) => set({ nat: v || null })}>
        <option value="">Toutes</option>
        {nationalities.map((n) => <option key={n} value={n}>{n}</option>)}
      </Select>
      <fieldset>
        <legend className="sh-label mb-2">Valeur marchande (M€)</legend>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" min={0} step={1} inputMode="decimal" aria-label="Valeur minimale en millions" placeholder="Min" className="sh-input" value={vmin || ''} onChange={(e) => set({ vmin: e.target.value || null })} />
          <input type="number" min={0} step={1} inputMode="decimal" aria-label="Valeur maximale en millions" placeholder="Max" className="sh-input" value={vmax || ''} onChange={(e) => set({ vmax: e.target.value || null })} />
        </div>
      </fieldset>
      <Select label="Fin de contrat" value={contract} onChange={(v) => set({ contrat: v || null })}>
        <option value="">Peu importe</option>
        <option value="expired">Déjà expiré</option>
        <option value="12">Dans moins de 12 mois</option>
        <option value="18">Dans moins de 18 mois</option>
        <option value="24">Dans moins de 24 mois</option>
        <option value="36">Dans moins de 36 mois</option>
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
        lead={`Choisissez un poste sur le terrain, puis affinez.${season && ` Statistiques de la saison ${season}.`}`}
        actions={<>
          <Button variant="secondary" onClick={exportCsv}><Icon name="download" className="h-4 w-4" />Exporter CSV</Button>
          <Button variant="secondary" disabled={active === 0 || isSaved} onClick={() => {
            if (active === 0) return
            saveSearch({ kind: 'players', label: title, path })
            showToast('Recherche enregistrée.', { label: 'Voir', run: () => undefined })
          }}>{isSaved ? 'Recherche enregistrée' : 'Enregistrer la recherche'}</Button>
        </>} />

      {mySaved.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Recherches enregistrées">
          <span className="text-note text-muted">Recherches enregistrées :</span>
          {mySaved.map((s) => (
            <span key={s.id} className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-note ${s.path === path ? 'bg-accent text-bg' : 'bg-mist text-fg'}`}>
              <ButtonLink to={s.path} variant="ghost" size="sm" className="!h-7 !px-1 !text-note">{s.label}</ButtonLink>
              <button type="button" aria-label={`Supprimer la recherche ${s.label}`} onClick={() => removeSaved(s.id)} className="grid h-5 w-5 place-items-center rounded-full hover:bg-bg/30"><Icon name="close" className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}

      <div className="grid items-start gap-x-10 md:grid-cols-[15rem_minmax(0,1fr)]">
        {!phone && <aside aria-label="Filtres">{filters}</aside>}
        <div className="min-w-0">
          <div className="flex items-end gap-2">
            {search}
            {phone && <Button variant="secondary" onClick={() => setSheet(true)}><Icon name="filters" className="h-4 w-4" />Filtres{active > 0 && ` (${active})`}</Button>}
          </div>

          {chips.length > 0 && (
            <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Filtres actifs">
              {chips.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={() => set(c.clear)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-raised px-3 text-note font-medium text-fg hover:bg-mist">
                    {c.label}<Icon name="close" className="h-3.5 w-3.5" /><span className="sr-only">Retirer ce filtre</span>
                  </button>
                </li>
              ))}
              <li><button type="button" onClick={reset} className="sh-link text-note">Tout effacer</button></li>
            </ul>
          )}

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

const SORTS: [string, string][] = [
  ['value-desc', 'Valeur'], ['gap-desc', 'Meilleure affaire'], ['age-asc', 'Âge'], ['minutes-desc', 'Temps de jeu'],
  ['goals-desc', 'Buts / 90'], ['assists-desc', 'Passes déc. / 90'], ['xg-desc', 'xG / 90'],
  ['progPasses-desc', 'Passes progressives / 90'], ['progCarries-desc', 'Conduites progressives / 90'], ['dribbles-desc', 'Dribbles / 90'],
  ['tackles-desc', 'Tacles / 90'], ['interceptions-desc', 'Interceptions / 90'],
  ['contract-asc', 'Fin de contrat proche'], ['height-desc', 'Taille'], ['name-asc', 'Nom'],
]

const COLUMNS: Column<Player>[] = [
  { key: 'name', label: 'Joueur', card: 'title', sortable: true, render: (p) => (
    <PlayerName id={p.id} name={p.name} to={`/players/${p.id}`} line={[p.club, leagueLabel(p.league)].filter(Boolean).join(', ') || 'Club inconnu'} />
  ) },
  { key: 'role', label: 'Poste', render: (p) => roleLabel(p.subPosition ?? p.position) || '–' },
  { key: 'age', label: 'Âge', numeric: true, sortable: true, render: (p) => ageOf(p) ?? '–' },
  { key: 'minutes', label: 'Minutes', numeric: true, sortable: true, render: (p) => num(p.minutes) },
  { key: 'value', label: 'Valeur', numeric: true, sortable: true, render: (p) => money(p.marketValue) },
  { key: 'gap', label: 'Juste valeur', numeric: true, sortable: true, render: (p) => <FairValue player={p} /> },
  { key: 'goals', label: 'Buts / 90', numeric: true, sortable: true, render: (p) => num(p.goalsP90, 2) },
  { key: 'shortlist', label: 'Shortlist', numeric: true, card: 'action', render: (p) => (
    <span className="inline-flex items-center gap-1"><CompareButton compact player={p} /><ShortlistButton compact player={p} /></span>
  ) },
]

/** The search in words: "Latéral gauche, Ligue 1, 23 ans et moins". */
function describe(roles: string[], league: string, maxAge: number, q: string, extra?: { foot: string; nat: string; vmin: number; vmax: number; contract: string }): string {
  const lines = LINES.filter(({ line }) => rolesOf(line).every((r) => roles.includes(r)))
  const rest = roles.filter((r) => !lines.some(({ line }) => rolesOf(line).includes(r)))
  const parts = [
    ...lines.map((l) => l.label),
    ...rest.map((r, i) => (i + lines.length > 0 ? inline(roleLabel(r)) : roleLabel(r))),
    league && leagueLabel(league),
    maxAge ? `${maxAge} ans et moins` : '',
    q.trim() && `« ${q.trim()} »`,
    extra?.foot && `pied ${FEET.find(([v]) => v === extra.foot)?.[1].toLowerCase() ?? extra.foot}`,
    extra?.nat || '',
    extra?.vmin ? `≥ ${extra.vmin} M€` : '',
    extra?.vmax ? `≤ ${extra.vmax} M€` : '',
    extra?.contract && (extra.contract === 'expired' ? 'contrat expiré' : `contrat < ${extra.contract} mois`),
  ].filter(Boolean) as string[]
  return parts.length > 4 ? `${parts.slice(0, 3).join(', ')} et ${parts.length - 3} autres critères` : parts.join(', ') || 'Tous les joueurs'
}
