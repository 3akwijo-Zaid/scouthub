import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DeckGL from '@deck.gl/react'
import { OrthographicView, type OrthographicViewState, type PickingInfo, type ViewStateChangeParameters } from '@deck.gl/core'
import { LineLayer, ScatterplotLayer } from '@deck.gl/layers'
import { spotFor } from '@/features/players/roles'
import { money, num, playerLine } from '@/lib/format'
import { cx, depth, Icon, PlayerPhoto, Scene, useCalm } from '@/ui'
import { positionMeta, type Zone } from '../format'
import { FAMILIES, MATRIX_PAD, matrixGrid, type GalaxyMatrix } from '../matrix'
import { METRICS, type GalaxyPlayer } from '../types'

export interface Focus {
  x: number
  y: number
  /** Zoom steps on top of the full view. */
  closer: number
  nonce: number
}

interface GalaxyMapProps {
  players: GalaxyPlayer[]
  zones: Zone[]
  /** Players that pass the filters; the others stay on the map, dimmed. */
  lit: Set<number>
  filtered: boolean
  zone: number | null
  selected: GalaxyPlayer | null
  /** Statistical Twins of the selected player that are on the map, closest first. */
  twins: GalaxyPlayer[]
  focus: Focus | null
  /** Bumped to return to the full map view. */
  resetNonce: number
  /** Space covered by the panels, so that the map and a chosen player stay in the visible part. */
  inset: { left: number; right: number; bottom: number; top: number }
  /** The boxes the panels actually occupy on screen; names are not drawn underneath them. */
  blocked: { x: number; y: number; w: number; h: number }[]
  /** When set, the stars of this zone rearrange into the four-family strengths matrix. */
  matrix: GalaxyMatrix | null
  onSelect: (player: GalaxyPlayer | null) => void
  onZone: (zone: Zone) => void
}

interface Camera {
  x: number
  y: number
  zoom: number
}

const VIEW = new OrthographicView({ id: 'galaxy', controller: { doubleClickZoom: false } })
const METRIC_LABEL = new Map(METRICS.map((m) => [m.key, m.label]))

/** Light adds up where players are dense, as in a photo of the sky. */
const GLOW = { depthWriteEnabled: false, blendColorOperation: 'add', blendColorSrcFactor: 'src-alpha', blendColorDstFactor: 'one', blendAlphaOperation: 'add', blendAlphaSrcFactor: 'one', blendAlphaDstFactor: 'one' } as const

