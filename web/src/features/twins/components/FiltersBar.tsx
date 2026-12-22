import type { TwinFilters } from '../types'

const BUDGETS = [
  { value: 0, label: 'Sans limite' },
  { value: 5_000_000, label: '5 M€' },
  { value: 10_000_000, label: '10 M€' },
  { value: 20_000_000, label: '20 M€' },
  { value: 40_000_000, label: '40 M€' },
  { value: 80_000_000, label: '80 M€' },
]

/** Position, age, budget and the "replace this player" switch. Changes apply immediately. */
export function FiltersBar({ value, onChange, replaceLabel }: {
  value: TwinFilters
  onChange: (f: TwinFilters) => void
  replaceLabel: string
}) {
  const set = (patch: Partial<TwinFilters>) => onChange({ ...value, ...patch })
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Poste
        <select className="sh-input h-10 w-44 py-0 font-normal" value={value.position ?? ''}
          onChange={(e) => set({ position: e.target.value || undefined })}>
          <option value="">Même poste</option>
          <option value="any">Tous les postes</option>
          <option value="Attack">Attaquants</option>
          <option value="Midfield">Milieux</option>
          <option value="Defender">Défenseurs</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Âge max
        <select className="sh-input h-10 w-32 py-0 font-normal" value={value.maxAge ?? 0}
          onChange={(e) => set({ maxAge: Number(e.target.value) || undefined })}>
          <option value={0}>Tous</option>
          {[21, 23, 25, 28, 30].map((a) => <option key={a} value={a}>{a} ans</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Budget max
        <select className="sh-input h-10 w-36 py-0 font-normal" value={value.maxValue ?? 0}
          onChange={(e) => set({ maxValue: Number(e.target.value) || undefined })}>
          {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      </label>
      <label className="flex h-10 cursor-pointer items-center gap-3 text-sm">
        <span className="sh-twins-switch">
          <input type="checkbox" checked={value.excludeOwnClub} onChange={(e) => set({ excludeOwnClub: e.target.checked })} />
          <span aria-hidden="true" />
        </span>
        <span>
          <span className="font-semibold">{replaceLabel}</span>
          <span className="block text-xs text-muted">exclut les joueurs de son club</span>
        </span>
      </label>
    </div>
  )
}
