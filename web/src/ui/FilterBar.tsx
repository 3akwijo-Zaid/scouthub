import { useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { PHONE, useMedia } from './hooks'

/**
 * Search first, filters next to it. On phones the filters move into a sheet behind a button
 * that says how many are active.
 */
export function FilterBar({ search, children, active = 0, onReset, summary }: {
  search?: ReactNode
  children?: ReactNode
  active?: number
  onReset?: () => void
  /** Result count, announced when it changes. */
  summary?: ReactNode
}) {
  const phone = useMedia(PHONE)
  const [open, setOpen] = useState(false)
  const reset = active > 0 && onReset && <Button variant="ghost" size="sm" onClick={onReset}>Effacer les filtres</Button>

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-end gap-3">
        {search && <div className="min-w-0 flex-1 basis-56 md:max-w-sm">{search}</div>}
        {children && (phone ? (
          <Button variant="secondary" onClick={() => setOpen(true)}><Icon name="filters" className="h-4 w-4" />Filtres{active > 0 && ` (${active})`}</Button>
        ) : children)}
        {!phone && reset}
      </div>
      {summary && <p className="mt-3 text-note text-muted" aria-live="polite">{summary}</p>}
      {phone && open && (
        <Dialog title="Filtres" onClose={() => setOpen(false)}>
          <div className="grid gap-4">{children}</div>
          <div className="mt-6 flex justify-between gap-3">
            {reset || <span />}
            <Button onClick={() => setOpen(false)}>Voir les résultats</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
