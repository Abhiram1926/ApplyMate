import { Card } from '../common/Card'
import { cn } from '../../utils/cn'

// A single headline number. The best "chart" for one value is no chart at all.
export default function StatCard({ label, value, icon: Icon, hint, className }) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span className="grid size-8 place-items-center rounded-lg bg-primary-50 text-primary-700">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  )
}
