import { useState } from 'react'
import { playerLine } from '@/lib/format'
import { PlayerName, Select } from '@/ui'
import { money, num } from '../format'
import type { PlayerRow } from '../types'

type By = 'value' | 'goals' | 'assists'

/** Five players of the league, by value or by production. */
export function TopLists({ mostValuable, topScorers, topCreators }: {
  mostValuable: PlayerRow[]
  topScorers: PlayerRow[]
  topCreators: PlayerRow[]
}) {
  const [by, setBy] = useState<By>('value')
  const rows = by === 'value' ? mostValuable : by === 'goals' ? topScorers : topCreators
  const metric = (p: PlayerRow) => (by === 'value' ? money(p.marketValue) : num(by === 'goals' ? p.goalsP90 : p.assistsP90, 2))

  return (
    <div>
      <Select label="Classer par" value={by} onChange={(v) => setBy(v as By)}>
        <option value="value">Valeur</option>
        <option value="goals">Buts par 90 minutes</option>
        <option value="assists">Passes décisives par 90 minutes</option>
      </Select>
      <ol className="mt-2 divide-y divide-line/20">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-4 py-2.5">
            <PlayerName id={p.id} name={p.name} to={`/players/${p.id}`} line={playerLine({ position: p.position, club: p.club, age: p.age })} />
            <span className="whitespace-nowrap font-semibold">{metric(p)}</span>
          </li>
        ))}
        {rows.length === 0 && <li className="py-3 text-note text-muted">Personne n’a joué assez de minutes pour ce classement.</li>}
      </ol>
      {by !== 'value' && <p className="mt-1 text-note text-muted">À partir de 900 minutes jouées.</p>}
    </div>
  )
}
