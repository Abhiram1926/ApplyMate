import { APPLICATION_STATUSES } from '../../utils/applicationStatus'
import { cn } from '../../utils/cn'

// Compact status dropdown used on Kanban cards and the detail page. Needs an accessible label.
export default function StatusSelect({ value, onChange, label = 'Status', disabled, className }) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'focus-ring h-8 rounded-lg border border-slate-300 bg-surface px-2 text-xs font-medium text-ink hover:border-slate-400 disabled:opacity-60',
        className,
      )}
    >
      {APPLICATION_STATUSES.map((status) => (
        <option key={status.value} value={status.value}>{status.label}</option>
      ))}
    </select>
  )
}
