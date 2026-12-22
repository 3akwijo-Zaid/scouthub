export interface Bar {
  label: string
  value: number
  display: string
  detail?: string
}

/**
 * Horizontal bars for one measure (one colour), value written at the end of each bar.
 * Bars are focusable so the detail is reachable without a mouse.
 */
export function BarList({ bars, caption }: { bars: Bar[]; caption: string }) {
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <figure>
      <figcaption className="mb-3 text-sm text-muted">{caption}</figcaption>
      <ul className="grid gap-2">
        {bars.map((b) => (
          <li key={b.label} tabIndex={0} title={b.detail ?? `${b.label} : ${b.display}`}
            className="sh-dash-bar grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-3 rounded-md text-sm">
            <span className="truncate">{b.label}</span>
            <span className="h-3 rounded-full bg-line/10">
              <span className="block h-3 rounded-full bg-info transition-[width] duration-300"
                style={{ width: `${b.value > 0 ? Math.max(2, (b.value / max) * 100) : 0}%` }} />
            </span>
            <span className="text-right tabular-nums">{b.display}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
