import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

const TONES = {
  success: { icon: CheckCircle2, color: 'text-emerald-600' },
  error: { icon: XCircle, color: 'text-red-600' },
  warning: { icon: AlertTriangle, color: 'text-amber-600' },
  info: { icon: Info, color: 'text-sky-600' },
}

/*
  The fixed corner area where toasts appear.
  aria-live="polite": screen readers read new toasts aloud when they finish what they're saying.
  Error toasts use role="alert", which interrupts immediately.
*/
export default function ToastViewport({ toasts, onDismiss }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
    >
      {toasts.map((toast) => {
        const { icon: Icon, color } = TONES[toast.tone] ?? TONES.info
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 rounded-xl border border-line bg-surface p-4 shadow-raised"
          >
            <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">{toast.title}</p>
              {toast.description && <p className="mt-0.5 text-sm text-muted">{toast.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="focus-ring -m-1 rounded p-1 text-muted hover:bg-slate-100 hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
