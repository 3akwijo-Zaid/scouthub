import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ShortlistButton } from '@/features/shortlist/ShortlistButton'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { getPlayer, type Player } from '@/features/players/api'
import { METRICS, ageOf, isGoalkeeper, metricValues, percentile, sameSeason, valueRange, type MetricKey } from '@/features/players/stats'
import { seasonLabel } from '@/features/players/seasons'
import { usePlayers } from '@/features/players/store'
import { getSeasons, type SeasonFigures } from '@/features/talents/api'
import { day, leagueLabel, money, num, roleLabel } from '@/lib/format'
import { COMPARE_COLORS, MetricRadar, colorFor, type RadarSeries } from './MetricRadar'
import { useCompare } from '@/lib/compare'
import { downloadCsv, slugify } from '@/lib/csv'
import { Button, ButtonLink, EmptyState, ErrorState, InfoTip, LoadingRows, PageHeader, PlayerName, Section, Tag, cx, showToast } from '@/ui'
import { glossaryByKey } from '@/lib/glossary'
import { CompareButton } from './CompareButton'

const METRIC_KEYS = METRICS.map((m) => m.key)

/** Side-by-side comparison of up to four players: percentile radar, stat table and context. */
export function ComparePage() {
  const [params, setParams] = useSearchParams()
  const compare = useCompare()
  const { players: all, status, error, load } = usePlayers()
  const [fetched, setFetched] = useState<Record<number, Player>>({})
  const [fetchError, setFetchError] = useState('')
  const idsParam = params.get('ids')

  useEffect(() => { load() }, [load])

  // a shared link carries the ids: load the players and fill the tray if it was empty
  useEffect(() => {
    if (!idsParam) return
    const ids = idsParam.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 4)
    if (ids.length === 0) return
    const current = useCompare.getState().players.map((p) => p.id)
    if (ids.join(',') === current.join(',')) return
    Promise.all(ids.map((id) => getPlayer(id).catch(() => null))).then((list) => {
      const found = list.filter((p): p is Player => p !== null)
      useCompare.getState().restore(found.map((p) => ({ id: p.id, name: p.name })))
      setFetched(Object.fromEntries(found.map((p) => [p.id, p])))
    }).catch(() => undefined)
  }, [idsParam])

  const selected = compare.players
  const missing = selected.filter((p) => !all.some((a) => a.id === p.id) && !fetched[p.id])
  const missingKey = missing.map((p) => p.id).join(',')
  useEffect(() => {
    if (missing.length === 0) return
    let live = true
    Promise.all(missing.map((p) => getPlayer(p.id).then((full) => [p.id, full] as const).catch(() => null)))
      .then((rows) => {
        if (!live) return
        const found = rows.filter((r): r is readonly [number, Player] => r !== null)
        if (found.length) setFetched((prev) => ({ ...prev, ...Object.fromEntries(found) }))
        if (found.length < missing.length) setFetchError('Un joueur du comparateur n’a pas pu être chargé.')
      })
      .catch(() => live && setFetchError('Les joueurs du comparateur n’ont pas pu être chargés.'))
    return () => { live = false }
  }, [missingKey])

  // every player can be taken in the season of one's choice: the great year of one against the present of another
  const [history, setHistory] = useState<Record<number, SeasonFigures[]>>({})
  const idsKey = selected.map((p) => p.id).join(',')
  useEffect(() => {
    let live = true
    for (const id of idsKey.split(',').filter(Boolean).map(Number)) {
      getSeasons(id).then((h) => live && setHistory((all) => ({ ...all, [id]: h.seasons.filter((s) => s.stats?.length) }))).catch(() => undefined) // without them the page compares today's figures
    }
    return () => { live = false }
  }, [idsKey])
  const [picked, setPicked] = useState<Record<number, string>>(() => Object.fromEntries((params.get('saisons') ?? '').split(',').map((x) => x.split(':')).filter((x) => x.length === 2).map(([id, s]) => [Number(id), s])))
  const seasonOf = (id: number) => history[id]?.find((s) => s.season === picked[id])

  const players = useMemo(() => selected.map((s) => fetched[s.id] ?? all.find((p) => p.id === s.id)).filter((p): p is Player => Boolean(p)).map((p) => {
    const chosen = history[p.id]?.find((s) => s.season === picked[p.id])
    if (!chosen) return p
    const figures = Object.fromEntries(METRIC_KEYS.map((k) => [k, chosen.stats?.find((x) => x.key === k)?.value ?? null]))
    return { ...p, ...figures, minutes: chosen.minutes, club: chosen.club ?? p.club, league: chosen.league ?? p.league, statsSeason: chosen.season }
  }), [selected, fetched, all, history, picked])
  const outfield = players.filter((p) => !isGoalkeeper(p))
  const pool = useMemo(() => all.filter((p) => (p.minutes ?? 0) >= 450 && !isGoalkeeper(p)), [all])

  const percentiles = useMemo(() => {
    const map = new Map<number, Record<MetricKey, number | null>>()
    for (const p of players) {
      const row = {} as Record<MetricKey, number | null>
      const season = history[p.id]?.find((s) => s.season === p.statsSeason)
      const sameYear = pool.filter((x) => sameSeason(x, p))
      for (const key of METRIC_KEYS) {
        if (season) { row[key] = season.stats?.find((x) => x.key === key)?.percentile ?? null; continue }
        const v = p[key]
        if (typeof v !== 'number' || !Number.isFinite(v) || isGoalkeeper(p)) { row[key] = null; continue }
        const values = metricValues(sameYear, key)
        const allValues = values.includes(v) ? values : [...values, v]
        row[key] = percentile(v, allValues)
      }
      map.set(p.id, row)
    }
    return map
  }, [players, pool, history])

  const series: RadarSeries[] = outfield.map((p) => {
    const index = players.indexOf(p)
    const row = percentiles.get(p.id)
    return { id: `p${p.id}`, name: picked[p.id] && p.statsSeason ? `${p.name}, ${seasonLabel(p.statsSeason)}` : p.name, color: colorFor(index), values: row ?? Object.fromEntries(METRIC_KEYS.map((k) => [k, null])) as Record<MetricKey, number | null> }
  })

  if (status === 'error' && players.length === 0) return <ErrorState onRetry={() => load(true)}>{error}</ErrorState>

  const years = players.filter((p) => seasonOf(p.id)).map((p) => `${p.id}:${p.statsSeason}`).join(',')
  const share = async () => {
    const url = `${window.location.origin}/comparer?ids=${players.map((p) => p.id).join(',')}${years ? `&saisons=${years}` : ''}`
    try { await navigator.clipboard.writeText(url); showToast('Lien du comparateur copié.') } catch { showToast('Copie impossible : sélectionnez l’adresse de la page.') }
  }

  const exportCsv = () => {
    if (players.length === 0) return
    const rows = players.map((p) => {
      const row: Record<string, string | number | null> = {
        name: p.name, role: roleLabel(p.subPosition ?? p.position), club: p.club ?? '', league: leagueLabel(p.league),
        age: ageOf(p), minutes: p.minutes ?? null, value: p.marketValue ?? null, fairValue: p.fairValue ?? null,
        contract: p.contractExpiration ?? '',
      }
      for (const key of METRIC_KEYS) row[key] = p[key] ?? null
      return row
    })
    const columns = [
      { key: 'name', label: 'Joueur' }, { key: 'role', label: 'Poste' }, { key: 'club', label: 'Club' }, { key: 'league', label: 'Championnat' },
      { key: 'age', label: 'Âge' }, { key: 'minutes', label: 'Minutes' }, { key: 'value', label: 'Valeur (€)' }, { key: 'fairValue', label: 'Juste valeur (€)' },
      { key: 'contract', label: 'Fin de contrat' },
      ...METRICS.map((m) => ({ key: m.key, label: `${m.label} / 90` })),
    ]
    downloadCsv(`comparaison-${players.map((p) => slugify(p.name)).join('-vs-')}.csv`, columns, rows)
    showToast('Comparaison exportée en CSV.')
  }

  return (
    <>
      <PageHeader title="Comparer les joueurs"
        lead="Deux à quatre profils côte à côte : percentiles parmi les joueurs de champ, statistiques par 90 minutes, valeur et contrat."
        actions={players.length > 0 && (
          <>
            <Button variant="secondary" onClick={() => void share()}><span aria-hidden="true">↗</span>Partager</Button>
            <Button variant="secondary" onClick={exportCsv}>Exporter CSV</Button>
          </>
        )} />

      {selected.length === 0 ? (
        <EmptyState title="Le comparateur est vide" action={<ButtonLink to="/players">Chercher un joueur</ButtonLink>}>
          Ajoutez des joueurs depuis leur fiche, la recherche ou la shortlist. Ils restent dans le comparateur pendant que vous naviguez.
          <span className="mt-3 block max-w-sm"><PlayerSearch label="Ajouter un joueur" onPick={(p) => { compare.add({ id: p.id, name: p.name }); setParams({}, { replace: true }) }} /></span>
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end gap-3">
            <div className="min-w-[16rem] max-w-sm flex-1">
              <PlayerSearch label="Ajouter un joueur" clearOnPick onPick={(p) => {
                compare.add({ id: p.id, name: p.name })
                setParams({ ids: [...compare.players, { id: p.id, name: p.name }].map((x) => x.id).join(',') }, { replace: true })
              }} />
            </div>
            {fetchError && <p className="text-note text-warn">{fetchError}</p>}
            {missing.length > 0 && players.length === 0 && <LoadingRows rows={2} label="Chargement des joueurs" className="h-10" />}
          </div>

          {players.length > 0 && (
            <>
              <Section id="radar" title="Profil en percentiles"
                note="Chaque axe va de 1 à 100 : le rang du joueur parmi ceux de son poste, la même saison, avec au moins 450 minutes.">
                {outfield.length === 0 ? (
                  <p className="text-muted">Les gardiens n’ont pas de statistiques par 90 dans la base : comparez-les sur leur contexte et leurs rapports.</p>
                ) : (
                  <div className="rounded-panel bg-mist p-2 sm:p-5">
                    <MetricRadar series={series} metrics={METRICS} height={380} />
                  </div>
                )}
              </Section>

              <Section id="chiffres" title="Chiffres clés" className="mt-10">
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparaison des joueurs">
                  <table className="sh-table min-w-[36rem]">
                    <thead>
                      <tr>
                        <th scope="col">Critère</th>
                        {players.map((p, i) => (
                          <th key={p.id} scope="col" className="align-bottom">
                            <span className="block h-1.5 w-12 rounded-full" style={{ background: COMPARE_COLORS[i % COMPARE_COLORS.length] }} aria-hidden="true" />
                            <span className="mt-3 block font-display text-lg font-bold text-fg"><Link to={`/players/${p.id}`} className="hover:text-accent">{p.name}</Link></span>
                            <span className="mt-0.5 block text-note font-normal text-muted">{roleLabel(p.subPosition ?? p.position)}</span>
                            {(history[p.id]?.length ?? 0) > 1 && (
                              <select aria-label={`Saison de ${p.name}`} className="sh-input mt-2 !h-9 !w-auto !rounded-full !text-note" value={seasonOf(p.id)?.season ?? p.statsSeason ?? history[p.id][0].season}
                                onChange={(e) => setPicked((all) => ({ ...all, [p.id]: e.target.value }))}>
                                {history[p.id].map((s) => <option key={s.season} value={s.season}>{seasonLabel(s.season)}</option>)}
                              </select>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <ContextRow label="Club" values={players.map((p) => <>{p.club ?? '–'}{p.league ? <span className="block text-note text-muted">{leagueLabel(p.league)}</span> : null}</>)} />
                      <ContextRow label="Âge" values={players.map((p) => ageOf(p) ?? '–')} />
                      <ContextRow label="Minutes" values={players.map((p) => num(p.minutes))} />
                      <ContextRow label="Valeur marchande" values={players.map((p) => money(p.marketValue))} />
                      <ContextRow label="Juste valeur" values={players.map((p) => valueRange(p.fairValue))} />
                      <ContextRow label="Fin de contrat" values={players.map((p) => p.contractExpiration ? day(p.contractExpiration) : '–')} />
                      {METRICS.map((m) => {
                        const values = players.map((p) => p[m.key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
                        const bestValue = values.length > 0 ? Math.max(...values) : null
                        const hasWinner = new Set(values).size > 1
                        return (
                          <tr key={m.key}>
                            <th scope="row" className="!text-body !font-semibold !text-fg">
                              <span className="inline-flex items-center gap-1.5">{m.label}<InfoTip label={glossaryByKey.get(m.key)?.label ?? m.label}>{glossaryByKey.get(m.key)?.definition}</InfoTip></span>
                            </th>
                            {players.map((p) => {
                              const value = p[m.key]
                              const pct = percentiles.get(p.id)?.[m.key] ?? null
                              const best = hasWinner && typeof value === 'number' && value === bestValue
                              return (
                                <td key={p.id} className={cx('relative', best && 'bg-accent/[0.06]')}>
                                  <span className={cx('flex flex-wrap items-center gap-x-1.5 gap-y-0.5', best ? 'text-accent' : 'font-semibold')}>
                                    {best && <span aria-hidden="true" className="text-[0.7em]">▲</span>}
                                    <span className={cx(best && 'font-display text-lg font-black leading-none [font-stretch:85%]')}>{typeof value === 'number' ? num(value, 2) : '–'}</span>
                                    {best && <><Tag tone="accent">Meilleur</Tag><span className="sr-only">sur ce critère</span></>}
                                  </span>
                                  <span className="mt-1 flex items-center gap-2 text-note text-muted">
                                    {pct != null ? `devant ${pct} %` : isGoalkeeper(p) ? 'gardien' : 'non comparé'}
                                  </span>
                                  {pct != null && <span className="mt-1 block h-1 w-full max-w-[8rem] rounded bg-raised" aria-hidden="true"><span className="block h-full rounded bg-current opacity-80" style={{ width: `${pct}%`, color: COMPARE_COLORS[players.indexOf(p) % COMPARE_COLORS.length] }} /></span>}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Section>

              <Section id="fiches" title="Fiches" className="mt-10">
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {players.map((p, i) => (
                    <li key={p.id} className="flex flex-col gap-3 rounded-panel bg-mist p-4">
                      <PlayerName id={p.id} name={p.name} to={`/players/${p.id}`} line={[roleLabel(p.subPosition ?? p.position), ageOf(p) != null && `${ageOf(p)} ans`].filter(Boolean).join(', ')} />
                      <div className="flex flex-wrap gap-2">
                        <ButtonLink to={`/players/${p.id}`} size="sm" variant="secondary">Fiche</ButtonLink>
                        <ButtonLink to={`/twins?player=${p.id}&twin=${players.find((x) => x.id !== p.id)?.id ?? ''}`} size="sm" variant="secondary">Statistical Twin</ButtonLink>
                        <ShortlistButton compact player={p} />
                        <CompareButton compact player={p} />
                      </div>
                      <p className="flex items-center gap-2 text-note text-muted"><span className="inline-block h-2 w-8 rounded-full" style={{ background: colorFor(i) }} aria-hidden="true" />Couleur du profil dans le radar</p>
                    </li>
                  ))}
                </ul>
              </Section>
            </>
          )}
        </>
      )}
    </>
  )
}

function ContextRow({ label, values }: { label: string; values: ReactNode[] }) {
  return (
    <tr>
      <th scope="row" className="!font-semibold !text-fg">{label}</th>
      {values.map((v, i) => <td key={i}>{v}</td>)}
    </tr>
  )
}
