import { cn } from '../../utils/cn'
import { getStatusMeta } from '../../utils/applicationStatus'

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-500/15',
  primary: 'bg-primary-50 text-primary-700 ring-primary-600/15',
  secondary: 'bg-secondary-50 text-secondary-700 ring-secondary-600/15',
  info: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  danger: 'bg-red-50 text-red-700 ring-red-600/15',
}

export default function Badge({ tone = 'neutral', dot = false, className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  )
}

// <StatusBadge status="interview" />  ->  violet-ish "Interview" pill. Color + text, never color alone.
export function StatusBadge({ status }) {
  const meta = getStatusMeta(status)
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}
