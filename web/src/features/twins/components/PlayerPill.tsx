import { cx } from '@/ui'

/** One of the two players in a face-to-face, keyed by the colour of his side. */
export function PlayerPill({ name, tone }: { name: string; tone: 'target' | 'twin' }) {
  return (
    <span className="inline-flex max-w-[15rem] items-center gap-2 rounded-full border border-line/25 bg-bg/50 px-3 py-1.5 text-note font-semibold text-fg">
      <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', tone === 'target' ? 'bg-sky' : 'bg-accent')} aria-hidden="true" />
      <span className="truncate">{name}</span>
    </span>
  )
}
