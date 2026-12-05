import { cn } from '../../utils/cn'

// Icon tints per metric. Text always stays in ink/muted; color only marks the icon tile.
export const STAT_TONES = {
  primary: 'bg-primary-50 text-primary-600 ring-primary-100',
  violet: 'bg-secondary-50 text-secondary-600 ring-secondary-100',
  sky: 'bg-sky-50 text-sky-600 ring-sky-100',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  red: 'bg-red-50 text-red-600 ring-red-100',
}

/*
  A single headline number. The best "chart" for one value is no chart at all.
  Every value comes from the API: no invented trends or comparisons.
*/
export default function StatCard({ label, value, icon: Icon, hint, tone = 'primary', className, children }) {
  return (
    <div className={cn('group rounded-2xl border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-raised', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {Icon && (
          <span className={cn('grid size-9 place-items-center rounded-xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105', STAT_TONES[tone])}>
            <Icon className="size-[18px]" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-[30px] font-bold leading-none tabular-nums tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  )
}
