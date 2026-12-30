import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { inline, money, plural, roleLabel } from '@/lib/format'
import { cx, Delta, Icon, Stadium, type Actor } from '@/ui'
import { usePlayers } from '@/features/players/store'
import type { WatchItem } from './api'
import { FormationDial, nextFormation } from './board'
import { bestFormation, DEFAULT_FORMATION, FORMATIONS, lineUp } from './formations'

const FORM_KEY = 'scouthub.eleven-formation'

/**
 * The shortlist as a starting eleven, in the stadium. A dashed shirt is a position nobody covers yet; the floodlight
 * follows the place you press.
 */
export function ElevenBoard({ items, compact = false }: { items: WatchItem[]; compact?: boolean }) {
  const players = usePlayers((s) => s.players)
  const [formation, setFormation] = useState(() => {
    try { const f = localStorage.getItem(FORM_KEY); return f && FORMATIONS[f] ? f : DEFAULT_FORMATION } catch { return DEFAULT_FORMATION }
  })
  const [spotted, setSpotted] = useState<string | null>(null)

  const { slots, more, missing, totals, best } = useMemo(() => {
    const roleOf = new Map(players.map((p) => [p.id, p.subPosition ?? p.position]))
    const candidates = items.map((item) => ({ item, role: roleOf.get(item.playerId) ?? item.position ?? '' }))
    const seated = lineUp(FORMATIONS[formation], candidates)
    const slots = FORMATIONS[formation].map((place, i) => ({ place, item: seated[i], key: seated[i] ? `p${seated[i].playerId}` : `v${i}` }))
    const placed = seated.filter((x): x is WatchItem => !!x)
    const ages = placed.map((w) => w.age).filter((a): a is number => typeof a === 'number')
    return {
      slots,
      more: items.length - placed.length,
      missing: slots.filter((s) => !s.item),
      best: bestFormation(candidates, formation),
      totals: {
        covered: placed.length,
        value: placed.reduce((sum, w) => sum + (w.marketValue ?? 0), 0),
        avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
      },
    }
  }, [items, players, formation])

  const actors = useMemo<Actor[]>(() => slots.map(({ place, item, key }) => {
    const role = roleLabel(place.role), pct = item?.valueChangePct
    return {
      key, x: place.x, y: place.y, id: item?.playerId, name: item?.name ?? role,
      label: item ? `${item.name}, ${inline(role)}` : `Personne : ${inline(role)}`,
      rank: item ? 100 : null, tone: pct == null || Math.round(pct) === 0 ? undefined : pct > 0 ? 'up' : 'down',
    }
  }), [slots])
  const seat = slots.find((s) => s.key === spotted) ?? missing[0] ?? slots[0]

  const choose = (key: string) => {
    setFormation(key)
    setSpotted(null)
    try { localStorage.setItem(FORM_KEY, key) } catch { /* private mode */ }
  }

  return (
    <div>
      <Stadium actors={actors} label={`Shortlist par poste, formation ${formation}`} selected={seat.key} onSelect={setSpotted}
        onSwipe={(d) => choose(nextFormation(formation, d))} className={cx('h-[34rem]', compact ? 'lg:h-[38rem]' : 'sm:h-[42rem] lg:h-[46rem]')} />
      <div className={cx('relative z-10 -mt-6 grid items-start gap-x-12 gap-y-6 px-4 sm:px-8', !compact && 'lg:px-10', 'md:grid-cols-[auto_minmax(0,1fr)]')}>
        <div>
          <FormationDial value={formation} onChange={choose} />
          <p className="mt-2 text-note text-muted">
            <strong className="font-semibold text-fg">{totals.covered}/11</strong> postes couverts{totals.avgAge != null && <>, âge moyen {totals.avgAge} ans</>}{totals.value > 0 && <>, {money(totals.value)}</>}
          </p>
          {best.key !== formation && <button type="button" className="sh-link mt-1 text-left text-note" onClick={() => choose(best.key)}>Votre shortlist remplit mieux un {best.key} ({best.covered}/11)</button>}
        </div>
        <section aria-live="polite" aria-label="Sous le projecteur" className="min-w-0">
          <div key={seat.key} className="motion-safe:animate-[sh-page_420ms_both]">
            <p className="font-semibold text-muted">{seat.item ? roleLabel(seat.place.role) : 'Il vous manque un'}</p>
            <h3 className="font-display text-[clamp(1.9rem,4.4vw,3.8rem)] font-black leading-[0.92] tracking-[-0.045em]">
              <Link className="group inline-flex items-baseline gap-2 hover:text-accent" to={seat.item ? `/players/${seat.item.playerId}` : `/players?role=${encodeURIComponent(seat.place.role)}`}>
                {seat.item ? seat.item.name : inline(roleLabel(seat.place.role))}<Icon name="next" className="h-[0.7em] w-[0.7em] shrink-0 transition-transform group-hover:translate-x-1.5" />
              </Link>
            </h3>
            <p className="mt-1.5 text-muted">
              {seat.item ? <>{money(seat.item.marketValue)}{seat.item.valueChangePct != null && Math.round(seat.item.valueChangePct) !== 0 && <>, <Delta pct={seat.item.valueChangePct} /> depuis l’ajout</>}</> : 'Touchez le nom du poste pour chercher un joueur.'}
            </p>
          </div>
          <p className="mt-3 text-note text-muted">
            {missing.length > 0 ? <>{plural(missing.length, 'maillot')} encore vide{missing.length > 1 && 's'}. </> : 'Onze complet pour cette formation. '}
            {more > 0 && <Link to="/shortlist" className="sh-link">{plural(more, 'autre joueur', 'autres joueurs')} sur le banc</Link>}
          </p>
        </section>
      </div>
    </div>
  )
}
