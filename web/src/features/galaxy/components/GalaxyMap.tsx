import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DeckGL from '@deck.gl/react'
import { OrthographicView, type OrthographicViewState, type PickingInfo, type ViewStateChangeParameters } from '@deck.gl/core'
import { ScatterplotLayer } from '@deck.gl/layers'
import { leagueLabel, money, playerLine } from '@/lib/format'
import { Button } from '@/ui'
import { clusterName, POSITION_ORDER, positionMeta } from '../format'
import type { GalaxyPlayer } from '../types'

interface GalaxyMapProps {
  /** Points that pass the active filters. */
  players: GalaxyPlayer[]
  /** Full projection, used for the initial framing and recentering. */
  allPlayers: GalaxyPlayer[]
  selectedId: number | null
  /** Set when a player is picked from search so the map pans to that point. */
  focusRequest: { playerId: number; nonce: number } | null
  onSelect: (player: GalaxyPlayer | null) => void
  onReset: () => void
}

interface ViewState {
  target: [number, number, number]
  zoom: number
  minZoom: number
  maxZoom: number
}

interface HoverState {
  player: GalaxyPlayer
  x: number
  y: number
}

const GALAXY_VIEW = new OrthographicView({ id: 'galaxy', controller: true })
const TOOLTIP_WIDTH = 236

function fitView(points: GalaxyPlayer[], width: number, height: number): ViewState {
  if (!points.length || width <= 0 || height <= 0) {
    return { target: [0, 0, 0], zoom: 4, minZoom: 2.5, maxZoom: 9 }
  }
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const point of points) {
    if (point.x < minX) minX = point.x
    if (point.x > maxX) maxX = point.x
    if (point.y < minY) minY = point.y
    if (point.y > maxY) maxY = point.y
  }
  const pad = Math.max(28, Math.min(84, Math.min(width, height) * 0.11))
  const spanX = Math.max(maxX - minX, 1)
  const spanY = Math.max(maxY - minY, 1)
  const zoomX = Math.log2(Math.max(0.1, (width - pad * 2) / spanX))
  const zoomY = Math.log2(Math.max(0.1, (height - pad * 2) / spanY))
  const zoom = Number.isFinite(Math.min(zoomX, zoomY)) ? Math.min(zoomX, zoomY) : 4
  return {
    target: [(minX + maxX) / 2, (minY + maxY) / 2, 0],
    zoom,
    minZoom: zoom - 1.5,
    maxZoom: zoom + 5,
  }
}

function pointColor(player: GalaxyPlayer): [number, number, number, number] {
  const { rgb } = positionMeta(player.position)
  return [rgb[0], rgb[1], rgb[2], player.cluster === -1 ? 90 : 205]
}

