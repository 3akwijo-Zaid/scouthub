import { useEffect, useMemo, useRef, useState } from 'react'
import { num, plural } from '@/lib/format'
import { Button, cx, EmptyState, Icon, PlayerPhoto, Select } from '@/ui'
import type { Zone } from '../format'
import { METRICS, type GalaxyPlayer, type MetricKey } from '../types'

interface Rated {
  player: GalaxyPlayer
  values: Record<MetricKey, number | null>
  /** Position in the zone, 0 for the lowest value and 100 for the highest. */
  pct: Record<MetricKey, number | null>
  /** 1 + how many players of the zone are strictly above him. */
  rank: Record<MetricKey, number | null>
  /** Mean of his percentiles across the eight areas. */
  global: number | null
}

interface Leader {
  value: number | null
  top: Rated[]
}

const PAD = 2
const xFor = (pct: number) => PAD + (Math.min(100, Math.max(0, pct)) * (100 - PAD * 2)) / 100
const LANE = 'h-12 sm:h-14'

/** Deterministic scatter so the cloud stays still between renders. */
function scatter(id: number, metric: number): number {
  let x = Math.imul(id ^ (metric * 0x9e3779b1), 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return ((x >>> 0) % 1000) / 999
}

/** Smooth line through the selected player's percentile on the eight lanes. */
function profilePath(r: Rated): string {
  const points = METRICS.map((m, i) => [xFor(r.pct[m.key] ?? 0), 50 + i * 100] as const)
  let d = `M ${points[0][0].toFixed(2)} ${points[0][1]}`
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const mid = (y0 + y1) / 2
    d += ` C ${x0.toFixed(2)} ${mid} ${x1.toFixed(2)} ${mid} ${x1.toFixed(2)} ${y1}`
  }
  return d
}

/**
 * Second dimension of a Player Galaxy zone: the map disappears and the whole group becomes
 * a spectrum of eight ability lanes. Every player is a dot on each lane, the best of each area
 * is marked, and choosing a player draws his profile across the eight domains.
 */
