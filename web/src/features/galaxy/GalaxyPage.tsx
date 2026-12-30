import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { twinsForPlayer } from '@/features/twins/api'
import type { TwinMatch } from '@/features/twins/types'
import { leagueLabel, num, plural, searchable } from '@/lib/format'
import { cx, ErrorState, Icon, PageSpinner, PHONE, PlayerPhoto, showToast, useMedia, WipeLines } from '@/ui'
import { galaxyErrorMessage, getGalaxy } from './api'
import { GalaxyMap, type Focus } from './components/GalaxyMap'
import { PlayerDetail } from './components/PlayerDetail'
import { buildZones, POSITION_ORDER, positionMeta, type Zone } from './format'
import { buildMatrix } from './matrix'
import type { GalaxyPlayer, GalaxyResponse } from './types'

/** Player Galaxy: every outfield player placed next to those who play like him. ?player=id opens on one of them. */
export function GalaxyPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = Number(params.get('player')) || null
  const [data, setData] = useState<GalaxyResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('')
  const [league, setLeague] = useState('')
  const [zone, setZone] = useState<Zone | null>(null)
  const [zoneView, setZoneView] = useState<'map' | 'matrix'>('map')
  const [focus, setFocus] = useState<Focus | null>(null)
  const [matches, setMatches] = useState<TwinMatch[] | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [zoneQuery, setZoneQuery] = useState('')
  const [resetNonce, setResetNonce] = useState(0)
  const phone = useMedia(PHONE)
  const frameRef = useRef<HTMLDivElement>(null)
  const [overlays, setOverlays] = useState<{ x: number; y: number; w: number; h: number }[]>([])

  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    getGalaxy(controller.signal)
      // drawn upside down on purpose: only distances matter, and this leaves the title's corner empty
      .then((d) => { if (!controller.signal.aborted) setData({ ...d, players: d.players.map((p) => ({ ...p, y: -p.y })) }) })
      .catch((e: unknown) => { if (!controller.signal.aborted) setError(galaxyErrorMessage(e)) })
    return () => controller.abort()
  }, [reload])

  const players = useMemo(() => data?.players ?? [], [data])
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const zones = useMemo(() => (data ? buildZones(data.clusters, data.players) : []), [data])
  const leagues = useMemo(() => [...new Set(players.map((p) => p.league).filter((l): l is string => !!l))].sort((a, b) => leagueLabel(a).localeCompare(leagueLabel(b), 'fr')), [players])
  const selected = selectedId === null ? null : byId.get(selectedId) ?? null

  const lit = useMemo(() => new Set(players.filter((p) => (!position || p.position === position) && (!league || p.league === league)).map((p) => p.id)), [players, position, league])
  const hits = useMemo(() => {
    const term = searchable(query.trim())
    return term.length < 2 ? [] : players.filter((p) => searchable(`${p.name} ${p.club ?? ''}`).includes(term)).sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0)).slice(0, 6)
  }, [players, query])

  // the chosen player's twins come from the same engine as the Statistical Twin page
  useEffect(() => {
    setMatches(null)
    if (!selected) return
    let live = true
    twinsForPlayer(selected.id, { excludeOwnClub: false }, 5).then((r) => live && setMatches(r.twins)).catch(() => live && setMatches([]))
    return () => { live = false }
  }, [selected])
  const twins = useMemo(() => (matches ?? []).map((m) => byId.get(m.player.id ?? -1)).filter((p): p is GalaxyPlayer => !!p && p.id !== selectedId), [matches, byId, selectedId])

  // go to him, then widen just enough to hold his twins
  useEffect(() => {
    if (!data || selectedId === null) return
    if (!selected) { showToast('Ce joueur n’est pas sur la carte : il lui manque des minutes ou des statistiques.'); return }
    if (matches === null) return
    const all = [selected, ...twins]
    const xs = all.map((p) => p.x)
    const ys = all.map((p) => p.y)
    const spread = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 1.6, 0.8)
    setFocus({ x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, closer: Math.min(3, Math.max(0.2, Math.log2((phone ? 8 : 7) / spread))), nonce: Date.now() })
  }, [data, selectedId, selected, matches, twins, phone])

  const select = (p: GalaxyPlayer | null) => {
    setQuery('')
    setZone(null)
    setZoneView('map')
    setParams(p ? { player: String(p.id) } : {}, { replace: true })
  }
  const pickZone = (z: Zone) => {
    if (zone?.id === z.id) { setZone(null); setZoneView('map'); return }
    setZone(z)
    // in the abilities matrix, picking another zone keeps the same dimension open
    if (zoneView !== 'matrix') setZoneView('map')
    setFocus({ x: z.x, y: z.y, closer: 1.1, nonce: Date.now() })
  }
  const clearZone = () => { setZone(null); setZoneView('map') }
  const filtered = Boolean(position || league)
  const inMatrix = Boolean(zone && !selected && zoneView === 'matrix')
  const zoneMembers = useMemo(() => (zone ? players.filter((p) => p.cluster === zone.id && lit.has(p.id)).sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0)) : []), [zone, players, lit])
  const matrix = useMemo(() => (inMatrix && zone ? buildMatrix(zone, zoneMembers, phone) : null), [inMatrix, zone, zoneMembers, phone])
  const inset = useMemo(() => {
    if (inMatrix) return phone ? { left: 12, right: 12, top: 12, bottom: 92 } : { left: 360, right: 32, top: 32, bottom: 72 }
    if (phone) {
      if (selected) return { left: 12, right: 12, top: 110, bottom: 336 }
      return { left: 12, right: 12, top: 96, bottom: zone ? 176 : 96 }
    }
    if (selected) return { left: 28, right: 388, top: 150, bottom: 64 }
    return { left: 360, right: 32, top: 32, bottom: 72 }
  }, [inMatrix, phone, selected, zone])
  const shownZones = useMemo(() => (zoneQuery.trim() ? zones.filter((z) => z.name.toLowerCase().includes(zoneQuery.trim().toLowerCase())) : zones).slice(0, 12), [zones, zoneQuery])
  // the map draws its names and flies to a player around these boxes: they are the space the panels really take
  useEffect(() => {
    const root = frameRef.current
    if (!root) return
    let raf = 0
    const measure = () => {
      raf = 0
      const base = root.getBoundingClientRect()
      const next: { x: number; y: number; w: number; h: number }[] = []
      root.querySelectorAll<HTMLElement>('[data-galaxy-overlay]').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) return
        next.push({ x: Math.round(r.left - base.left), y: Math.round(r.top - base.top), w: Math.round(r.width), h: Math.round(r.height) })
      })
      setOverlays((prev) => {
        const same = prev.length === next.length && prev.every((r, i) => r.x === next[i].x && r.y === next[i].y && r.w === next[i].w && r.h === next[i].h)
        return same ? prev : next
      })
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure) }
    const ro = new ResizeObserver(schedule)
    ro.observe(root)
    root.querySelectorAll<HTMLElement>('[data-galaxy-overlay]').forEach((el) => ro.observe(el))
    schedule()
    window.addEventListener('resize', schedule)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', schedule) }
  }, [data, selected, zone, zoneView, inMatrix, phone, listOpen, query, zoneQuery, position, league, filtered, zoneMembers.length, matches])

  const reset = () => {
    setQuery(''); setPosition(''); setLeague(''); setZone(null); setZoneView('map'); setMatches(null); setResetNonce((n) => n + 1)
    if (selectedId !== null) setParams({}, { replace: true })
  }
  const resetView = () => { setQuery(''); setPosition(''); setLeague(''); setZone(null); setZoneView('map'); setResetNonce((n) => n + 1); if (selectedId !== null) setParams({}, { replace: true }) }
  const chip = (on: boolean) => cx('flex h-9 items-center gap-2 rounded-full px-3 text-note font-bold transition-colors', on ? 'bg-fg text-bg' : 'bg-mist/90 hover:bg-raised')

  return (
    <div ref={frameRef} className="relative h-[calc(100dvh-8rem)] min-h-[30rem] overflow-hidden bg-[radial-gradient(90%_80%_at_55%_45%,#16223f_0%,rgb(var(--sh-bg))_70%)] md:h-[calc(100dvh-4rem)]">
      {error ? <div className="p-6"><ErrorState onRetry={() => setReload((n) => n + 1)}>{error}</ErrorState></div> : !data ? <PageSpinner label="La carte se dessine…" /> : (
        <GalaxyMap players={players} zones={zones} lit={lit} filtered={filtered} zone={zone?.id ?? null} selected={selected} twins={twins} focus={focus} resetNonce={resetNonce} inset={inset} blocked={overlays} matrix={matrix} onSelect={select} onZone={pickZone} />
      )}

      {!inMatrix && <div data-galaxy-overlay className="pointer-events-none absolute inset-x-4 top-4 z-30 md:left-10 md:right-auto md:top-7 md:w-[25rem]">
        <h1 className={cx('is-in font-black leading-[0.86] tracking-[-0.05em] text-[clamp(2.25rem,5vw,5rem)]', phone && selected && 'sr-only')}><WipeLines lines={['Player Galaxy']} /></h1>
        {data && (
          <div className="pointer-events-auto mt-3 md:mt-4">
            {!selected && <p className="hidden max-w-sm text-muted md:block">{num(players.length)} joueurs. Deux points voisins font la même chose sur le terrain. Cliquez sur une zone ou sur un joueur.</p>}
            <div className="relative mt-3">
              <label className="sr-only" htmlFor="galaxy-search">Chercher un joueur ou un club sur la carte</label>
              <input id="galaxy-search" type="search" autoComplete="off" className="sh-input !rounded-full !px-4" placeholder="Trouver un joueur sur la carte" value={query} onChange={(e) => setQuery(e.target.value)} />
              {query.trim().length >= 2 && (
                <ul data-galaxy-overlay className="absolute inset-x-0 top-12 rounded-2xl bg-surface p-1.5 shadow-xl shadow-black/50" aria-label="Joueurs trouvés">
                  {hits.length === 0 && <li className="px-3 py-2 text-note text-muted">Personne de ce nom sur la carte. Les gardiens et les joueurs à moins de {num(data.minMinutes)} minutes n’y sont pas.</li>}
                  {hits.map((p) => (
                    <li key={p.id}><button type="button" onClick={() => select(p)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-raised">
                      <PlayerPhoto id={p.id} name={p.name} size="sm" /><span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span><span className="truncate text-note text-muted">{p.club}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </div>
            {!selected && <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par poste">
              {POSITION_ORDER.map((p) => (
                <button key={p} type="button" aria-pressed={position === p} onClick={() => setPosition(position === p ? '' : p)} className={chip(position === p)}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: positionMeta(p).hex }} aria-hidden="true" />{positionMeta(p).label}
                </button>
              ))}
              <select aria-label="Championnat" value={league} onChange={(e) => setLeague(e.target.value)} className={cx(chip(Boolean(league)), 'cursor-pointer border-0 pr-2')}>
                <option value="">Tous les championnats</option>{leagues.map((l) => <option key={l} value={l}>{leagueLabel(l)}</option>)}
              </select>
            </div>}
            {filtered && !selected && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p className="text-note font-semibold" aria-live="polite">{plural(zone ? zoneMembers.length : lit.size, 'joueur allumé', 'joueurs allumés')}</p>
                <button type="button" onClick={resetView} className="text-note font-semibold text-accent hover:underline">Réinitialiser</button>
              </div>
            )}
            {phone && !selected && data && (
              <button type="button" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen}
                className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-note font-bold text-bg">
                {listOpen ? 'Masquer la liste' : `Voir les joueurs (${lit.size})`}
              </button>
            )}
          </div>
        )}
      </div>}

      {inMatrix && !phone && zone && (
        <div data-galaxy-overlay className="pointer-events-none absolute left-10 top-7 z-30 w-[19rem]">
          <p className="text-note font-bold text-accent">Player Galaxy · {zone.name}</p>
          <h1 className="mt-1 font-display text-[2.5rem] font-black leading-[0.88] tracking-[-0.045em]">Matrice des forces</h1>
          <p className="mt-3 text-note text-muted">Chaque étoile est un joueur de la zone, placé dans son domaine. Plus elle s’éloigne du centre, plus elle domine les deux statistiques de ce domaine.</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-note text-muted" aria-label="Couleur des étoiles par poste">
            {POSITION_ORDER.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: positionMeta(p).hex }} aria-hidden="true" />{positionMeta(p).label}</span>
            ))}
          </div>
        </div>
      )}

      {zone && !selected && phone && !inMatrix && (
        <div data-galaxy-overlay className="absolute bottom-4 left-4 right-40 z-20 rounded-2xl bg-accent p-4 text-bg" aria-live="polite">
          <p className="font-display text-2xl font-black leading-none tracking-[-0.04em]">{zone.name}</p>
          <p className="mt-1.5 text-note font-medium">{plural(zone.size, 'joueur')}. {zone.text}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setListOpen(false); setZoneView('matrix') }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-bg px-3 text-note font-bold text-fg transition-colors hover:bg-mist">
              Comparer les joueurs<Icon name="compare" className="h-4 w-4" />
            </button>
            <button type="button" onClick={clearZone} className="h-9 rounded-full px-2 text-note font-bold text-bg underline decoration-1 underline-offset-2">
              Tout rallumer
            </button>
          </div>
        </div>
      )}

      {zone && !selected && phone && inMatrix && (
        <div data-galaxy-overlay className="absolute bottom-4 left-4 right-40 z-20 flex items-center gap-2 rounded-2xl bg-accent px-3 py-2 text-bg" aria-live="polite">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-black leading-tight tracking-[-0.03em]">{zone.name}</p>
            <p className="truncate text-[0.68rem] font-semibold opacity-80">Matrice · plus loin du centre = plus fort</p>
          </div>
          <button type="button" onClick={() => setZoneView('map')}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-bg px-2.5 text-note font-bold text-fg transition-colors hover:bg-mist">
            <Icon name="back" className="h-3.5 w-3.5" />Carte
          </button>
        </div>
      )}

      {phone && listOpen && !selected && !inMatrix && (
        <div data-galaxy-overlay className="absolute inset-x-3 bottom-3 top-40 z-20 flex flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl shadow-black/50">
          <div className="flex items-center justify-between gap-2 border-b border-line/20 px-4 py-2.5">
            <span className="font-semibold">Joueurs allumés ({lit.size})</span>
            <button type="button" onClick={() => setListOpen(false)} aria-label="Fermer la liste" className="grid h-8 w-8 place-items-center rounded-full bg-mist"><Icon name="close" className="h-4 w-4" /></button>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-2">
            {players.filter((p) => lit.has(p.id)).sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0)).slice(0, 60).map((p) => (
              <li key={p.id}><button type="button" onClick={() => { setListOpen(false); select(p) }} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-mist">
                <PlayerPhoto id={p.id} name={p.name} size="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block truncate text-note text-muted">{p.club} · {p.subPosition ?? p.position}</span></span>
              </button></li>
            ))}
          </ul>
        </div>
      )}

      {data && !selected && !phone && (
        <aside data-galaxy-overlay className="absolute bottom-6 left-10 z-20 flex max-h-[calc(100%-26.5rem)] w-72 flex-col rounded-2xl bg-surface/95 p-3 shadow-xl shadow-black/40 backdrop-blur" aria-label="Zones de la carte">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-base font-bold">Zones</h2>
            {(zone || filtered) && <button type="button" onClick={reset} className="text-note font-semibold text-accent hover:underline">Réinitialiser</button>}
          </div>
          <input type="search" value={zoneQuery} onChange={(e) => setZoneQuery(e.target.value)} aria-label="Chercher une zone" placeholder="Chercher une zone…" className="sh-input !mt-2 !h-8 shrink-0 !text-note" />
          {zone && (
            <div className="mt-2 shrink-0 rounded-xl bg-accent p-2.5 text-bg">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display text-xl font-black leading-none tracking-[-0.04em]">{zone.name}</p>
                <button type="button" onClick={clearZone} className="shrink-0 text-note font-bold underline decoration-1 underline-offset-2">Tout rallumer</button>
              </div>
              <p className="mt-1.5 text-note font-medium leading-snug">{plural(zone.size, 'joueur')}. {zone.text}</p>
              <button type="button" onClick={() => setZoneView(zoneView === 'matrix' ? 'map' : 'matrix')}
                className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-bg px-3 text-note font-bold text-fg transition-colors hover:bg-mist">
                {zoneView === 'matrix' ? 'Retour à la carte' : 'Comparer les joueurs'}
                <Icon name={zoneView === 'matrix' ? 'back' : 'compare'} className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="mt-2 min-h-0 overflow-y-auto">
            <ul>
              {shownZones.map((z) => (
                <li key={z.id}>
                  <button type="button" onClick={() => pickZone(z)} aria-pressed={zone?.id === z.id}
                    className={cx('flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-note', zone?.id === z.id ? 'bg-accent text-bg' : 'hover:bg-mist')}>
                    <span className="truncate font-semibold">{z.name}</span><span className="shrink-0 opacity-80">{z.size}</span>
                  </button>
                </li>
              ))}
              {shownZones.length === 0 && <li className="px-2 py-2 text-note text-muted">Aucune zone de ce nom.</li>}
            </ul>
            {zone && zoneMembers.length > 0 && (
              <div className="mt-2 border-t border-line/20 pt-2">
                <p className="px-1 text-note text-muted">Les plus valués de la zone</p>
                <ul className="mt-1">
                  {zoneMembers.slice(0, 5).map((p) => (
                    <li key={p.id}><button type="button" onClick={() => select(p)} className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-note hover:bg-mist">
                      <PlayerPhoto id={p.id} name={p.name} size="sm" /><span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                    </button></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      )}

      {selected && (
        <div data-galaxy-overlay className="absolute inset-x-3 bottom-3 z-20 flex max-h-[20rem] flex-col md:inset-x-auto md:bottom-6 md:right-6 md:top-6 md:max-h-none md:w-[21.5rem]">
          <PlayerDetail player={selected} zone={zones.find((z) => z.id === selected.cluster)} twins={matches} onPick={(id) => { const p = byId.get(id); if (p) select(p) }} onClose={() => select(null)} />
        </div>
      )}

      {data && !zone && !selected && !phone && (
        <details data-galaxy-overlay className="absolute bottom-6 left-[21rem] z-20 max-w-sm text-note text-muted">
          <summary className="cursor-pointer rounded font-semibold text-fg">Comment la carte est calculée</summary>
          <p className="mt-2 rounded-2xl bg-surface p-4">Joueurs de champ avec au moins {num(data.minMinutes)} minutes et {data.features.length || 8} statistiques par 90 minutes. Projection UMAP, zones trouvées par HDBSCAN, version {data.modelVersion}. {plural(data.noiseCount, 'joueur')} plus pâles n’entrent dans aucune zone. Seule la distance compte : haut et bas ne veulent rien dire. La valeur et l’âge ne sont pas utilisés.</p>
        </details>
      )}

    </div>
  )
}
