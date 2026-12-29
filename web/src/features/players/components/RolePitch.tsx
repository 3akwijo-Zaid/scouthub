import { roleLabel } from '@/lib/format'
import { Pitch, cx, spot } from '@/ui'
import { LINES, ROLE_SPOTS, rolesOf } from '../roles'

/** Choose roles by touching where they play; the buttons under the pitch take a whole line. */
export function RolePitch({ value, counts, onChange }: {
  value: string[]
  /** Players per role with the other filters applied. */
  counts: Map<string, number>
  onChange: (roles: string[]) => void
}) {
  const toggle = (roles: string[]) => {
    const all = roles.every((r) => value.includes(r))
    onChange(all ? value.filter((r) => !roles.includes(r)) : [...new Set([...value, ...roles])])
  }
  return (
    <div>
      <p className="sh-label mb-1.5">Poste</p>
      <Pitch portrait label="Choisir un ou plusieurs postes" className="mx-auto w-full max-w-[17rem]">
        {ROLE_SPOTS.map((s) => {
          const on = value.includes(s.role)
          const count = counts.get(s.role) ?? 0
          return (
            <button key={s.role} type="button" aria-pressed={on} style={spot(s.x, s.y, true)}
              aria-label={`${roleLabel(s.role)}, ${count} joueurs`} title={`${roleLabel(s.role)} : ${count.toLocaleString('fr-FR')}`}
              onClick={() => toggle([s.role])}
              className={cx('absolute grid h-10 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border text-note font-bold transition-[transform,background-color,color] duration-200 focus-visible:outline-white',
                on ? 'border-white bg-white text-pitch' : 'border-white/45 bg-pitch text-white hover:scale-110 hover:border-accent hover:bg-accent hover:text-bg')}>
              {s.short}
            </button>
          )
        })}
      </Pitch>
      <div className="mx-auto mt-2 grid max-w-[17rem] grid-cols-2 gap-1.5">
        {LINES.map(({ line, label }) => {
          const on = rolesOf(line).every((r) => value.includes(r))
          return (
            <button key={line} type="button" aria-pressed={on} onClick={() => toggle(rolesOf(line))}
              className={cx('h-9 rounded-control border text-note font-semibold transition-colors',
                on ? 'border-action bg-action text-bg' : 'border-line/40 bg-surface hover:border-line/80')}>
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
