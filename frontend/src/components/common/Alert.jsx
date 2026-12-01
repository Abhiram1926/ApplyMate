import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '../../utils/cn'

const TONES = {
  error: { icon: AlertCircle, classes: 'border-red-200 bg-red-50 text-red-800' },
  success: { icon: CheckCircle2, classes: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  info: { icon: Info, classes: 'border-sky-200 bg-sky-50 text-sky-800' },
  warning: { icon: AlertCircle, classes: 'border-amber-200 bg-amber-50 text-amber-900' },
}

// Inline message box, e.g. a form-level error. role="alert" makes screen readers announce it.
export default function Alert({ tone = 'error', title, children, className }) {
  const { icon: Icon, classes } = TONES[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-lg border p-3 text-sm', classes, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : undefined}>{children}</div>}
      </div>
    </div>
  )
}
