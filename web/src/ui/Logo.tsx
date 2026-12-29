import { cx } from './cx'
import { Shirt } from './Shirt'

/** ScoutHub mark: the green shirt with white sleeves. `ink` is for green backgrounds. */
export function Logo({ size = 'md', inverse = false, tone, className }: { size?: 'md' | 'lg'; inverse?: boolean; tone?: 'ink'; className?: string }) {
  const lg = size === 'lg'
  return (
    <span className={cx('group inline-flex items-center gap-2.5', className)}>
      <Shirt kit={tone === 'ink' ? 'ink' : inverse ? 'pitch' : 'home'} className={cx('transition-transform duration-300 group-hover:-rotate-12', lg ? 'h-9 w-10' : 'h-8 w-9')} />
      <span className={cx('sh-stretch font-display font-black tracking-[-0.04em] [--rest:100%]', lg ? 'text-2xl' : 'text-xl')}>ScoutHub</span>
    </span>
  )
}
