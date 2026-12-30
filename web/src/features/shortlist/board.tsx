import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cx, Icon } from '@/ui'
import { FORMATIONS } from './formations'

const KEYS = Object.keys(FORMATIONS)
const LINES = [['4', 'Quatre derrière'], ['3', 'Trois derrière'], ['5', 'Cinq derrière']] as const

export const nextFormation = (key: string, step: 1 | -1) => KEYS[(KEYS.indexOf(key) + step + KEYS.length) % KEYS.length]

/** The formation in scoreboard digits: arrows turn it, a press on the digits shows them all. */
export function FormationDial({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const [open, setOpen] = useState(false)
  const digits = value.split('-')
  const arrow = 'grid h-12 w-12 shrink-0 place-items-center rounded-full text-fg/80 transition-[color,transform,background-color] duration-200 hover:scale-110 hover:bg-accent hover:text-bg'
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <button type="button" className={arrow} aria-label="Formation précédente" onClick={() => onChange(nextFormation(value, -1))}><Icon name="back" className="h-7 w-7" /></button>
      <button type="button" aria-haspopup="dialog" aria-label={`Formation ${value}, voir toutes les formations`} onClick={() => setOpen(true)}
        className="flex min-w-[4.1ch] justify-center font-display text-[clamp(2.6rem,6vw,4.6rem)] font-black leading-none tracking-[-0.03em] transition-colors [font-stretch:75%] hover:text-accent">
        {digits.map((d, i) => (
          <span key={i} aria-hidden="true" className="flex">{i > 0 && <span className="px-[0.04em] text-fg/40">-</span>}
            <span className="sh-roll" style={{ '--n': d } as CSSProperties}><span>{[0, 1, 2, 3, 4, 5].map((n) => <i key={n}>{n}</i>)}</span></span>
          </span>
        ))}
      </button>
      <button type="button" className={arrow} aria-label="Formation suivante" onClick={() => onChange(nextFormation(value, 1))}><Icon name="next" className="h-7 w-7" /></button>
      {open && (
        <Wall title="Quelle formation ?" onClose={() => setOpen(false)}>
          {LINES.map(([n, label]) => <WallGroup key={n} label={label}>{KEYS.filter((k) => k.startsWith(n)).map((k) => <WallWord key={k} big on={k === value} onPick={() => { onChange(k); setOpen(false) }}>{k}</WallWord>)}</WallGroup>)}
        </Wall>
      )}
    </div>
  )
}

/** A choice as a wall of words in the colour of the menu, instead of a drop-down list. */
export function Wall({ title, search, onClose, children }: { title: string; search?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current, opener = document.activeElement as HTMLElement | null
    if (el && !el.open) el.showModal()
    return () => { el?.close(); opener?.focus?.() }
  }, [])
  return (
    <dialog ref={ref} aria-label={title} className="sh-menu" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="px-5 pb-16 pt-5 sm:px-10">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-[clamp(2.2rem,7vw,5.5rem)] font-black leading-[0.9] tracking-[-0.045em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-bg text-fg transition-transform duration-300 hover:rotate-90"><Icon name="close" /></button>
        </div>
        {search}
        <div className="mt-8 grid gap-8">{children}</div>
      </div>
    </dialog>
  )
}

export function WallGroup({ label, children }: { label: string; children: ReactNode }) {
  return <section><h3 className="text-lg font-bold opacity-75">{label}</h3><div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 sm:gap-x-9">{children}</div></section>
}

export function WallWord({ on, big, onPick, children }: { on: boolean; big?: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick}
      className={cx('sh-stretch font-display font-black leading-[1.12] tracking-[-0.035em] focus-visible:outline-bg', big ? 'text-[clamp(2.4rem,7vw,5rem)]' : 'text-[clamp(1.5rem,3.4vw,2.6rem)]', on && 'is-on underline decoration-[0.08em] underline-offset-[0.1em]')}>{children}</button>
  )
}
