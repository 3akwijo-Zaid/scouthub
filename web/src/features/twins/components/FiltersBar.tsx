import { Select, Switch } from '@/ui'
import type { TwinFilters } from '../types'

const BUDGETS = [5, 10, 20, 40, 80]

/** Position, age, budget and the "replace him" switch. Changes apply immediately. */
export function FiltersBar({ value, onChange }: { value: TwinFilters; onChange: (f: TwinFilters) => void }) {
  const set = (patch: Partial<TwinFilters>) => onChange({ ...value, ...patch })
  return (
    <div className="grid grid-cols-2 items-end gap-4 md:flex md:flex-wrap">
      <Select label="Poste" className="md:w-48" value={value.position ?? ''} onChange={(v) => set({ position: v || undefined })}>
        <option value="">Le sien ou voisin</option>
        <option value="any">Tous</option>
        <option value="Attack">Attaquants</option>
        <option value="Midfield">Milieux</option>
        <option value="Defender">Défenseurs</option>
      </Select>
      <Select label="Âge" className="md:w-40" value={value.maxAge ?? 0} onChange={(v) => set({ maxAge: Number(v) || undefined })}>
        <option value={0}>Tous</option>
        {[21, 23, 25, 28, 30].map((a) => <option key={a} value={a}>{a} ans et moins</option>)}
      </Select>
      <Select label="Budget" className="md:w-40" value={value.maxValue ?? 0} onChange={(v) => set({ maxValue: Number(v) || undefined })}>
        <option value={0}>Sans limite</option>
        {BUDGETS.map((b) => <option key={b} value={b * 1e6}>{b} M€ et moins</option>)}
      </Select>
      <div className="col-span-2 md:mb-0.5 md:ml-2">
        <Switch label="Chercher un remplaçant" hint="Sans les joueurs de son club" checked={value.excludeOwnClub} onChange={(v) => set({ excludeOwnClub: v })} />
      </div>
    </div>
  )
}