export function ZoneCompare({ zone, players, total, filtered, onBack, onSelect }: {
  zone: Zone
  players: GalaxyPlayer[]
  /** Size of the zone before the position / league filters. */
  total: number
  filtered: boolean
  onBack: () => void
  onSelect: (player: GalaxyPlayer) => void
}) {
  const [focusId, setFocusId] = useState<number | null>(null)
  const backRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { backRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onBack() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  const { rated, leaders } = useMemo(() => {
    const values = new Map<number, Record<MetricKey, number | null>>()
    const pct = new Map<number, Record<MetricKey, number | null>>()
    const rank = new Map<number, Record<MetricKey, number | null>>()
    for (const p of players) {
      values.set(p.id, Object.fromEntries(METRICS.map(({ key }) => [key, typeof p[key] === 'number' && Number.isFinite(p[key]) ? p[key]! : null])) as Record<MetricKey, number | null>)
      pct.set(p.id, Object.fromEntries(METRICS.map(({ key }) => [key, null])) as Record<MetricKey, number | null>)
      rank.set(p.id, Object.fromEntries(METRICS.map(({ key }) => [key, null])) as Record<MetricKey, number | null>)
    }

    for (const { key } of METRICS) {
      const entries = players
        .map((p) => ({ id: p.id, value: values.get(p.id)![key] }))
        .filter((e): e is { id: number; value: number } => e.value != null)
        .sort((a, b) => a.value - b.value)
      const n = entries.length
      let start = 0
      while (start < n) {
        let end = start
        while (end + 1 < n && entries[end + 1].value === entries[start].value) end++
        const equal = end - start + 1
        const share = n > 1 ? (100 * (start + (equal - 1) / 2)) / (n - 1) : 100
        const place = n - end
        for (let i = start; i <= end; i++) {
          pct.get(entries[i].id)![key] = share
          rank.get(entries[i].id)![key] = place
        }
        start = end + 1
      }
    }

    const rated: Rated[] = players.map((player) => {
      const p = pct.get(player.id)!
      const valid = METRICS.map(({ key }) => p[key]).filter((v): v is number => v != null)
      const global = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null
      return { player, values: values.get(player.id)!, pct: p, rank: rank.get(player.id)!, global }
    })

    const leaders = Object.fromEntries(METRICS.map(({ key }) => {
      const scored = rated.filter((r) => r.values[key] != null)
      if (scored.length === 0) return [key, { value: null, top: [] } as Leader]
      const max = Math.max(...scored.map((r) => r.values[key]!))
      const top = scored.filter((r) => r.values[key] === max).sort((a, b) => (b.global ?? -1) - (a.global ?? -1) || a.player.name.localeCompare(b.player.name, 'fr'))
      return [key, { value: max, top } as Leader]
    })) as Record<MetricKey, Leader>

    return { rated, leaders }
  }, [players])

  const ordered = useMemo(() => [...rated].sort((a, b) => (b.global ?? -Infinity) - (a.global ?? Infinity) || a.player.name.localeCompare(b.player.name, 'fr')), [rated])
  const focus = rated.find((r) => r.player.id === focusId) ?? ordered[0] ?? null

  useEffect(() => {
    if (focus && focusId !== focus.player.id) setFocusId(focus.player.id)
  }, [focus, focusId])

  const strengths = useMemo(() => {
    if (!focus) return []
    return METRICS
      .map((m) => ({ m, value: focus.values[m.key], pct: focus.pct[m.key], rank: focus.rank[m.key] }))
      .filter((x): x is { m: typeof METRICS[number]; value: number; pct: number; rank: number } => x.value != null && x.pct != null && x.rank != null)
      .sort((a, b) => b.pct - a.pct || a.m.label.localeCompare(b.m.label, 'fr'))
      .slice(0, 3)
  }, [focus])

  const pickNearest = (metric: MetricKey, ratio: number) => {
    const target = ((Math.min(100, Math.max(0, ratio * 100)) - PAD) / (100 - PAD * 2)) * 100
    let best: Rated | null = null
    let bestGap = Infinity
    for (const r of ordered) {
      const p = r.pct[metric]
      if (p == null) continue
      const gap = Math.abs(p - target)
      if (gap < bestGap) { best = r; bestGap = gap }
    }
    if (best) setFocusId(best.player.id)
  }

  const count = players.length

  return (
    <section role="region" aria-label={`Capacités des joueurs de la zone ${zone.name}`}
      className="absolute inset-0 z-40 overflow-y-auto overscroll-contain bg-bg text-fg">
      <div className="relative isolate min-h-full">
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <span className="sh-mown absolute -inset-[30%] opacity-50" />
          <span className="absolute -right-40 -top-48 h-[30rem] w-[30rem] rounded-full bg-accent/15 blur-[120px]" />
          <span className="absolute -bottom-48 -left-32 h-[28rem] w-[28rem] rounded-full bg-blue/20 blur-[120px]" />
        </span>

        <div className="mx-auto max-w-[78rem] px-4 py-5 sm:px-8 sm:py-7 lg:px-10">
          <div className="flex items-center justify-between gap-4">
            <button ref={backRef} type="button" onClick={onBack}
              className="-ml-1 inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-note font-semibold text-muted transition-colors hover:text-fg">
              <Icon name="back" className="h-4 w-4" />Retour à la carte
            </button>
            <span className="text-note font-semibold text-muted">Vue capacités</span>
          </div>

          <header className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="min-w-0">
              <p className="text-note font-bold text-accent">Comparer la zone</p>
              <h1 className="mt-1 text-[clamp(2.25rem,5vw,4.5rem)] font-black leading-[0.86] tracking-[-0.05em]">{zone.name}</h1>
              <p className="mt-3 max-w-[66ch] text-muted">
                {plural(count, 'joueur')}{filtered && count !== total ? ` sur ${num(total)} dans la zone (filtres actifs)` : ' dans cette zone'}. {zone.text}
              </p>
            </div>
            <div className="shrink-0 font-display leading-none [font-stretch:72%]">
              <span className="block text-right font-display text-4xl font-black text-accent sm:text-5xl">{num(count)}</span>
              <span className="mt-1 block font-sans text-note font-medium text-muted">joueurs dans le spectre</span>
            </div>
          </header>

          {count === 0 || !focus ? (
            <div className="mt-8">
              <EmptyState title="Aucun joueur allumé dans cette zone" action={<Button variant="secondary" onClick={onBack}>Retour à la carte</Button>}>
                Les filtres de poste ou de championnat écartent tous les joueurs de cette zone. Rallumez la carte pour les comparer.
              </EmptyState>
            </div>
          ) : (
            <>
              <div className="mt-5 border-y border-line/15 py-4">
                <div className="flex min-w-0 items-center gap-4">
                  <PlayerPhoto id={focus.player.id} name={focus.player.name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="text-note text-muted">Mis en avant</p>
                    <p className="truncate font-display text-2xl font-black leading-tight tracking-[-0.02em]">{focus.player.name}</p>
                    <p className="truncate text-note text-muted">
                      {focus.player.club ?? 'Club inconnu'} · {focus.player.subPosition ?? focus.player.position ?? 'Poste inconnu'}
                      {focus.player.minutes != null && ` · ${num(focus.player.minutes)} min`}
                    </p>
                    <p className="mt-1.5 text-note text-muted sm:hidden">
                      Équilibre dans la zone · <span className="font-display text-base font-black leading-none text-fg [font-stretch:75%]">{focus.global != null ? Math.round(focus.global) : '–'}</span><span className="font-semibold"> / 100</span>
                    </p>
                  </div>
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-note text-muted">Équilibre dans la zone</p>
                    <p className="font-display text-3xl font-black leading-none [font-stretch:72%]">
                      {focus.global != null ? Math.round(focus.global) : '–'}<span className="text-note font-semibold text-muted"> / 100</span>
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
                  <div className="min-w-0 basis-full lg:basis-auto">
                    <p className="text-note text-muted">Ses meilleurs domaines</p>
                    <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Meilleurs domaines du joueur mis en avant">
                      {strengths.map((s) => (
                        <li key={s.m.key} className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1 text-note">
                          <span className="font-semibold">{s.m.label}</span>
                          <span className={cx('font-display font-black leading-none [font-stretch:75%]', s.rank === 1 ? 'text-accent' : 'text-fg')}>{num(s.value, 2)}</span>
                          <span className="text-muted">{s.rank === 1 ? '1er' : `${s.rank}e`}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto lg:ml-auto">
                    <Select label="Mettre en avant" value={String(focus.player.id)} onChange={(v) => setFocusId(Number(v))} className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                      {ordered.map((r) => <option key={r.player.id} value={r.player.id}>{r.player.name}{r.player.club ? ` · ${r.player.club}` : ''}</option>)}
                    </Select>
                    <Button variant="secondary" size="md" onClick={() => onSelect(focus.player)}>
                      Voir sur la carte<Icon name="next" className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-note text-muted">
                <p>Chaque point est un joueur de la zone. Cliquez une ligne pour mettre en avant le joueur le plus proche.</p>
                <div className="flex flex-wrap items-center gap-4" aria-label="Légende">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky/60" aria-hidden="true" />Joueur de la zone</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />Meilleur du domaine</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-accent ring-2 ring-fg" aria-hidden="true" />Joueur mis en avant</span>
                </div>
              </div>

              <div className="mt-3">
                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-x-6">
                  <span className="self-end pb-1 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted">Domaine · ▲ patron</span>
                  <div className="relative h-5 text-[0.65rem] tabular-nums text-muted" aria-hidden="true">
                    {[0, 25, 50, 75, 100].map((t) => (
                      <span key={t} className="absolute -translate-x-1/2" style={{ left: `${xFor(t)}%` }}>{t === 0 ? '0' : `${t}e`}</span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-x-6">
                  <div aria-label="Domaines et meilleurs joueurs de la zone">
                    {METRICS.map((m) => {
                      const board = leaders[m.key]
                      const top = board.top[0]
                      const leadingHere = focus && board.value != null && focus.values[m.key] === board.value
                      return (
                        <div key={m.key} className={cx('flex flex-col justify-center border-b border-line/10 pr-1', LANE)}>
                          <span className={cx('text-note font-semibold leading-tight', leadingHere ? 'text-accent' : 'text-fg')}>{m.label}</span>
                          {top && board.value != null ? (
                            <button type="button" onClick={() => setFocusId(top.player.id)} aria-pressed={focus.player.id === top.player.id}
                              title={`Mettre ${top.player.name} en avant`}
                              className="mt-0.5 flex min-w-0 items-center gap-1 text-left text-[0.68rem] leading-tight text-muted transition-colors hover:text-fg">
                              <span className="shrink-0 text-accent" aria-hidden="true">▲</span>
                              <span className="truncate">{top.player.name}</span>
                              <span className="shrink-0 tabular-nums text-fg/80">{num(board.value, 2)}</span>
                            </button>
                          ) : <span className="mt-0.5 text-[0.68rem] text-muted">Aucune donnée</span>}
                        </div>
                      )
                    })}
                  </div>

                  <div className="relative">
                    <svg aria-hidden="true" viewBox="0 0 100 800" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible">
                      {[25, 50, 75].map((t) => (
                        <line key={t} x1={xFor(t)} y1={0} x2={xFor(t)} y2={800} stroke="rgb(138 156 196 / 0.1)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                      ))}
                      <path d={profilePath(focus)} fill="none" stroke="rgb(34 197 94 / 0.25)" strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                      <path d={profilePath(focus)} fill="none" stroke="rgb(34 197 94)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                    {METRICS.map((m, mi) => {
                      const board = leaders[m.key]
                      const isFocusMetric = focus.pct[m.key] != null
                      return (
                        <button key={m.key} type="button" title={`Mettre en avant le joueur le plus proche sur ${m.label.toLowerCase()}`}
                          aria-label={`Mettre en avant le joueur le plus proche sur ${m.label.toLowerCase()}`}
                          onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect()
                            pickNearest(m.key, (e.clientX - r.left) / r.width)
                          }}
                          className={cx('relative block w-full cursor-crosshair border-b border-line/10 text-left transition-colors hover:bg-mist/20 focus-visible:bg-mist/30 focus-visible:outline-none', LANE)}>
                          {ordered.map((r) => {
                            const pct = r.pct[m.key]
                            if (pct == null) return null
                            const isFocus = r.player.id === focus.player.id
                            const isLeader = board.value != null && r.values[m.key] === board.value
                            return (
                              <span key={r.player.id} aria-hidden="true"
                                style={{ left: `${xFor(pct)}%`, top: `${50 + (scatter(r.player.id, mi) - 0.5) * 62}%` }}
                                className={cx('pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity',
                                  isFocus ? 'z-20 h-3 w-3 bg-accent ring-2 ring-fg'
                                    : isLeader ? 'z-10 h-2.5 w-2.5 bg-accent ring-2 ring-bg/70'
                                      : cx('h-1.5 w-1.5 bg-sky/45', focus && 'opacity-45'))} />
                            )
                          })}
                          {isFocusMetric && (
                            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-0 w-px bg-accent/25"
                              style={{ left: `${xFor(focus.pct[m.key]!)}%` }} />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <p className="mt-3 text-note text-muted">
                  Chaque ligne situe {focus.player.name} dans la zone : à droite, il fait partie des meilleurs ; à gauche, le domaine est un point faible.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
