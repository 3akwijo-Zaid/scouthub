import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Player } from '@/features/players/api'
import { ageOf, SEASON_LABEL } from '@/features/players/stats'
import { usePlayers } from '@/features/players/store'
import { inline, leagueLabel, money, num, plural, roleLabel } from '@/lib/format'
import { Button, CountUp, Crest, cx, LoadingRows, PHONE, Pitch, PlayerPhoto, Shirt, showToast, spot, useMedia } from '@/ui'
import type { WatchItem } from './api'
import { FormationPicker, useGlide } from './board'
import { FORMATIONS, lineUp } from './formations'
import { clubKey, clubsOf, levelOf, squadOf, usualFormation, type Level } from './squad'

const CLUB_KEY = 'scouthub.squad-club'

/**
 * A real squad on the pitch. The ring of each player says how he ranks in his league; under the pitch, the places to
 * strengthen, and who in the shortlist could take them: one press and he flies in.
 */
export function SquadBoard({ items }: { items: WatchItem[] }) {
  const { players, status, load } = usePlayers()
  useEffect(() => load(), [load])
  const portrait = useMedia(PHONE)
  const clubs = useMemo(() => clubsOf(players), [players])
  const [chosen, setChosen] = useState(() => { try { return localStorage.getItem(CLUB_KEY) ?? '' } catch { return '' } })
  const club = clubs.find((c) => c.key === chosen) ?? clubs[0]
  const squad = useMemo(() => (club ? squadOf(players, club.key) : []), [players, club])
  const usual = useMemo(() => usualFormation(squad), [squad])
  const [picked, setPicked] = useState<string | null>(null)
  const formation = picked ?? usual
  /** Who comes in, by the place he takes: the player he replaces, or the empty shirt. */
  const [swaps, setSwaps] = useState<Record<string, number>>({})

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const before = useMemo(() => lineUp(FORMATIONS[formation], squad), [formation, squad])
  const seated = useMemo(() => before.map((p, i) => byId.get(swaps[slot(p, i)]) ?? p), [before, swaps, byId])
  const levels = useMemo(() => new Map(seated.flatMap((p) => (p ? [[p.id, levelOf(p, players)] as const] : []))), [seated, players])
  const { ref, enterFrom } = useGlide(`${club?.key} ${formation} ${JSON.stringify(swaps)}`)

  if (!club) return status === 'error' ? <p className="text-note text-down">Les effectifs n’ont pas pu être chargés.</p> : <LoadingRows rows={4} label="Chargement des effectifs" />

  const places = FORMATIONS[formation]
  const targets = items.map((i) => byId.get(i.playerId)).filter((p): p is Player => !!p && clubKey(p) !== club.key)
  const onPitch = new Set(seated.map((p) => p?.id))
  const weak = places.map((place, i) => ({ place, i, was: before[i], player: seated[i] }))
    .map((s) => ({ ...s, reasons: s.was ? levelOf(s.was, players).reasons : [] }))
    .filter((s) => !s.was || s.reasons.length > 0)
    .sort((a, b) => Number(!!a.was) - Number(!!b.was) || b.reasons.length - a.reasons.length)
  const now = totals(seated), then = totals(before)
  const changed = Object.keys(swaps).length > 0

  const choose = (key: string) => {
    setChosen(key); setPicked(null); setSwaps({})
    try { localStorage.setItem(CLUB_KEY, key) } catch { /* private mode */ }
  }
  const bringIn = (key: string, inn: Player, out: Player | undefined, from: Element) => {
    enterFrom(`p${inn.id}`, from)
    setSwaps((s) => ({ ...s, [key]: inn.id }))
    showToast(out ? `${inn.name} prend la place de ${out.name}.` : `${inn.name} complète le onze.`)
    if (portrait) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) // the pitch is above the list on a phone
  }
  const sendBack = (key: string) => setSwaps(({ [key]: _, ...rest }) => rest)

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 items-center gap-4">
          <Crest key={club.key} playerId={squad[0]?.item.id} className="h-16 w-16 !rounded-2xl !p-2 motion-safe:animate-[sh-page_420ms_both]" />
          <label className="min-w-0">
            <span className="sh-label mb-1 block">Le club</span>
            <select className="sh-input !h-11 !text-lg !font-bold" value={club.key} onChange={(e) => choose(e.target.value)}>
              {[...new Set(clubs.map((c) => c.league))].map((l) => (
                <optgroup key={l} label={leagueLabel(l)}>{clubs.filter((c) => c.league === l).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</optgroup>
              ))}
            </select>
          </label>
        </div>
        <dl className="flex gap-8">
          <Total label="Valeur du onze" value={now.value} format={money} change={changed ? now.value - then.value : 0} better={(d) => d > 0} />
          <Total label="Âge moyen" value={now.age} format={(n) => `${num(n, 1)} ans`} change={changed ? now.age - then.age : 0} better={(d) => d < 0} />
        </dl>
      </div>

      <FormationPicker value={formation} onChange={(key) => { setPicked(key); setSwaps((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('p')))) }} />
      <p className="mb-3 text-note text-muted">
        {formation === usual ? 'Formation et titulaires estimés' : 'Titulaires estimés'} d’après les minutes jouées en {SEASON_LABEL}.
        {changed && <> <button type="button" className="sh-link" onClick={() => setSwaps({})}>Revenir au onze du club</button></>}
      </p>

      <div className="grid gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <div ref={ref}>
            <Pitch portrait={portrait} label={`${club.name}, formation ${formation}`} className="w-full">
              {places.map((place, i) => {
                const p = seated[i]
                const isNew = !!p && p.id !== before[i]?.id
                return (
                  <Link key={p ? `p${p.id}` : `v${i}`} data-glide={p ? `p${p.id}` : `v${i}`} to={p ? `/players/${p.id}` : `/players?role=${encodeURIComponent(place.role)}`}
                    aria-label={p ? `${p.name}, ${inline(roleLabel(place.role))}, ${reading(levels.get(p.id))}` : `Aucun ${inline(roleLabel(place.role))}, chercher un joueur`}
                    style={spot(place.x, place.y, portrait)}
                    className="group absolute flex w-[4.25rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-control py-1 text-center focus-visible:outline-white sm:w-28">
                    {p ? <Ringed player={p} level={levels.get(p.id)} fresh={isNew} /> : <Shirt kit="empty" className="h-10 w-11 lg:h-12 lg:w-[3.25rem]" />}
                    <span className={cx('mt-1 line-clamp-2 text-note leading-tight', p ? 'font-semibold' : 'text-white/85')}>{p ? p.name : roleLabel(place.role)}</span>
                  </Link>
                )
              })}
            </Pitch>
          </div>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-note text-muted">
            <span>L’anneau : sa valeur face aux joueurs de son poste dans son championnat.</span>
            {[['bg-up', 'dans le haut'], ['bg-warn', 'au milieu'], ['bg-down', 'dans le bas']].map(([c, t]) => <span key={t} className="inline-flex items-center gap-1.5"><i aria-hidden="true" className={cx('h-2.5 w-2.5 rounded-full', c)} />{t}</span>)}
          </p>
        </div>

        <section aria-labelledby="renfort">
          <h3 id="renfort" className="text-section">{weak.length ? `${plural(weak.length, 'poste')} à renforcer` : 'Rien d’urgent'}</h3>
          {weak.length === 0 && <p className="mt-2 text-muted">Personne n’est en fin de contrat, vieillissant ou loin du niveau du championnat dans ce onze.</p>}
          <ul className="mt-3 divide-y divide-line/15 xl:max-h-[40rem] xl:overflow-y-auto xl:pr-2">
            {weak.map(({ place, i, was, player, reasons }) => {
              const key = slot(was, i), swapped = !!player && player.id !== was?.id
              const fits = targets.filter((t) => place.accepts.includes(t.subPosition ?? t.position ?? '') && !onPitch.has(t.id)).slice(0, 3)
              return (
                <li key={i} className="py-3.5">
                  <p className="font-semibold">{roleLabel(place.role)}{was && <span className="font-normal text-muted">, {was.name}</span>}</p>
                  <p className="text-note text-muted">{was ? sentence(reasons) : 'Personne dans l’effectif à ce poste.'}</p>
                  {swapped ? (
                    <p className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-accent/10 px-3 py-2 text-note"><span><strong className="text-accent">{player.name}</strong> à l’essai</span><Button size="sm" variant="ghost" onClick={() => sendBack(key)}>Annuler</Button></p>
                  ) : fits.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {fits.map((t) => (
                        <button key={t.id} type="button" onClick={(e) => bringIn(key, t, was, e.currentTarget)} aria-label={was ? `Essayer ${t.name} à la place de ${was.name}` : `Essayer ${t.name}, ${inline(roleLabel(place.role))}`}
                          className="group flex items-center gap-2 rounded-full bg-raised py-1 pl-1 pr-3.5 text-note font-semibold transition-colors hover:bg-accent hover:text-bg">
                          <PlayerPhoto id={t.id} name={t.name} className="!h-8 !w-8 transition-transform duration-200 group-hover:scale-110" />{t.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-x-4 text-note">
                      {was && was.goalsP90 != null && <Link className="sh-link" to={`/mission?player=${was.id}`}>Lui trouver un remplaçant</Link>}
                      <Link className="sh-link" to={`/players?role=${encodeURIComponent(place.role)}`}>Chercher à ce poste</Link>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {weak.length > 0 && <p className="mt-3 text-note text-muted">Les joueurs proposés viennent de votre shortlist. Touchez-en un pour le voir entrer.</p>}
        </section>
      </div>
    </>
  )
}

const slot = (p: Player | undefined, i: number) => (p ? `p${p.id}` : `v${i}`)

const R = 46

/** The photo in a ring that fills with his rank. */
function Ringed({ player, level, fresh }: { player: Player; level?: Level; fresh: boolean }) {
  const rank = level?.rank ?? null
  const tone = rank === null ? 'text-line' : rank >= 67 ? 'text-up' : rank >= 34 ? 'text-warn' : 'text-down'
  return (
    <span className="relative grid h-14 w-14 place-items-center transition-transform duration-150 group-hover:-translate-y-0.5 lg:h-[4.25rem] lg:w-[4.25rem]">
      {fresh && <i aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-accent [animation:sh-pulse-ring_1.1s_ease-out_700ms_2_both]" />}
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / .22)" strokeWidth="7" />
        <circle cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" pathLength={100} strokeDasharray={`${rank ?? 0} 100`} className={cx(tone, 'transition-[stroke-dasharray] duration-700', rank === null && 'opacity-0')} />
      </svg>
      <PlayerPhoto id={player.id} name={player.name} className="!h-11 !w-11 !bg-white !text-pitch lg:!h-[3.4rem] lg:!w-[3.4rem]" />
    </span>
  )
}

function Total({ label, value, format, change, better }: { label: string; value: number; format: (n: number) => string; change: number; better: (d: number) => boolean }) {
  const shown = format(Math.abs(change))
  return (
    <div>
      <dt className="text-note text-muted">{label}</dt>
      <dd className="font-display text-2xl font-black tracking-[-0.03em]"><CountUp value={value} format={format} duration={700} /></dd>
      <dd className={cx('h-5 text-note font-semibold transition-opacity duration-300', change === 0 ? 'opacity-0' : better(change) ? 'text-up' : 'text-down')}>{change !== 0 && `${change > 0 ? '+' : '−'}${shown}`}</dd>
    </div>
  )
}

function totals(team: (Player | undefined)[]) {
  const ages = team.map((p) => (p ? ageOf(p) : null)).filter((a): a is number => a !== null)
  return {
    value: team.reduce((sum, p) => sum + (p?.marketValue ?? 0), 0),
    age: ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : 0,
  }
}

const sentence = (reasons: string[]) => { const s = reasons.join(', '); return `${s[0].toLocaleUpperCase('fr')}${s.slice(1)}.` }
const reading = (level?: Level) => (level?.rank == null ? 'valeur inconnue' : `valeur devant ${level.rank} % du championnat à son poste`)
