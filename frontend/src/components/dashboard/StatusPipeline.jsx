import { Link } from 'react-router-dom'
import { Card, CardHeader } from '../common/Card'
import { getStatusMeta } from '../../utils/applicationStatus'
import { cn } from '../../utils/cn'

// Dot colors match the status badges used everywhere else, so a status looks the same on every page.
const DOT = {
  neutral: 'bg-slate-400',
  info: 'bg-sky-500',
  secondary: 'bg-secondary-500',
  primary: 'bg-primary-600',
  success: 'bg-emerald-500',
  danger: 'bg-red-500',
  warning: 'bg-amber-500',
}

/*
  Where applications are right now: every status with its exact count and share.
  Plain HTML bars: the numbers are printed, so nothing depends on hovering or on color.
*/
export default function StatusPipeline({ data, className }) {
  const total = data.reduce((sum, row) => sum + row.count, 0)
  const max = Math.max(1, ...data.map((row) => row.count))

  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title="Application pipeline" description={`Current status of your ${total} application${total === 1 ? '' : 's'}`} />
      <ul className="flex-1 space-y-3.5 px-5 py-5 sm:px-6">
        {data.map((row) => {
          const meta = getStatusMeta(row.status)
          const share = total ? Math.round((row.count / total) * 100) : 0
          return (
            <li key={row.status}>
              <Link to={`/applications?status=${row.status}`} className="focus-ring group block rounded-md">
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium text-ink group-hover:text-primary-700">
                    <span className={cn('size-2 rounded-full', DOT[meta.tone])} aria-hidden="true" />
                    {meta.label}
                  </span>
                  <span className="tabular-nums text-muted">
                    <span className="font-semibold text-ink">{row.count}</span> · {share}%
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-primary-500 transition-[width] duration-700" style={{ width: `${(row.count / max) * 100}%` }} />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
