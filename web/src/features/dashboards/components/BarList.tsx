export interface Bar {
  label: string
  value: number
  display: string
  detail?: string
}

/** Horizontal bars for one measure (one colour), with the value written at the end. */
export function BarList({ bars, caption }: { bars: Bar[]; caption: string }) {
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <figure>
      <figcaption className="mb-3 font-semibold">{caption}</figcaption>
      <ul className="grid gap-2.5">
        {bars.map((b) => (
          <li key={b.label} title={b.detail} className="grid grid-cols-[8.5rem_1fr_4.75rem] items-center gap-3 text-note">
            <span className="truncate">{b.label}</span>
            <span className="h-3 bg-raised">
              <span className="block h-full bg-blue" style={{ width: `${b.value > 0 ? Math.max(1.5, (b.value / max) * 100) : 0}%` }} />
            </span>
            <span className="text-right font-semibold">{b.display}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
