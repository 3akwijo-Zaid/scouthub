import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Player } from '@/features/players/api'
import { useStatsSeason } from '@/features/players/seasons'
import { ageOf } from '@/features/players/stats'
import { usePlayers } from '@/features/players/store'
import { inline, leagueLabel, money, num, plural, roleLabel, searchable } from '@/lib/format'
import { CountUp, Crest, cx, CutOut, Icon, LoadingRows, showToast, Stadium, type Actor, type StadiumHandle } from '@/ui'
import type { WatchItem } from './api'
import { FormationDial, nextFormation, Wall, WallGroup, WallWord } from './board'
import { FORMATIONS, lineUp } from './formations'
import { clubKey, clubsOf, levelOf, squadOf, usualFormation } from './squad'

const CLUB_KEY = 'scouthub.squad-club'

/**
 * A real squad in the stadium. The light around each player's feet says how he ranks in his league, a floodlight shows
 * the place to strengthen, and the targets of the shortlist wait on the touchline: press one, or carry him onto the pitch.
 */
export function SquadBoard({ items }: { items: WatchItem[] }) {
  const { players, status, load } = usePlayers()
  const season = useStatsSeason()
  useEffect(() => load(), [load])
  const clubs = useMemo(() => clubsOf(players), [players])
  const [chosen, setChosen] = useState(() => { try { return localStorage.getItem(CLUB_KEY) ?? '' } catch { return '' } })
  const club = clubs.find((c) => c.key === chosen) ?? clubs[0]
  const squad = useMemo(() => (club ? squadOf(players, club.key) : []), [players, club])
  const usual = useMemo(() => usualFormation(squad), [squad])
  const [turned, setTurned] = useState<string | null>(null)
  const [real, setReal] = useState<{ clubId: number; formation: string; ids: number[] } | null>(null)
  const formation = turned ?? (real && real.clubId === club?.id && FORMATIONS[real.formation] ? real.formation : usual)
  /** Who comes in, by the place he takes: the player he replaces, or the empty shirt. */
  const [swaps, setSwaps] = useState<Record<string, number>>({})
  const [spotted, setSpotted] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const stage = useRef<StadiumHandle | null>(null)

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])

  useEffect(() => {
    if (!club?.id) { setReal(null); return }
    let alive = true
    api.get<{ lineups?: { startXI?: { player?: { internalId?: number } }[]; formation?: string }[] }>(`/matches/clubs/${club.id}/latest-lineup`)
      .then(({ data }) => {
        if (!alive) return
        const lineups = data.lineups ?? []
        const squadIds = new Set(players.filter((p) => clubKey(p) === club.key).map((p) => p.id))
        let best: { formation: string; ids: number[]; score: number } | null = null
        for (const l of lineups) {
          const ids = (l.startXI ?? []).map((s) => s.player?.internalId).filter((v): v is number => typeof v === 'number')
          const score = ids.filter((id) => squadIds.has(id)).length
          if (!best || score > best.score) best = { formation: l.formation || '', ids, score }
        }
        if (best && best.score >= 4 && FORMATIONS[best.formation]) setReal({ clubId: club.id!, formation: best.formation, ids: best.ids })
        else setReal(null)
      })
      .catch(() => { if (alive) setReal(null) })
    return () => { alive = false }
  }, [club?.id, club?.key, players])

  const places = FORMATIONS[formation]
  const base = useMemo(() => {
    const realLineup = real && real.clubId === club?.id && FORMATIONS[formation] && formation === real.formation ? real : null
    if (realLineup) {
      const starters = realLineup.ids.map((id) => byId.get(id)).filter((p): p is Player => !!p && clubKey(p) === club!.key)
      const placed = lineUpByRole(places, starters)
      const used = new Set(placed.map((p) => p?.id).filter((v): v is number => typeof v === 'number'))
      const rest = squad.filter((p) => !used.has(p.item.id))
      // fill missing real-lineup slots with best remaining squad players
      return placed.map((p, i) => {
        if (p) return p
        let best = -1; let bestScore = -1
        for (let j = 0; j < rest.length; j++) {
          const score = roleMatch(rest[j].item as Player, places[i])
          if (score > bestScore) { best = j; bestScore = score }
        }
        if (best >= 0 && bestScore > 0) return (rest.splice(best, 1)[0].item as Player)
        return undefined
      })
    }
    return lineUp(places, squad)
  }, [places, squad, real, club, formation, byId])

  const team = useMemo(() => base.map((was, i) => {
    const key = slot(was, i), player = byId.get(swaps[key]) ?? was
    const level = was ? levelOf(was, players) : null
    return { key, place: places[i], was, player, reasons: level?.reasons ?? [], rank: player ? levelOf(player, players).rank : null }
  }), [places, base, swaps, byId, players])
  const weak = useMemo(() => team.filter((s) => !s.was || s.reasons.length > 0).sort((a, b) => Number(!!a.was) - Number(!!b.was) || b.reasons.length - a.reasons.length), [team])
  const seat = team.find((s) => s.key === spotted) ?? weak[0] ?? team[0]

  const actors = useMemo<Actor[]>(() => team.map((s) => {
    const role = roleLabel(s.place.role), swapped = s.player?.id !== s.was?.id
    return {
      key: s.player ? `p${s.player.id}` : s.key, x: s.place.x, y: s.place.y, id: s.player?.id, name: s.player?.name ?? role,
      label: s.player ? `${s.player.name}, ${inline(role)}${s.rank == null ? '' : `, valeur devant ${s.rank} % du championnat à son poste`}` : `Personne : ${inline(role)}`,
      rank: s.rank, tone: s.rank == null ? undefined : s.rank >= 67 ? 'up' : s.rank >= 34 ? 'warn' : 'down', alarm: !swapped && weak.includes(s),
    }
  }), [team, weak])

  if (!club || !seat) return status === 'error' ? <p className="text-note text-down">Les effectifs n’ont pas pu être chargés.</p> : <LoadingRows rows={4} label="Chargement des effectifs" />

  const onPitch = new Set(team.map((s) => s.player?.id))
  const fitsAt = (s: (typeof team)[number]) => items.map((i) => byId.get(i.playerId))
    .filter((t): t is Player => !!t && clubKey(t) !== club.key && !onPitch.has(t.id) && s.place.accepts.includes(t.subPosition ?? t.position ?? ''))
  const fits = fitsAt(seat).slice(0, 4)
  const swapped = seat.player && seat.player.id !== seat.was?.id
  const now = totals(team.map((s) => s.player)), then = totals(team.map((s) => s.was))
  const changed = Object.keys(swaps).length > 0

  const choose = (key: string) => {
    setChosen(key); setTurned(null); setSwaps({}); setSpotted(null); setChoosing(false)
    try { localStorage.setItem(CLUB_KEY, key) } catch { /* private mode */ }
  }
  const turn = (key: string) => { setTurned(key); setSpotted(null); setSwaps((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('p')))) }
  const bringIn = (s: (typeof team)[number], inn: Player) => {
    setSwaps((all) => ({ ...all, [s.key]: inn.id }))
    setSpotted(s.key)
    showToast(s.was ? `${inn.name} prend la place de ${s.was.name}.` : `${inn.name} complète le onze.`)
  }
  const carriedTo = (inn: Player, x: number, y: number) => {
    const at = stage.current?.locate(x, y)
    if (!at) return false
    const near = team.filter((s) => s.place.accepts.includes(inn.subPosition ?? inn.position ?? ''))
      .map((s) => ({ s, far: Math.hypot(s.place.x - at.x, s.place.y - at.y) })).sort((a, b) => a.far - b.far)[0]
    if (!near || near.far > 34) { showToast(`${inn.name} ne joue pas à cet endroit.`); return false }
    stage.current?.dropAt(at)
    bringIn(near.s, inn)
    return true
  }

  return (
    <div className="relative">
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 px-4 sm:px-8 lg:px-10">
        <button type="button" aria-haspopup="dialog" aria-label={`${club.name}, changer de club`} onClick={() => setChoosing(true)} className="group flex min-w-0 items-center gap-4 text-left sm:gap-6">
          <Crest key={club.key} playerId={squad[0]?.item.id} className="h-16 w-16 !rounded-full !bg-white !p-2.5 transition-transform duration-500 group-hover:rotate-[14deg] group-hover:scale-110 sm:h-20 sm:w-20" />
          <span className="min-w-0">
            <span className="sh-stretch block font-display text-[clamp(2.3rem,6.2vw,5.4rem)] font-black leading-[0.86] tracking-[-0.05em]">{club.name}</span>
            <span className="mt-1.5 inline-flex items-center gap-1 text-note font-semibold text-muted group-hover:text-accent">{leagueLabel(club.league)}, changer de club<Icon name="next" className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
          </span>
        </button>
        <dl className="flex gap-8">
          <Total label="Valeur du onze" value={now.value} format={money} change={changed ? now.value - then.value : 0} better={(d) => d > 0} />
          <Total label="Âge moyen" value={now.age} format={(n) => `${num(n, 1)} ans`} change={changed ? now.age - then.age : 0} better={(d) => d < 0} />
        </dl>
      </div>

      <Stadium handle={stage} actors={actors} label={`${club.name}, formation ${formation}`} selected={seat.player ? `p${seat.player.id}` : seat.key}
        onSelect={(key) => setSpotted(team.find((s) => (s.player ? `p${s.player.id}` : s.key) === key)?.key ?? null)}
        onSwipe={(d) => turn(nextFormation(formation, d))} className="-mt-4 h-[35rem] sm:h-[42rem] lg:h-[46rem]">
      </Stadium>

      <div className="relative z-10 -mt-6 grid items-start gap-x-12 gap-y-8 px-4 sm:px-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:px-10">
        <div>
          <FormationDial value={formation} onChange={turn} />
          <p className="mt-2 max-w-[34ch] text-note text-muted">{real && real.clubId === club?.id && formation === real.formation ? 'Dernier onze de départ connu' : formation === usual ? 'Formation et titulaires estimés' : 'Titulaires estimés'}{real && real.clubId === club?.id && formation === real.formation ? ' (dernier match).' : ` d’après les minutes jouées${season ? ` en ${season}` : ''}.`} La lumière au sol : leur valeur face au championnat, à leur poste.</p>
          {changed && <button type="button" className="sh-link mt-2 text-note" onClick={() => setSwaps({})}>Revenir au onze du club</button>}
        </div>

        <section aria-live="polite" aria-label="Sous le projecteur" className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-x-6">
            <div key={seat.key + (seat.player?.id ?? '')} className="is-in min-w-0 motion-safe:animate-[sh-page_420ms_both]">
              <p className="font-semibold text-muted">{roleLabel(seat.place.role)}{swapped && seat.was ? `, à la place de ${seat.was.name}` : ''}</p>
              <h3 className="font-display text-[clamp(2.1rem,5.4vw,4.6rem)] font-black leading-[0.9] tracking-[-0.045em]">
                {seat.player ? <Link to={`/players/${seat.player.id}`} className="hover:text-accent">{seat.player.name}</Link> : 'Personne'}
              </h3>
            </div>
            {weak.length > 1 && (
              <button type="button" onClick={() => setSpotted(weak[(weak.indexOf(seat) + 1) % weak.length].key)} className="group mt-1 inline-flex items-center gap-1.5 font-bold text-down hover:text-fg">
                {plural(weak.length, 'poste')} à renforcer<Icon name="next" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </button>
            )}
          </div>
          <p className={cx('mt-2 text-lg', !swapped && (seat.reasons.length || !seat.was) ? 'text-down' : 'text-muted')}>
            {swapped ? <>À l’essai. <button type="button" className="sh-link" onClick={() => setSwaps(({ [seat.key]: _, ...rest }) => rest)}>Le renvoyer sur le banc</button></>
              : !seat.was ? 'L’effectif n’a personne à ce poste.' : seat.reasons.length ? sentence(seat.reasons) : 'Rien d’urgent à ce poste.'}
          </p>
          {fits.length > 0 ? (
            <>
              <ul className="mt-4 flex flex-wrap gap-x-2 gap-y-3 border-t-[3px] border-white/70 pt-1">
                {fits.map((t) => <li key={t.id}><Bench player={t} onPress={() => bringIn(seat, t)} onDrop={(x, y) => carriedTo(t, x, y)} hint={seat.was ? `Essayer ${t.name} à la place de ${seat.was.name}` : `Essayer ${t.name}`} /></li>)}
              </ul>
              <p className="mt-2 text-note text-muted">Sur la touche : vos cibles pour ce poste. Touchez-en une pour la faire entrer{' '}<span className="hidden sm:inline">ou portez-la sur le terrain</span>.</p>
            </>
          ) : (
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
              {seat.was?.goalsP90 != null && <Link className="sh-link" to={`/mission?player=${seat.was.id}`}>Lui trouver un remplaçant</Link>}
              <Link className="sh-link" to={`/players?role=${encodeURIComponent(seat.place.role)}`}>Chercher à ce poste</Link>
            </p>
          )}
        </section>
      </div>
      {choosing && <ClubWall clubs={clubs} value={club.key} onPick={choose} onClose={() => setChoosing(false)} />}
    </div>
  )
}