/** Full-screen map of playing styles: named zones, a face for whoever is chosen, lines to his twins. */
export function GalaxyMap({ players, zones, lit, filtered, zone, selected, twins, focus, resetNonce, inset, blocked, matrix, onSelect, onZone }: GalaxyMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [camera, setCamera] = useState<Camera | null>(null)
  const [hover, setHover] = useState<{ player: GalaxyPlayer; x: number; y: number } | null>(null)
  const [landed, setLanded] = useState(false)
  const [broken, setBroken] = useState(false)
  const moved = useRef(false)
  const flight = useRef(0)
  const calm = useCalm()

  useEffect(() => {
    const node = box.current
    if (!node) return
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => { observer.disconnect(); cancelAnimationFrame(flight.current) }
  }, [])

  const full = useMemo<Camera | null>(() => {
    if (!size.width || !size.height || players.length === 0) return null
    const xs = players.map((p) => p.x)
    const ys = players.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const w = Math.max(80, size.width - inset.left - inset.right)
    const h = Math.max(80, size.height - inset.top - inset.bottom)
    const scale = Math.min(w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0))
    // center the whole map in the free rectangle left by the panels
    const cx = inset.left + w / 2
    const cy = inset.top + h / 2
    return { x: (x0 + x1) / 2 - (cx - size.width / 2) / scale, y: (y0 + y1) / 2 - (cy - size.height / 2) / scale, zoom: Math.log2(scale) }
  }, [players, size, inset])

  // the abilities matrix has its own square framing, padded for the titles and leader names
  const matrixView = useMemo<Camera | null>(() => {
    if (!matrix || !size.width || !size.height) return null
    const w = Math.max(80, size.width - inset.left - inset.right)
    const h = Math.max(80, size.height - inset.top - inset.bottom)
    const worldW = (matrix.side + MATRIX_PAD) * 2
    const worldH = (matrix.sideY + MATRIX_PAD) * 2
    const scale = Math.min(w / worldW, h / worldH)
    const cx = inset.left + w / 2
    const cy = inset.top + h / 2
    return {
      x: matrix.center.x - (cx - size.width / 2) / scale,
      y: matrix.center.y - (cy - size.height / 2) / scale,
      zoom: Math.log2(scale),
    }
  }, [matrix, size, inset])

  // returning from the matrix lands on the focused zone instead of the whole map
  const zoneCamera = useMemo<Camera | null>(() => {
    const target = zone != null ? zones.find((z) => z.id === zone) : null
    if (!target || !full) return null
    const zoom = full.zoom + 1.1
    const scale = 2 ** zoom
    return {
      x: target.x + (inset.right - inset.left) / 2 / scale,
      y: target.y + (inset.bottom - inset.top) / 2 / scale,
      zoom,
    }
  }, [zone, zones, full, inset])

  // framed on the whole map until the user moves it himself
  useEffect(() => { if (full && !moved.current) setCamera(full) }, [full])

  // the players leave their position on the pitch and settle by style, once
  useEffect(() => {
    if (!full || landed) return
    const timer = setTimeout(() => setLanded(true), calm ? 0 : 350)
    return () => clearTimeout(timer)
  }, [full, landed, calm])

  const fly = useCallback((to: Camera) => {
    moved.current = true
    cancelAnimationFrame(flight.current)
    setCamera((from) => {
      if (!from || calm) return to
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 900)
        const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
        setCamera({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, zoom: from.zoom + (to.zoom - from.zoom) * e })
        if (k < 1) flight.current = requestAnimationFrame(step)
      }
      flight.current = requestAnimationFrame(step)
      return from
    })
  }, [calm])

  // entering, changing zone inside, or leaving the matrix dimension
  const wasMatrix = useRef(false)
  useEffect(() => {
    if (matrixView) {
      wasMatrix.current = true
      fly(matrixView)
    } else if (wasMatrix.current) {
      wasMatrix.current = false
      if (zoneCamera) fly(zoneCamera)
      else if (full) fly(full)
    }
  }, [matrixView, zoneCamera, full, fly])

  useEffect(() => {
    if (resetNonce === 0 || !full) return
    moved.current = false
    fly(full)
    // only when the reset button is pressed
  }, [resetNonce])

  // go to what was asked once the map has a size; each request is handled once
  const handled = useRef(0)
  useEffect(() => {
    if (!focus || !full || handled.current === focus.nonce) return
    handled.current = focus.nonce
    if (matrix) return // the matrix effect frames the zone while this dimension is open
    const zoom = full.zoom + focus.closer
    const scale = 2 ** zoom
    fly({ x: focus.x + (inset.right - inset.left) / 2 / scale, y: focus.y + (inset.bottom - inset.top) / 2 / scale, zoom })
  }, [focus, full, fly, inset, matrix])

  const onView = useCallback(({ viewState }: ViewStateChangeParameters<OrthographicViewState>) => {
    cancelAnimationFrame(flight.current)
    moved.current = true
    const target = viewState.target as number[] | undefined
    setCamera((c) => ({ x: target?.[0] ?? c?.x ?? 0, y: target?.[1] ?? c?.y ?? 0, zoom: typeof viewState.zoom === 'number' ? viewState.zoom : c?.zoom ?? 4 }))
  }, [])

  const home = useMemo(() => {
    // where each player stands on a pitch drawn over the map, with a little disorder
    if (!full) return new Map<number, [number, number]>()
    const scale = 2 ** full.zoom
    const w = size.width / scale
    const h = size.height / scale
    return new Map(players.map((p): [number, [number, number]] => {
      const s = spotFor(p.subPosition) ?? { x: 50, y: 50 }
      const jitter = (n: number) => (((p.id * n) % 997) / 997 - 0.5)
      return [p.id, [full.x + ((s.x - 50) / 100 + jitter(7919) * 0.12) * w * 0.8, full.y + ((s.y - 50) / 100 + jitter(104729) * 0.16) * h * 0.72]]
    }))
  }, [players, full, size])

  const keep = useMemo(() => new Set([selected?.id, ...twins.map((t) => t.id)]), [selected, twins])

  const layers = useMemo(() => {
    const alpha = (p: GalaxyPlayer) => {
      if (matrix) return matrix.stars.has(p.id) ? 255 : 12
      if (selected) return keep.has(p.id) ? 255 : 46
      if (zone !== null) return p.cluster === zone && lit.has(p.id) ? 255 : 28
      if (filtered) return lit.has(p.id) ? 255 : 26
      return p.cluster === -1 ? 95 : 210
    }
    const color = (p: GalaxyPlayer, a: number): [number, number, number, number] => [...positionMeta(p.position).rgb, a]
    const position = (p: GalaxyPlayer): [number, number] => {
      const star = matrix?.stars.get(p.id)
      if (star) return [star.x, star.y]
      if (matrix) return [p.x, p.y]
      return landed ? [p.x, p.y] : home.get(p.id) ?? [p.x, p.y]
    }
    const radius = (p: GalaxyPlayer) => {
      const star = matrix?.stars.get(p.id)
      if (star) return (matrix!.leaderIds.has(p.id) ? 5.4 : 4.5) * (size.width < 768 ? 0.68 : 1)
      return (p.cluster === -1 ? 3 : 4) * (size.width < 768 ? 0.62 : 1)
    }
    const small = size.width < 768
    const why = [selected?.id, zone, filtered, lit, twins]
    const common = {
      data: players,
      getPosition: position,
      radiusUnits: 'pixels' as const,
      transitions: calm ? undefined : { getPosition: { duration: 1500, easing: (t: number) => 1 - (1 - t) ** 3 }, getFillColor: 320 },
    }
    const grid = matrix ? matrixGrid(matrix) : []
    return [
      new LineLayer<{ source: [number, number]; target: [number, number]; strong: boolean }>({
        id: 'matrix-grid', data: grid, getSourcePosition: (d) => d.source, getTargetPosition: (d) => d.target,
        getColor: (d) => (d.strong ? [138, 156, 196, 76] : [138, 156, 196, 34]), getWidth: (d) => (d.strong ? 1.5 : 1), widthUnits: 'pixels',
      }),
      new ScatterplotLayer<GalaxyPlayer>({
        ...common, id: 'glow', getRadius: small ? 7 : 13, getFillColor: (p) => color(p, alpha(p) * 0.09), parameters: GLOW,
        updateTriggers: { getPosition: [landed, home, matrix], getFillColor: [why, matrix] },
      }),
      new LineLayer<GalaxyPlayer>({
        id: 'links', data: selected ? twins : [], getSourcePosition: () => [selected?.x ?? 0, selected?.y ?? 0], getTargetPosition: (t) => [t.x, t.y],
        getColor: [34, 197, 94, 220], getWidth: 2, widthUnits: 'pixels',
      }),
      new ScatterplotLayer<GalaxyPlayer>({
        ...common, id: 'players', getRadius: radius, getFillColor: (p) => color(p, alpha(p)),
        pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 255],
        updateTriggers: { getPosition: [landed, home, matrix], getFillColor: [why, matrix], getRadius: [matrix, size.width] },
      }),
    ]
  }, [players, selected, twins, zone, filtered, lit, landed, home, calm, keep, size.width, matrix])

  const at = (x: number, y: number) => {
    const scale = 2 ** (camera?.zoom ?? 0)
    return { left: (x - (camera?.x ?? 0)) * scale + size.width / 2, top: (y - (camera?.y ?? 0)) * scale + size.height / 2 }
  }
  const phone = size.width < 768

  // the biggest zones are named first; a name that would cover another or a panel waits for the user to move the map
  const named: { zone: Zone; left: number; top: number; half: number }[] = []
  const around = phone ? 11 : 15
  const covered = (left: number, top: number, half: number) => blocked.some((r) => left + half > r.x - 6 && left - half < r.x + r.w + 6 && top + around > r.y - 6 && top - around < r.y + r.h + 6)
  for (const z of [...zones].sort((a, b) => Number(b.id === zone) - Number(a.id === zone) || b.size - a.size)) {
    const spot = at(z.x, z.y)
    const top = spot.top
    const half = z.name.length * (phone ? 3.1 : 4.6) + 14
    // a name cut by the edge of the screen slides back in; one far outside stays outside
    const left = spot.left > 0 && spot.left < size.width ? Math.min(size.width - half - 4, Math.max(half + 4, spot.left)) : spot.left
    if (covered(left, top, half)) continue
    if (!named.some((n) => Math.abs(n.left - left) < n.half + half && Math.abs(n.top - top) < (phone ? 24 : 32))) named.push({ zone: z, left, top, half })
  }

  // faces that would hide each other are pushed apart; the line still ends at the true place
  const faces = selected ? [selected, ...twins].map((p) => ({ player: p, ...at(p.x, p.y) })) : []
  for (let round = 0; round < 12; round++) {
    faces.forEach((a, i) => faces.slice(i + 1).forEach((b) => {
      const dx = (b.left - a.left) / 1.5 // names are wider than faces
      const dy = b.top - a.top
      const min = a.player === selected ? 88 : 74
      const d = Math.hypot(dx, dy)
      if (d >= min) return
      const [ux, uy] = d > 1 ? [dx / d, dy / d] : [0, 1]
      const push = (min - d) / (a.player === selected ? 1 : 2)
      b.left += ux * push * 1.5
      b.top += uy * push
      if (a.player !== selected) { a.left -= ux * push * 1.5; a.top -= uy * push }
    }))
  }

  const zoomBy = (delta: number) => camera && full && fly({ ...camera, zoom: Math.min(full.zoom + 5, Math.max(full.zoom - 1, camera.zoom + delta)) })
  const tool = 'grid h-11 w-11 place-items-center text-xl font-bold hover:bg-accent hover:text-bg'

  return (
    <div ref={box} role="region" aria-label="Carte des styles de jeu" className="absolute inset-0 overflow-hidden bg-[radial-gradient(90%_80%_at_55%_45%,#16223f_0%,rgb(var(--sh-bg))_70%)] [&_canvas]:outline-none">
      <Scene className="absolute inset-0"><span className="sh-depth sh-dust absolute -inset-10" style={depth(26)} /><span className="sh-depth sh-dust absolute -inset-16 opacity-60 [background-size:310px_310px]" style={depth(52)} /></Scene>
      {camera && full && !broken && (
        <DeckGL width={size.width} height={size.height} views={VIEW} layers={layers} pickingRadius={8}
          viewState={{ target: [camera.x, camera.y, 0], zoom: camera.zoom, minZoom: full.zoom - 1, maxZoom: full.zoom + 5 }}
          onViewStateChange={onView} getCursor={({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab')}
          onHover={(i: PickingInfo<GalaxyPlayer>) => {
            const p = i.object
            if (matrix) setHover(p && matrix.stars.has(p.id) ? { player: p, x: i.x, y: i.y } : null)
            else setHover(p ? { player: p, x: i.x, y: i.y } : null)
          }}
          onClick={(i: PickingInfo<GalaxyPlayer>) => {
            if (matrix) {
              if (i.object && matrix.stars.has(i.object.id)) onSelect(i.object)
              return
            }
            onSelect(i.object ?? null)
          }}
          onError={(e) => { if (/webgl|context|adapter/i.test(e.message)) setBroken(true) }} />
      )}
      {broken && (
        <p className="absolute inset-0 grid place-items-center p-8 text-center text-lg">
          <span className="max-w-md">Votre navigateur ne peut pas dessiner la carte (WebGL est désactivé). Activez l’accélération graphique dans ses réglages, ou cherchez un joueur depuis la page Joueurs.</span>
        </p>
      )}

      {!matrix && landed && camera && named.map(({ zone: z, left, top }) => {
        const off = selected !== null || (zone !== null && zone !== z.id)
        return (
          <button key={z.id} type="button" style={{ left, top }} onClick={() => onZone(z)} aria-pressed={zone === z.id} aria-label={`${z.name}, ${z.size} joueurs`} disabled={selected !== null}
            className={cx('absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-bg/65 px-3 py-1 font-display font-black tracking-[-0.03em] transition-[font-stretch,opacity,background-color,color] duration-300 [font-stretch:72%] hover:z-10 hover:bg-fg hover:text-bg hover:[font-stretch:118%]',
              phone ? 'text-xs' : 'text-lg', off && 'pointer-events-none opacity-0', zone === z.id && '!bg-accent !text-bg')}>
            {z.name}
          </button>
        )
      })}

      {selected && camera && [...faces].reverse().map(({ player: p, left, top }) => {
        const main = p.id === selected.id
        return (
          <button key={p.id} type="button" style={{ left, top }} onClick={() => onSelect(p)} aria-label={main ? `${p.name}, joueur choisi` : `${p.name}, Statistical Twin de ${selected.name}`}
            className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center hover:z-20">
            <PlayerPhoto id={p.id} name={p.name} size="lg" className={cx('ring-[3px] transition-transform duration-200 group-hover:scale-110', main ? '!h-20 !w-20 ring-fg' : '!h-12 !w-12 ring-accent')} />
            <span className={cx('relative -mt-2 whitespace-nowrap rounded-full px-2 text-xs font-bold leading-5', main ? 'bg-fg text-bg' : 'bg-accent text-bg')}>{p.name}</span>
          </button>
        )
      })}

      {matrix && camera && (
        <>
          {FAMILIES.map((fam) => {
            const spot = at(matrix.center.x + fam.sx * matrix.side * 0.5, matrix.center.y + fam.sy * (matrix.sideY + 0.18))
            // on phones the labels sit in their own half of the map so the two columns never touch
            const mid = size.width < 768 ? at(matrix.center.x, matrix.center.y) : null
            const style = mid
              ? { left: mid.left + fam.sx * 6, top: spot.top, maxWidth: Math.max(88, mid.left - 14), transform: `translate(${fam.sx < 0 ? '-100%' : '0'}, -50%)` }
              : { left: spot.left, top: spot.top }
            return (
              <div key={fam.id} data-matrix="family" style={style}
                className={cx('pointer-events-none absolute z-20 flex flex-col gap-0.5', mid ? (fam.sx < 0 ? 'items-end text-right' : 'items-start text-left') : '-translate-x-1/2 -translate-y-1/2 items-center text-center')}>
                <span className={cx('rounded-xl bg-bg/70 px-3 py-0.5 font-display text-sm font-black tracking-[-0.02em] text-fg [font-stretch:85%] sm:text-base', !mid && 'whitespace-nowrap md:rounded-full')}>{fam.label}</span>
                <span className={cx('rounded-lg bg-bg/55 px-2 py-0.5 text-[0.58rem] font-semibold text-muted sm:text-[0.62rem]', !mid && 'whitespace-nowrap md:rounded-full')}>
                  {fam.sx < 0 ? '←' : '→'} {METRIC_LABEL.get(fam.x)} · {METRIC_LABEL.get(fam.y)} {fam.sy < 0 ? '↑' : '↓'}
                </span>
              </div>
            )
          })}
          {matrix.leaders.map(({ player, star, pct }) => {
            const spot = at(star.x, star.y)
            return (
              <div key={player.id} data-matrix="leader" style={{ left: spot.left, top: spot.top + (star.family.sy < 0 ? 17 : -17) }}
                className="pointer-events-none absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-bg/85 px-2 py-0.5 text-[0.6rem] font-semibold text-fg shadow-lg shadow-black/40 ring-1 ring-accent/35 sm:text-[0.68rem]">
                <span className="text-accent" aria-hidden="true">▲</span>
                <span className="max-w-[5.6rem] truncate sm:max-w-[9rem]">{player.name}</span>
                <span className="sr-only">patron de {star.family.label}, {Math.round(pct * 100)}e percentile</span>
              </div>
            )
          })}
        </>
      )}

      {hover && !keep.has(hover.player.id) && (() => {
        const hoverStar = matrix?.stars.get(hover.player.id)
        if (matrix && !hoverStar) return null
        return (
          <div role="tooltip" className="pointer-events-none absolute z-30 flex w-64 items-center gap-3 rounded-2xl bg-fg p-2 text-bg shadow-xl shadow-black/50"
            style={{ left: Math.min(Math.max(8, size.width - 270), hover.x + 16), top: Math.min(size.height - 132, Math.max(8, hover.y - 36)) }}>
            <PlayerPhoto id={hover.player.id} name={hover.player.name} size="lg" />
            <span className="min-w-0">
              <span className="block truncate font-bold leading-tight">{hover.player.name}</span>
              {hoverStar ? (
                <>
                  <span className="block text-note font-bold text-accent">{hoverStar.family.label}</span>
                  <span className="block text-xs leading-snug">
                    {METRIC_LABEL.get(hoverStar.family.x)} {num(hover.player[hoverStar.family.x], 2)} · {METRIC_LABEL.get(hoverStar.family.y)} {num(hover.player[hoverStar.family.y], 2)}
                  </span>
                </>
              ) : (
                <>
                  <span className="block text-xs leading-snug">{playerLine(hover.player)}</span>
                  <span className="block text-note font-bold">{money(hover.player.marketValue)}</span>
                </>
              )}
            </span>
          </div>
        )
      })()}

      <div data-galaxy-overlay className={cx('absolute bottom-4 z-30 flex overflow-hidden rounded-full bg-mist md:bottom-6', selected ? 'right-4 hidden md:right-[24rem] md:flex' : 'right-4 md:right-6')}>
        <button type="button" className={tool} onClick={() => zoomBy(0.7)} aria-label="Zoomer">+</button>
        <button type="button" className={tool} onClick={() => zoomBy(-0.7)} aria-label="Dézoomer">−</button>
        <button type="button" className={tool} onClick={() => matrixView ? fly(matrixView) : full && fly(full)} aria-label={matrixView ? 'Recentrer la matrice' : 'Voir toute la carte'} title={matrixView ? 'Recentrer la matrice' : 'Voir toute la carte'}><Icon name="expand" /></button>
      </div>
    </div>
  )
}
