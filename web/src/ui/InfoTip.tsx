import { useId, type ReactNode } from 'react'
import { usePopover } from './hooks'
import { Icon } from './Icon'
import { cx } from './cx'

/** Small "?" button that opens a plain-language definition beside its trigger. */
export function InfoTip({ label, children, className }: { label: string; children?: ReactNode; className?: string }) {
  const { open, setOpen, ref } = usePopover<HTMLSpanElement>()
  const id = useId()
  return (
    <span ref={ref} className={cx('relative inline-flex align-middle', className)}>
      <button type="button" aria-label={`Définition : ${label}`} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(!open)}
        className="grid h-5 w-5 place-items-center rounded-full border border-line/50 text-[0.65rem] font-bold text-muted transition-colors hover:border-accent hover:text-accent">
        <Icon name="info" className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-1/2 top-7 z-40 w-64 -translate-x-1/2 rounded-xl border border-line/30 bg-raised p-3 text-note font-normal leading-snug text-fg shadow-xl shadow-black/40">
          {children ?? 'Définition à venir.'}
        </span>
      )}
    </span>
  )
}
