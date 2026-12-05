import { Link } from 'react-router-dom'
import { Bell, CalendarCheck2, CalendarClock, Video } from 'lucide-react'
import Badge from '../common/Badge'
import { formatDate, formatDateTime } from '../../utils/format'
import { cn } from '../../utils/cn'

const TYPE_META = {
  interview: { icon: Video, label: 'Interview', tint: 'bg-primary-50 text-primary-600' },
  reminder: { icon: Bell, label: 'Reminder', tint: 'bg-amber-50 text-amber-700' },
  follow_up: { icon: CalendarClock, label: 'Follow-up', tint: 'bg-emerald-50 text-emerald-700' },
}

// Next interviews, open reminders and follow-up dates (from /dashboard/summary).
export default function UpcomingList({ items }) {
  if (!items.length) {
    return (
      <div className="px-6 py-10 text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-xl bg-slate-50 text-slate-400"><CalendarCheck2 className="size-5" aria-hidden="true" /></span>
        <p className="mt-3 text-sm font-medium text-ink">Nothing scheduled</p>
        <p className="mt-0.5 text-sm text-muted">
          Add interviews or reminders from the <Link to="/calendar" className="font-medium text-primary-700 underline-offset-2 hover:underline">calendar</Link>.
        </p>
      </div>
    )
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => {
        const meta = TYPE_META[item.type] ?? TYPE_META.reminder
        return (
          <li key={`${item.type}-${item.id}`} className="flex gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-6">
            <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl', meta.tint)}>
              <meta.icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{item.title}</p>
              {item.application && <p className="truncate text-xs text-muted">{item.application.job_title} @ {item.application.company_name}</p>}
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                {meta.label} · {item.all_day ? formatDate(item.at) : formatDateTime(item.at)}
              </p>
            </div>
            {item.overdue && <Badge tone="danger" className="self-start">Overdue</Badge>}
          </li>
        )
      })}
    </ul>
  )
}
