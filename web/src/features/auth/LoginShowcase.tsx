import { ELEVEN } from '@/features/players/roles'
import { Pitch, Shirt, cx, spot } from '@/ui'

const COVERED = new Set(['gb', 'dc1', 'dd', 'mdf', 'mc', 'ag', 'bu'])

/** Login brand pane: a team with positions still to fill, which is the job ScoutHub helps with. */
export function LoginShowcase() {
  return (
    <div className="flex min-h-0 flex-col justify-center gap-9 py-8 short:gap-5 short:py-4">
      <p className="max-w-[14ch] font-display text-5xl font-bold leading-[1.06] xl:text-6xl short:text-4xl tiny:hidden">Qui manque à votre équipe ?</p>
      <TeamSketch className="w-full max-w-[44rem] border border-white/25 short:max-w-[34rem] tiny:max-w-[28rem]" />
    </div>
  )
}

export function TeamSketch({ className }: { className?: string }) {
  return (
    <Pitch className={cx('text-white', className)}>
      {ELEVEN.map((s) => (
        <span key={s.id} className="absolute w-[9.5%] -translate-x-1/2 -translate-y-1/2" style={spot(s.x, s.y)}>
          <Shirt kit={COVERED.has(s.id) ? 'pitch' : 'empty'} className="w-full" />
        </span>
      ))}
    </Pitch>
  )
}