/** Somebody warming up on the touchline. Mouse or finger can carry him to the pitch; a press is enough. */
function Bench({ player, onPress, onDrop, hint }: { player: Player; onPress: () => void; onDrop: (x: number, y: number) => boolean; hint: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const down = (e: ReactPointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) { start.current = { x: e.clientX, y: e.clientY, moved: false }; ref.current?.setPointerCapture(e.pointerId) } }
  const move = (e: ReactPointerEvent) => {
    const s = start.current
    if (!s || !ref.current) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (Math.hypot(dx, dy) > 6) s.moved = true
    if (s.moved) { ref.current.style.transition = 'none'; ref.current.style.zIndex = '40'; ref.current.style.transform = `translate(${dx}px, ${dy}px) scale(1.12) rotate(${Math.max(-10, Math.min(10, dx / 14))}deg)` }
  }
  const up = (e: ReactPointerEvent) => {
    const el = ref.current
    if (el) { el.style.transition = 'transform 420ms cubic-bezier(.3,1.4,.4,1)'; el.style.transform = ''; el.style.zIndex = '' }
    if (start.current?.moved) onDrop(e.clientX, e.clientY)
  }
  return (
    <button ref={ref} type="button" aria-label={hint} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onClick={() => { if (!start.current?.moved) onPress(); start.current = null }}
      className="group relative h-36 w-32 cursor-grab touch-manipulation active:cursor-grabbing">
      <CutOut id={player.id} name={player.name} className="!bottom-8 group-hover:!scale-110" />
      <span className="absolute inset-x-0 bottom-0 text-center leading-tight"><span className="block truncate font-bold group-hover:text-accent">{player.name}</span><span className="block text-note text-muted">{money(player.marketValue)}</span></span>
    </button>
  )
}

