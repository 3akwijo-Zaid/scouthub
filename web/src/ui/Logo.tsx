import { Shirt } from './Shirt'

/** ScoutHub mark: the green shirt with white sleeves. */
export function Logo({ withName = true, size = 'md', inverse = false }: { withName?: boolean; size?: 'md' | 'lg'; inverse?: boolean }) {
  const lg = size === 'lg'
  return (
    <span className="inline-flex items-center gap-2.5">
      <Shirt kit={inverse ? 'pitch' : 'home'} className={lg ? 'h-9 w-10' : 'h-7 w-8'} />
      {withName && <span className={`font-display font-bold tracking-tight ${lg ? 'text-2xl' : 'text-xl'}`}>ScoutHub</span>}
    </span>
  )
}
