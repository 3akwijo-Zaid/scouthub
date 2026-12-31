import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'
import { cx } from './cx'

/**
 * Modal built on <dialog>: the browser traps focus, closes on Escape and gives focus back to the
 * button that opened it. Bottom sheet on phones. Mount it to open it, unmount it to close it.
 * `wide` gives reading layouts (long reports) a broader column on desktop.
 */
export function Dialog({ title, onClose, children, locked = false, wide = false }: {
  title: string
  onClose: () => void
  children: ReactNode
  /** True while something is being sent: the dialog cannot be dismissed. */
  locked?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    const opener = document.activeElement as HTMLElement | null
    if (el && !el.open) el.showModal()
    return () => {
      el?.close()
      opener?.focus?.()
    }
  }, [])

  return (
    <dialog ref={ref} className={cx('sh-dialog', wide && 'sh-dialog-wide')} aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); if (!locked) onClose() }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose() }}>
      <div className="flex items-center justify-between gap-4 px-5 pb-2 pt-5 sm:px-6">
        <h2 id={titleId} className="text-section">{title}</h2>
        <button type="button" onClick={onClose} disabled={locked} aria-label="Fermer"
          className="-mr-2 grid h-10 w-10 place-items-center rounded-control text-muted hover:bg-mist hover:text-fg">
          <Icon name="close" />
        </button>
      </div>
      <div className="px-5 pb-6 sm:px-6">{children}</div>
    </dialog>
  )
}
