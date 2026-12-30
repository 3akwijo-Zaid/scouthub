import { cx } from './cx'

export type Kit = 'ink' | 'home' | 'away' | 'pitch' | 'empty' | 'empty-dark'

const KITS: Record<Kit, { body: string; sleeves: string; stroke?: string; text: string }> = {
  /** the player being studied */
  home: { body: 'rgb(var(--sh-accent))', sleeves: '#fff', text: 'rgb(var(--sh-bg))' },
  /** the player he is compared with */
  away: { body: 'rgb(var(--sh-blue))', sleeves: '#fff', text: 'rgb(var(--sh-bg))' },
  ink: { body: 'rgb(var(--sh-bg))', sleeves: '#fff', text: '#fff' },
  /** a player on the pitch */
  pitch: { body: '#fff', sleeves: 'rgb(var(--sh-accent))', text: 'rgb(var(--sh-pitch))' },
  /** a position nobody covers */
  empty: { body: 'rgb(255 255 255 / 0.05)', sleeves: 'transparent', stroke: 'rgb(255 255 255 / 0.6)', text: '#fff' },
  'empty-dark': { body: 'transparent', sleeves: 'transparent', stroke: 'currentColor', text: 'inherit' },
}

const BODY = 'M16 4c2 3.4 5 5 8 5s6-1.6 8-5l3 1.3V41a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V5.3z'
const LEFT = 'M13 5.3 3.6 9.9a2 2 0 0 0-.9 2.6l3.8 8.2a1.6 1.6 0 0 0 2.2.8L13 19.2z'
const RIGHT = 'M35 5.3l9.4 4.6a2 2 0 0 1 .9 2.6l-3.8 8.2a1.6 1.6 0 0 1-2.2.8L35 19.2z'

/** A player, drawn as his shirt. `label` is one to three characters (initials or position). */
export function Shirt({ kit = 'home', label, className }: { kit?: Kit; label?: string; className?: string }) {
  const k = KITS[kit]
  const dashed = kit.startsWith('empty')
  return (
    <svg viewBox="0 0 48 46" className={cx('block', className)} aria-hidden="true">
      <g stroke={k.stroke ?? 'rgb(var(--sh-bg) / 0.6)'} strokeWidth={dashed ? 2.4 : 2.2} strokeLinejoin="round" strokeDasharray={kit === 'empty' ? '3 2.4' : undefined}>
        <path d={LEFT} fill={k.sleeves} />
        <path d={RIGHT} fill={k.sleeves} />
        <path d={BODY} fill={k.body} />
      </g>
      {label && (
        <text x="24" y="29.5" textAnchor="middle" fontSize={label.length > 2 ? 8.5 : 11} fontWeight="700" fill={k.text}
          fontFamily='"Archivo Variable", system-ui, sans-serif'>{label}</text>
      )}
    </svg>
  )
}

export function initials(name: string): string {
  const parts = name.trim().split(/[\s-]+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