function ClubWall({ clubs, value, onPick, onClose }: { clubs: { key: string; name: string; league: string }[]; value: string; onPick: (key: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const found = clubs.filter((c) => searchable(c.name).includes(searchable(q.trim())))
  return (
    <Wall title="Quel club ?" onClose={onClose} search={
      <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Chercher un club" placeholder="Tapez un nom"
        onKeyDown={(e) => { if (e.key === 'Enter' && found.length === 1) onPick(found[0].key) }}
        className="mt-4 w-full max-w-xl border-0 border-b-[3px] border-bg bg-transparent py-2 text-2xl font-bold text-bg placeholder:text-bg/60 focus:outline-none" />}>
      {[...new Set(found.map((c) => c.league))].map((l) => <WallGroup key={l} label={leagueLabel(l)}>{found.filter((c) => c.league === l).map((c) => <WallWord key={c.key} on={c.key === value} onPick={() => onPick(c.key)}>{c.name}</WallWord>)}</WallGroup>)}
      {found.length === 0 && <p className="text-2xl font-bold">Aucun club de ce nom dans les cinq championnats.</p>}
    </Wall>
  )
}

function Total({ label, value, format, change, better }: { label: string; value: number; format: (n: number) => string; change: number; better: (d: number) => boolean }) {
  return (
    <div>
      <dd className="font-display text-[clamp(1.7rem,3.4vw,2.8rem)] font-black leading-none tracking-[-0.04em]"><CountUp value={value} format={format} duration={700} /></dd>
      <dt className="mt-1 text-note text-muted">{label}{change !== 0 && <strong className={cx('ml-1.5', better(change) ? 'text-up' : 'text-down')}>{change > 0 ? '+' : '−'}{format(Math.abs(change))}</strong>}</dt>
    </div>
  )
}

function normRole(v?: string | null) { return (v ?? '').trim().toLowerCase() }
function roleMatch(player: Player, place: { role: string; accepts: string[] }) {
  const sub = normRole(player.subPosition)
  const pos = normRole(player.position)
  const accepts = place.accepts.map(normRole)
  if (sub && accepts.includes(sub)) return 3
  if (sub && accepts.some((a) => sub.includes(a) || a.includes(sub))) return 2
  if (pos && accepts.some((a) => pos.includes(a) || a.includes(pos))) return 1
  const line = place.role.toLowerCase().includes('back') || place.role.toLowerCase().includes('defend') ? 'def' : place.role.toLowerCase().includes('mid') ? 'mid' : place.role.toLowerCase().includes('forward') || place.role.toLowerCase().includes('wing') || place.role.toLowerCase().includes('striker') ? 'att' : place.role.toLowerCase().includes('goal') ? 'gk' : ''
  const pline = pos.includes('defend') || pos.includes('back') ? 'def' : pos.includes('mid') ? 'mid' : pos.includes('attack') || pos.includes('forward') || pos.includes('wing') || pos.includes('striker') ? 'att' : pos.includes('goal') ? 'gk' : ''
  if (line && pline && line === pline) return 0.5
  return 0
}
function lineUpByRole<T extends Player>(places: { role: string; accepts: string[] }[], starters: T[]): (T | undefined)[] {
  const out: (T | undefined)[] = places.map(() => undefined)
  const left = [...starters]
  const order = places.map((_, i) => i).sort((a, b) => {
    const ba = Math.max(0, ...left.map((p) => roleMatch(p, places[a])))
    const bb = Math.max(0, ...left.map((p) => roleMatch(p, places[b])))
    return bb - ba
  })
  for (const i of order) {
    if (!left.length) break
    let best = -1; let bestScore = -1
    for (let j = 0; j < left.length; j++) {
      const score = roleMatch(left[j], places[i])
      if (score > bestScore) { best = j; bestScore = score }
    }
    // only place if there's at least some line/role signal; otherwise leave empty
    if (best >= 0 && bestScore > 0) out[i] = left.splice(best, 1)[0]
  }
  // second pass: fill still-empty slots with best remaining by score (even weak), but never cross GK/field blindly
  for (const i of order) {
    if (out[i] || !left.length) continue
    let best = -1; let bestScore = -1
    for (let j = 0; j < left.length; j++) {
      const score = roleMatch(left[j], places[i])
      if (score > bestScore) { best = j; bestScore = score }
    }
    if (best >= 0) out[i] = left.splice(best, 1)[0]
  }
  return out
}

function totals(team: (Player | undefined)[]) {
  const ages = team.map((p) => (p ? ageOf(p) : null)).filter((a): a is number => a !== null)
  return { value: team.reduce((sum, p) => sum + (p?.marketValue ?? 0), 0), age: ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : 0 }
}

const slot = (p: Player | undefined, i: number) => (p ? `p${p.id}` : `v${i}`)
const sentence = (reasons: string[]) => { const s = reasons.join(', '); return `${s[0].toLocaleUpperCase('fr')}${s.slice(1)}.` }
