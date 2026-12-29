import { create } from 'zustand'

interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

const useToasts = create<{ toast: Toast | null }>(() => ({ toast: null }))
let timer: ReturnType<typeof setTimeout> | undefined

/** Short confirmation at the bottom of the screen, with an optional way to undo. */
export function showToast(text: string, action?: Toast['action']) {
  clearTimeout(timer)
  useToasts.setState({ toast: { id: Date.now(), text, action } })
  timer = setTimeout(() => useToasts.setState({ toast: null }), action ? 7000 : 4000)
}

export function Toaster() {
  const toast = useToasts((s) => s.toast)
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:bottom-6">
      {toast && (
        <div key={toast.id} className="pointer-events-auto flex items-center gap-4 rounded-control border border-line/40 bg-raised px-4 py-3 shadow-lg shadow-black/40">
          <span>{toast.text}</span>
          {toast.action && (
            <button type="button" className="font-semibold text-accent underline underline-offset-4"
              onClick={() => { toast.action?.run(); useToasts.setState({ toast: null }) }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
