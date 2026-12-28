import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Spinner, cx } from '@/ui'
import { errorMessage, twinsForPlayer, twinsForProfile } from './api'
import { downloadBlob, twinCardBlob } from './cardImage'
import { FiltersBar } from './components/FiltersBar'
import { MirrorCard } from './components/MirrorCard'
import { PlayerPicker } from './components/PlayerPicker'
import { ScoutedForm } from './components/ScoutedForm'
import { TwinList } from './components/TwinList'
import type { ScoutedProfile, TwinFilters, TwinResponse } from './types'
import './twins.css'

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

  const run = useCallback((request: () => Promise<TwinResponse>) => {
    const t = ++ticket.current
    setLoading(true)
    setError(null)
    request()
      .then((r) => {
        if (t !== ticket.current) return
        setResult(r)
        setSelected(0)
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

  const download = async () => {
    if (!result) return
    const match = result.twins[selected]
    setDownloading(true)
    try {
      const blob = await twinCardBlob(result.target, match)
      downloadBlob(blob, `jumeau-${slug(result.target.name)}-${slug(match.player.name)}.png`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "L'image n'a pas pu être créée.")
    } finally {
      setDownloading(false)
    }
  }

  const match = result?.twins[selected]

  return (
    <div className="sh-twins mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-bold">Jumeau statistique</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Les joueurs qui ont le même profil par 90 minutes : pour situer un joueur scouté par rapport aux joueurs
        connus, ou trouver qui peut remplacer un joueur qui quitte le club.
      </p>

      <div className="mt-8 rounded-xl border border-line/15 bg-surface p-5 sm:p-6">
        <div role="tablist" aria-label="Type de joueur" className="mb-6 inline-flex rounded-lg bg-bg p-1">
          {(['player', 'scouted'] as const).map((m) => (
            <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => switchMode(m)}
              className={cx('rounded-md px-4 py-2 text-sm font-semibold transition',
                mode === m ? 'bg-raised text-fg' : 'text-muted hover:text-fg')}>
              {m === 'player' ? 'Joueur de la base' : 'Joueur scouté'}
            </button>
          ))}
        </div>

        {mode === 'player' ? (
          <PlayerPicker
            initialQuery={result && mode === 'player' ? result.target.name : ''}
            onPick={(p) => setParams({ player: String(p.id) })}
          />
        ) : (
          <ScoutedForm loading={loading} onSubmit={setProfile} />
        )}

        <div className="mt-6 border-t border-line/10 pt-5">
          <FiltersBar value={filters} onChange={setFilters}
            replaceLabel={mode === 'player' ? 'Remplacer ce joueur' : 'Exclure son club'} />
        </div>
      </div>

      <div className="mt-8" aria-live="polite">
        {error && <Alert tone="danger">{error}</Alert>}

        {!error && !result && !loading && (
          <p className="text-muted">
            {mode === 'player'
              ? 'Cherchez un joueur pour voir ses jumeaux statistiques.'
              : 'Saisissez au moins trois statistiques du joueur scouté.'}
          </p>
        )}

        {loading && !result && (
          <p className="flex items-center gap-3 text-muted"><Spinner className="h-4 w-4" /> Calcul des jumeaux…</p>
        )}

        {result && match && (
          <div className={cx('grid gap-6 transition-opacity', loading && 'opacity-60')}>
            <MirrorCard target={result.target} match={match} onDownload={download} downloading={downloading} />
            <div>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold">Autres jumeaux</h2>
                <p className="text-sm text-muted">
                  {result.candidates.toLocaleString('fr-FR')} joueurs comparés sur {result.comparedOn.length} statistiques
                </p>
              </div>
              <TwinList twins={result.twins} selected={selected} onSelect={setSelected} />
            </div>
          </div>
        )}

        {result && !match && !error && (
          <Alert tone="info">
            Aucun joueur ne passe ces filtres. Élargissez le poste, l'âge ou le budget.
          </Alert>
        )}
      </div>
    </div>
  )
}

function slug(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
