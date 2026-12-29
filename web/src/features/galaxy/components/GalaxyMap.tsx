import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DeckGL from '@deck.gl/react'
import { OrthographicView, type OrthographicViewState, type PickingInfo, type ViewStateChangeParameters } from '@deck.gl/core'
import { ScatterplotLayer } from '@deck.gl/layers'
import { Button, cx } from '@/ui'
import {
  clusterName,
  formatMoneyCompact,
  leagueLabel,
  positionLabel,
  positionMeta,
  subPositionLabel,
} from '../format'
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
  return [rgb[0], rgb[1], rgb[2], player.cluster === -1 ? 130 : 228]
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

  // Picking a search result pans the map to that point without changing the zoom.
  const focusNonce = focusRequest?.nonce ?? null
  const focusPlayerId = focusRequest?.playerId ?? null
  useEffect(() => {
    if (focusNonce == null || focusPlayerId == null) return
    const target = allPlayers.find((player) => player.id === focusPlayerId)
    if (!target) return
    hasInteracted.current = true
    setViewState((previous) => (previous
      ? { ...previous, target: [target.x, target.y, 0] }
      : previous))
  }, [focusNonce, focusPlayerId, allPlayers])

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
      highlightColor: [255, 255, 255, 90],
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
      getLineColor: [255, 255, 255, 235],
      getLineWidth: 2,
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

  return (
    <div
      ref={containerRef}
      className="sh-galaxy-map relative h-[420px] w-full overflow-hidden rounded-xl border border-line/15 sm:h-[520px] xl:h-[620px]"
      role="region"
      aria-label="Carte interactive des profils de jeu"
    >
      {canInteract && (
        <DeckGL
          width={size.width}
          height={size.height}
          views={GALAXY_VIEW}
          viewState={viewState}
          layers={layers}
          onViewStateChange={handleViewStateChange}
          onClick={handleClick}
          getCursor={({ isHovering }) => (isHovering ? 'pointer' : 'grab')}
        />
      )}

      <div className="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line/15 bg-bg/80 px-3 py-2 text-[11px] text-muted backdrop-blur">
        {(['Attack', 'Midfield', 'Defender'] as const).map((position) => (
          <span key={position} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: positionMeta(position).hex }} aria-hidden="true" />
            {positionLabel(position)}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full border border-muted/80 bg-muted/25" aria-hidden="true" />
          Profil atypique
        </span>
      </div>

      <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-lg border border-line/15 bg-bg/85 shadow-lg shadow-black/20 backdrop-blur">
        <button
          type="button"
          className="grid h-9 w-9 place-items-center text-lg font-semibold text-fg transition hover:bg-raised disabled:opacity-40"
          onClick={() => zoomBy(0.6)}
          disabled={!canInteract}
          aria-label="Zoomer sur la carte"
          title="Zoomer"
        >
          +
        </button>
        <button
          type="button"
          className="grid h-9 w-9 place-items-center border-y border-line/15 text-lg font-semibold text-fg transition hover:bg-raised disabled:opacity-40"
          onClick={() => zoomBy(-0.6)}
          disabled={!canInteract}
          aria-label="Dézoomer sur la carte"
          title="Dézoomer"
        >
          −
        </button>
        <button
          type="button"
          className="grid h-9 w-9 place-items-center text-muted transition hover:bg-raised hover:text-fg disabled:opacity-40"
          onClick={recenter}
          disabled={!canInteract}
          aria-label="Recentrer la carte sur les joueurs affichés"
          title="Recentrer"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v4M12 17v4M3 12h4M17 12h4" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {players.length > 0 && viewState === null && (
        <p className="absolute inset-0 grid place-items-center text-sm text-muted">Préparation de la carte…</p>
      )}

      {players.length === 0 && allPlayers.length > 0 && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-bg/40 p-6 backdrop-blur-[2px]">
          <div className="max-w-sm rounded-xl border border-line/15 bg-surface/95 p-5 text-center shadow-xl shadow-black/30">
            <p className="font-semibold">Aucun joueur ne correspond à ces filtres.</p>
            <p className="mt-1 text-sm text-muted">Élargissez le poste, le championnat ou le groupe pour retrouver des points.</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={onReset}>Réinitialiser les filtres</Button>
          </div>
        </div>
      )}

      {allPlayers.length === 0 && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
          Aucun joueur n’est disponible dans la projection Galaxy.
        </div>
      )}

      <p className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-md bg-bg/70 px-2.5 py-1.5 text-[11px] text-muted backdrop-blur sm:block">
        Glisser pour déplacer · molette pour zoomer · cliquer un point pour l’épingler
      </p>
      <p className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-md bg-bg/70 px-2.5 py-1.5 text-[11px] text-muted backdrop-blur sm:hidden">
        Touchez un point pour l’épingler
      </p>

      {hover && (
        <div
          className={cx(
            'pointer-events-none absolute z-20 rounded-lg border border-line/25 bg-surface/95 p-3 shadow-xl shadow-black/40 backdrop-blur',
          )}
          style={{ left: tooltipLeft, top: tooltipTop, width: TOOLTIP_WIDTH }}
          role="tooltip"
        >
          <p className="truncate text-sm font-semibold">{hover.player.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {positionLabel(hover.player.position)}
            {subPositionLabel(hover.player.subPosition) ? ` · ${subPositionLabel(hover.player.subPosition)}` : ''}
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {[hover.player.club, hover.player.league ? leagueLabel(hover.player.league) : null].filter(Boolean).join(' · ') || 'Club et championnat non renseignés'}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/15 pt-2 text-[11px]">
            <span className="text-muted">{clusterName(hover.player.cluster)}</span>
            {formatMoneyCompact(hover.player.marketValue) && (
              <span className="tabular-nums text-fg">{formatMoneyCompact(hover.player.marketValue)}</span>
            )}
          </div>
        </div>
      )}

      {selectedPlayer && (
        <span className="sr-only" aria-live="polite">
          Joueur sélectionné : {selectedPlayer.name}.
        </span>
      )}
    </div>
  )
}
