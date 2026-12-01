import { Link } from 'react-router-dom'
import { Bell, CalendarClock, Video } from 'lucide-react'
import Badge from '../common/Badge'
import { formatDate, formatDateTime } from '../../utils/format'

const TYPE_META = {
  interview: { icon: Video, label: 'Interview' },
  reminder: { icon: Bell, label: 'Reminder' },
  follow_up: { icon: CalendarClock, label: 'Follow-up' },
}

// Next interviews, open reminders and follow-up dates (from /dashboard/summary).
export default function UpcomingList({ items }) {
  if (!items.length) {
    return <p className="px-5 py-6 text-sm text-muted">Nothing scheduled. Add interviews or reminders from the <Link to="/calendar" className="font-medium text-primary-700 underline">calendar</Link>.</p>
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => {
        const meta = TYPE_META[item.type]
        return (
          <li key={`${item.type}-${item.id}`} className="flex gap-3 px-5 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-muted">
              <meta.icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">
                {item.title}
                {item.application && <span className="font-normal text-muted"> · {item.application.job_title} @ {item.application.company_name}</span>}
              </p>
              <p className="text-xs text-muted">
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