/** deck.gl OrthographicView scatter map: pan, zoom, hover tooltip, click to pin a player. */
export function GalaxyMap({ players, allPlayers, selectedId, focusRequest, onSelect, onReset }: GalaxyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const hasInteracted = useRef(false)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [viewState, setViewState] = useState<ViewState | null>(null)
  const [hover, setHover] = useState<HoverState | null>(null)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    const measure = () => {
      const rect = node.getBoundingClientRect()
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Frame the full projection once the container is measured, and keep it framed on resize
  // until the user has panned or zoomed by himself.
  useEffect(() => {
    if (hasInteracted.current || !size.width || !size.height || !allPlayers.length) return
    setViewState(fitView(allPlayers, size.width, size.height))
  }, [allPlayers, size.width, size.height])

  useEffect(() => {
    if (hover && !players.some((player) => player.id === hover.player.id)) setHover(null)
  }, [players, hover])

  // Centre on the requested player once the map has a size (it may be asked before the first layout),
  // closer than the full view so that his neighbours can be told apart. Each request is handled once.
  const handledFocus = useRef(0)
  useEffect(() => {
    if (!focusRequest || !size.width || !size.height || handledFocus.current === focusRequest.nonce) return
    const player = allPlayers.find((p) => p.id === focusRequest.playerId)
    if (!player) return
    handledFocus.current = focusRequest.nonce
    hasInteracted.current = true
    setViewState((previous) => {
      const full = fitView(allPlayers, size.width, size.height)
      return { ...full, zoom: Math.max(previous?.zoom ?? 0, full.zoom + 1.5), target: [player.x, player.y, 0] }
    })
  }, [focusRequest, allPlayers, size.width, size.height])

  const handleViewStateChange = useCallback(({ viewState: next }: ViewStateChangeParameters<OrthographicViewState>) => {
    hasInteracted.current = true
    setViewState((previous) => {
      const base = previous ?? fitView(allPlayers, size.width, size.height)
      const target = Array.isArray(next.target) && next.target.length >= 2
        ? [next.target[0], next.target[1], 0] as [number, number, number]
        : base.target
      const zoom = typeof next.zoom === 'number' ? next.zoom : base.zoom
      return { ...base, target, zoom }
    })
  }, [allPlayers, size.width, size.height])

  const handleHover = useCallback((info: PickingInfo<GalaxyPlayer>) => {
    if (info.object) setHover({ player: info.object, x: info.x, y: info.y })
    else setHover(null)
  }, [])

  const handleClick = useCallback((info: PickingInfo<GalaxyPlayer>) => {
    onSelect(info.object ?? null)
  }, [onSelect])

  const layers = useMemo(() => {
    const selected = selectedId == null ? null : players.find((player) => player.id === selectedId) ?? null
    const scatter = new ScatterplotLayer<GalaxyPlayer>({
      id: 'galaxy-points',
      data: players,
      getPosition: (player) => [player.x, player.y],
      getFillColor: (player) => pointColor(player),
      getRadius: (player) => (player.cluster === -1 ? 4 : 5.5),
      radiusUnits: 'pixels',
      radiusMinPixels: 2,
      radiusMaxPixels: 10,
      stroked: false,
      pickable: true,
      autoHighlight: true,
      highlightColor: [255, 255, 255, 255],
      onHover: handleHover,
    })
    const halo = new ScatterplotLayer<GalaxyPlayer>({
      id: 'galaxy-selected',
      data: selected ? [selected] : [],
      getPosition: (player) => [player.x, player.y],
      getRadius: 12,
      radiusUnits: 'pixels',
      filled: false,
      stroked: true,
      getLineColor: [255, 255, 255, 255],
      getLineWidth: 2.5,
      lineWidthUnits: 'pixels',
      pickable: false,
    })
    return [scatter, halo]
  }, [players, selectedId, handleHover])

  const zoomBy = (delta: number) => {
    hasInteracted.current = true
    setViewState((previous) => {
      const base = previous ?? fitView(allPlayers, size.width, size.height)
      const zoom = Math.min(base.maxZoom, Math.max(base.minZoom, base.zoom + delta))
      return { ...base, zoom }
    })
  }

  const recenter = () => {
    hasInteracted.current = true
    setViewState(fitView(players.length ? players : allPlayers, size.width, size.height))
  }

  const selectedPlayer = selectedId == null ? null : players.find((player) => player.id === selectedId) ?? null
  const canInteract = players.length > 0 && viewState !== null
  const tooltipLeft = hover
    ? Math.max(8, Math.min(Math.max(8, size.width - TOOLTIP_WIDTH - 8), hover.x + 14))
    : 0
  const tooltipTop = hover ? Math.max(8, Math.min(Math.max(8, size.height - 132), hover.y - 18)) : 0

  const tool = 'grid h-11 w-11 place-items-center text-xl font-semibold hover:bg-mist disabled:opacity-40 sm:h-10 sm:w-10'

  return (
    <div>
      <div ref={containerRef} role="region" aria-label="Carte des styles de jeu"
        className="relative h-[26rem] w-full overflow-hidden rounded-panel bg-mist sm:h-[34rem] xl:h-[40rem] [&_canvas]:outline-none">
        {canInteract && (
          <DeckGL width={size.width} height={size.height} views={GALAXY_VIEW} viewState={viewState} layers={layers}
            onViewStateChange={handleViewStateChange} onClick={handleClick} getCursor={({ isHovering }) => (isHovering ? 'pointer' : 'grab')} />
        )}

        <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-control border border-line/40 bg-surface">
          <button type="button" className={tool} onClick={() => zoomBy(0.6)} disabled={!canInteract} aria-label="Zoomer">+</button>
          <button type="button" className={`${tool} border-y border-line/30`} onClick={() => zoomBy(-0.6)} disabled={!canInteract} aria-label="Dézoomer">−</button>
          <button type="button" className={tool} onClick={recenter} disabled={!canInteract} aria-label="Recentrer sur les joueurs affichés" title="Recentrer">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="4" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {players.length === 0 && (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
            <p className="font-semibold">Personne ne correspond à ces filtres.</p>
            <Button variant="secondary" size="sm" onClick={onReset}>Effacer les filtres</Button>
          </div>
        )}

        {hover && (
          <div role="tooltip" style={{ left: tooltipLeft, top: tooltipTop, width: TOOLTIP_WIDTH }}
            className="pointer-events-none absolute z-20 rounded-control border border-line/35 bg-surface px-3 py-2 text-note">
            <p className="font-semibold">{hover.player.name}</p>
            <p className="text-muted">{playerLine(hover.player)}{hover.player.league ? ` (${leagueLabel(hover.player.league)})` : ''}</p>
            <p>{clusterName(hover.player.cluster)}, {money(hover.player.marketValue)}</p>
          </div>
        )}
        {selectedPlayer && <span className="sr-only" aria-live="polite">Joueur choisi : {selectedPlayer.name}.</span>}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-note">
        {POSITION_ORDER.map((position) => (
          <li key={position} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: positionMeta(position).hex }} aria-hidden="true" />{positionMeta(position).label}</li>
        ))}
        <li className="inline-flex items-center gap-2 text-muted"><span className="h-2 w-2 rounded-full bg-muted/50" aria-hidden="true" />Plus pâle : style à part, hors groupe</li>
      </ul>
    </div>
  )
}
