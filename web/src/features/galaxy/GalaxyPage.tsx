import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { leagueLabel, num, plural, positionsLabel, searchable } from '@/lib/format'
import { ErrorState, FilterBar, LoadingRows, PageHeader, Section, Select, showToast } from '@/ui'
import { galaxyErrorMessage, getGalaxy } from './api'
import { GalaxyMap } from './components/GalaxyMap'
import { PlayerDetail } from './components/PlayerDetail'
import { POSITION_ORDER, clusterName, clusterSummary } from './format'
import type { GalaxyPlayer, GalaxyResponse } from './types'

const NO_FILTERS = { position: '', league: '', cluster: '', query: '' }

/** Player Galaxy: every outfield player placed next to those who play like him. ?player=id opens on one of them. */
export function GalaxyPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = Number(params.get('player')) || null
  const [data, setData] = useState<GalaxyResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [filters, setFilters] = useState(NO_FILTERS)
  const [focus, setFocus] = useState<{ playerId: number; nonce: number } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    getGalaxy(controller.signal)
      .then((d) => {
        if (controller.signal.aborted) return
        setData(d)
        if (selectedId === null) return
        if (d.players.some((p) => p.id === selectedId)) setFocus({ playerId: selectedId, nonce: Date.now() })
        else showToast('Ce joueur n’est pas sur la carte : il lui manque des minutes ou des statistiques.')
      })
      .catch((e: unknown) => { if (!controller.signal.aborted) setError(galaxyErrorMessage(e)) })
    return () => controller.abort()
    // the player in the URL only matters for the first opening
  }, [reload])

  const players = useMemo(() => data?.players ?? [], [data])
  const leagues = useMemo(() => [...new Set(players.map((p) => p.league).filter((l): l is string => !!l))].sort((a, b) => leagueLabel(a).localeCompare(leagueLabel(b), 'fr')), [players])

  const shown = useMemo(() => {
    const term = searchable(filters.query.trim())
    return players.filter((p) => (!filters.position || p.position === filters.position)
      && (!filters.league || p.league === filters.league)
      && (filters.cluster === '' || p.cluster === Number(filters.cluster))
      && (!term || searchable(`${p.name} ${p.club ?? ''}`).includes(term)))
  }, [players, filters])

  const select = (p: GalaxyPlayer | null, center = false) => {
    setParams(p ? { player: String(p.id) } : {}, { replace: true })
    if (p && center) setFocus({ playerId: p.id, nonce: Date.now() })
  }
  const patch = (next: Partial<typeof NO_FILTERS>) => setFilters((f) => ({ ...f, ...next }))
  const reset = () => setFilters(NO_FILTERS)
  const active = Object.values(filters).filter(Boolean).length
  const selected = players.find((p) => p.id === selectedId) ?? null
  const cluster = data?.clusters.find((c) => c.id === (selected ? selected.cluster : filters.cluster === '' ? NaN : Number(filters.cluster)))
  const listed = active > 0 ? shown.slice(0, 8) : []

  return (
    <>
      <PageHeader title="Explorer les styles de jeu"
        lead="Chaque point est un joueur. Plus deux points sont proches, plus les deux joueurs font la même chose sur le terrain." />

      {error ? <ErrorState onRetry={() => setReload((n) => n + 1)}>{error}</ErrorState> : !data ? <LoadingRows rows={1} className="h-[26rem]" label="Chargement de la carte" /> : (
        <>
          <FilterBar active={active} onReset={reset} summary={`${plural(shown.length, 'joueur')} sur la carte`}
            search={<label className="block"><span className="sh-label mb-1.5 block">Rechercher</span>
              <input type="search" className="sh-input" placeholder="Nom ou club" value={filters.query} onChange={(e) => patch({ query: e.target.value })} /></label>}>
            <Select label="Poste" className="md:w-36" value={filters.position} onChange={(position) => patch({ position })}>
              <option value="">Tous</option>{POSITION_ORDER.map((p) => <option key={p} value={p}>{positionsLabel(p)}</option>)}
            </Select>
            <Select label="Championnat" className="md:w-44" value={filters.league} onChange={(league) => patch({ league })}>
              <option value="">Tous</option>{leagues.map((l) => <option key={l} value={l}>{leagueLabel(l)}</option>)}
            </Select>
            <Select label="Groupe" className="md:w-56" value={filters.cluster} onChange={(c) => patch({ cluster: c })}>
              <option value="">Tous</option>
              {data.clusters.map((c) => <option key={c.id} value={c.id}>{clusterName(c.id)} : {clusterSummary(c)}</option>)}
              {data.noiseCount > 0 && <option value={-1}>Styles à part</option>}
            </Select>
          </FilterBar>

          <div className="grid items-start gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <GalaxyMap players={shown} allPlayers={players} selectedId={selectedId} focusRequest={focus} onSelect={select} onReset={reset} />
            <div className="grid content-start gap-9">
              {selected && <PlayerDetail player={selected} cluster={cluster} onClose={() => select(null)} />}
              {listed.length > 0 && (
                <Section id="trouves" title="Joueurs affichés">
                  <ul className="divide-y divide-line/20">
                    {listed.map((p) => (
                      <li key={p.id}><button type="button" aria-pressed={p.id === selectedId} onClick={() => select(p, true)} className="block w-full rounded px-1 py-2 text-left hover:bg-mist">
                        <span className="block truncate font-semibold">{p.name}</span><span className="block truncate text-note text-muted">{p.club}</span>
                      </button></li>
                    ))}
                  </ul>
                  {shown.length > listed.length && <p className="mt-2 text-note text-muted">Et {num(shown.length - listed.length)} de plus sur la carte.</p>}
                </Section>
              )}
              {!selected && (
                <Section id="lire" title="Lire la carte">
                  <ul className="grid gap-3 text-muted">
                    <li>Touchez un point pour voir le joueur. Glissez pour vous déplacer, zoomez avec la molette ou les boutons.</li>
                    <li>Haut, bas, gauche ou droite ne veulent rien dire : seule la distance compte. Aucune zone n’est meilleure qu’une autre.</li>
                    <li>Un groupe réunit des styles très proches. {plural(data.noiseCount, 'joueur')} n’en rejoignent aucun.</li>
                  </ul>
                  <details className="mt-4 text-note text-muted">
                    <summary className="cursor-pointer rounded font-medium text-fg">Comment la carte est calculée</summary>
                    <p className="mt-2">{num(players.length)} joueurs de champ avec au moins {num(data.minMinutes)} minutes et {data.features.length || 8} statistiques par 90 minutes. Projection UMAP, groupes HDBSCAN, version {data.modelVersion}. La valeur et l’âge n’entrent pas dans le calcul.</p>
                  </details>
                </Section>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
