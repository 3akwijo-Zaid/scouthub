import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PlayerSearch } from '@/features/players/PlayerSearch'
import { num } from '@/lib/format'
import { remember } from '@/lib/recent'
import { Button, EmptyState, ErrorState, LoadingRows, PageHeader, Section, Segmented, cx, showToast } from '@/ui'
import { errorMessage, twinsForPlayer, twinsForProfile } from './api'
import { downloadBlob, twinCardBlob } from './cardImage'
import { FiltersBar } from './components/FiltersBar'
import { MirrorCard } from './components/MirrorCard'
import { ScoutedForm } from './components/ScoutedForm'
import { TwinList } from './components/TwinList'
import type { ScoutedProfile, TwinFilters, TwinResponse } from './types'

type Mode = 'player' | 'scouted'

const NO_FILTERS: TwinFilters = { excludeOwnClub: false }

/**
 * Statistical twin: players with the same per-90 profile as a target.
 * Target = a player of the base (?player=id, also usable as a link from a player page)
 * or a scouted player typed in by hand.
 */
export function TwinsPage() {
  const [params, setParams] = useSearchParams()
  const playerId = Number(params.get('player')) || undefined
  const [mode, setMode] = useState<Mode>('player')
  const [profile, setProfile] = useState<ScoutedProfile | null>(null)
  const [filters, setFilters] = useState<TwinFilters>(NO_FILTERS)
  const [result, setResult] = useState<TwinResponse | null>(null)
  const [selected, setSelected] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const ticket = useRef(0)
  const wanted = useRef(Number(params.get('twin')) || undefined)

  const run = useCallback((request: () => Promise<TwinResponse>) => {
    const t = ++ticket.current
    setLoading(true)
    setError(null)
    request()
      .then((r) => {
        if (t !== ticket.current) return
        setResult(r)
        // ?twin= opens on one face-to-face (link from a mission)
        setSelected(Math.max(0, r.twins.findIndex((t) => t.player.id === wanted.current)))
      })
      .catch((e) => {
        if (t !== ticket.current) return
        setResult(null)
        setError(errorMessage(e))
      })
      .finally(() => t === ticket.current && setLoading(false))
  }, [])

  useEffect(() => {
    if (mode === 'player' && playerId) run(() => twinsForPlayer(playerId, filters))
    else if (mode === 'scouted' && profile) run(() => twinsForProfile(profile, filters))
  }, [mode, playerId, profile, filters, run])

  const switchMode = (next: Mode) => {
    if (next === mode) return
    ticket.current++
    setMode(next)
    setResult(null)
    setError(null)
    setLoading(false)
  }

  const select = (index: number) => {
    setSelected(index)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (mode === 'player' && result?.target.id) {
      remember({ kind: 'twins', to: `/twins?player=${result.target.id}`, label: result.target.name, detail: 'Statistical Twin' })
    }
  }, [mode, result])

  const download = async () => {
    if (!result) return
    const match = result.twins[selected]
    setDownloading(true)
    try {
      const blob = await twinCardBlob(result.target, match, result.peers)
      downloadBlob(blob, `statistical-twin-${slug(result.target.name)}-${slug(match.player.name)}.png`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'L’image n’a pas pu être créée.')
    } finally {
      setDownloading(false)
    }
  }

  const match = result?.twins[selected]

  return (
    <>
      <PageHeader title="Statistical Twin"
        lead="Partez d’un joueur : nous cherchons celui qui fait le même métier, avec les mêmes forces. Aussi pour un joueur que vous avez observé et qui n’est pas dans la base." />

      <div className="rounded-panel bg-mist p-5 sm:p-6">
        <Segmented label="Point de départ" value={mode} onChange={switchMode} options={[
          { value: 'player', label: 'Un joueur de la base' },
          { value: 'scouted', label: 'Un joueur observé' },
        ]} />
        <div className="mt-5">
          {mode === 'player'
            ? <div className="max-w-md"><PlayerSearch label="Joueur de départ" value={result?.target.name ?? ''} onPick={(p) => setParams({ player: String(p.id) })} /></div>
            : <ScoutedForm loading={loading} onSubmit={setProfile} />}
        </div>
        <div className="mt-6"><FiltersBar value={filters} onChange={setFilters} /></div>
      </div>

      <div className="mt-8" aria-live="polite" aria-busy={loading}>
        {error && <ErrorState>{error}</ErrorState>}

        {!error && !result && !loading && (
          <EmptyState title={mode === 'player' ? 'Choisissez un joueur de départ' : 'Décrivez le joueur observé'}>
            {mode === 'player' ? 'Tapez son nom ci-dessus, ou ouvrez cette page depuis sa fiche.' : 'Saisissez au moins trois statistiques, puis lancez la recherche.'}
          </EmptyState>
        )}

        {loading && !result && <LoadingRows rows={4} className="h-16" label="Comparaison des profils" />}

        {result && match && (
          <div className={cx('grid gap-10 transition-opacity', loading && 'opacity-60')}>
            <MirrorCard result={result} match={match} onDownload={download} downloading={downloading} />
            <Section id="similaires" title={`Les ${result.twins.length} profils les plus proches`}
              note={`Sur ${num(result.candidates)} joueurs de son poste ou d’un poste voisin, avec au moins dix matchs complets.`}>
              <TwinList twins={result.twins} selected={selected} onSelect={select} />
            </Section>
          </div>
        )}

        {result && !match && !error && (
          <EmptyState title={result.setAside > 0 ? `Personne ne fait ce que fait ${result.target.name}` : 'Personne ne passe ces filtres'} action={<Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>Effacer les filtres</Button>}>
            {result.setAside > 0 && `${num(result.setAside)} joueurs passent ces filtres, mais aucun n’atteint la moitié de ses chiffres là où il est fort. `}Augmentez le budget ou l’âge, ou cherchez à tous les postes.
          </EmptyState>
        )}
      </div>
    </>
  )
}

function slug(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
