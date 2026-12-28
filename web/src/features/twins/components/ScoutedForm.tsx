import { useState, type FormEvent } from 'react'
import { Button } from '@/ui'
import { METRICS, type MetricKey, type ScoutedProfile } from '../types'

const POSITIONS = [
  { value: 'Attack', label: 'Attaquant' },
  { value: 'Midfield', label: 'Milieu' },
  { value: 'Defender', label: 'Défenseur' },
]

/**
 * Per-90 values of a scouted player who is not in the base (Botola, academy, lower league).
 * Empty fields are not compared; at least three are needed.
 */
export function ScoutedForm({ onSubmit, loading }: { onSubmit: (p: ScoutedProfile) => void; loading: boolean }) {
  const [name, setName] = useState('')
  const [club, setClub] = useState('')
  const [position, setPosition] = useState('Midfield')
  const [values, setValues] = useState<Partial<Record<MetricKey, string>>>({})
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const profile: ScoutedProfile = { name: name.trim() || undefined, club: club.trim() || undefined, position }
    let filled = 0
    for (const m of METRICS) {
      const raw = values[m.key]?.trim().replace(',', '.')
      if (!raw) continue
      const n = Number(raw)
      if (!Number.isFinite(n) || n < 0 || n > 30) {
        setError(`« ${m.label} » doit être un nombre entre 0 et 30.`)
        return
      }
      profile[m.key] = n
      filled++
    }
    if (filled < 3) {
      setError('Renseignez au moins trois statistiques.')
      return
    }
    setError(null)
    onSubmit(profile)
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Nom
          <input className="sh-input font-normal" value={name} onChange={(e) => setName(e.target.value)} placeholder="Joueur scouté" maxLength={150} />
        </label>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Club
          <input className="sh-input font-normal" value={club} onChange={(e) => setClub(e.target.value)} placeholder="Optionnel" maxLength={150} />
        </label>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Poste
          <select className="sh-input font-normal" value={position} onChange={(e) => setPosition(e.target.value)}>
            {POSITIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Statistiques par 90 minutes</legend>
        <p className="mt-1 text-sm text-muted">Laissez vide ce que vous ne connaissez pas : seules les valeurs saisies sont comparées.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {METRICS.map((m) => (
            <label key={m.key} className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">{m.label}</span>
              <input
                className="sh-input tabular-nums"
                inputMode="decimal"
                placeholder={m.hint}
                aria-label={`${m.label} par 90 minutes`}
                value={values[m.key] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [m.key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div>
        <Button type="submit" loading={loading}>Trouver ses jumeaux</Button>
      </div>
    </form>
  )
}
