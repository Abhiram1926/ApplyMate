import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarClock, Video } from 'lucide-react'
import Spinner from '../components/common/Spinner'
import { getDashboardSummary } from '../services/dashboardService'
import { formatDate, formatDateTime } from '../utils/format'
import { cn } from '../utils/cn'

const TYPE_META = {
  interview: { icon: Video, label: 'Interview', tint: 'bg-primary-50 text-primary-600' },
  reminder: { icon: Bell, label: 'Reminder', tint: 'bg-amber-50 text-amber-700' },
  follow_up: { icon: CalendarClock, label: 'Follow-up', tint: 'bg-emerald-50 text-emerald-700' },
}

/*
  The bell shows your REAL upcoming interviews, reminders and follow-ups (from the
  dashboard summary). It loads when opened, so pages don't pay for it on every visit.
*/
export default function NotificationsMenu() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState({ loading: false, items: null, error: false })
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    let active = true
    setState((current) => ({ ...current, loading: true, error: false }))
    getDashboardSummary()
      .then((summary) => active && setState({ loading: false, items: summary.upcoming ?? [], error: false }))
      .catch(() => active && setState({ loading: false, items: null, error: true }))

    function onPointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      active = false
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const overdue = state.items?.filter((item) => item.overdue).length ?? 0

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Notifications"
        className="focus-ring relative grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink"
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {overdue > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-red-500 ring-2 ring-surface" aria-hidden="true" />}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-pop overflow-hidden rounded-xl border border-line bg-surface shadow-overlay">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-ink">Upcoming</p>
            <Link to="/calendar" onClick={() => setOpen(false)} className="focus-ring rounded text-xs font-medium text-primary-700 hover:text-primary-800">Open calendar</Link>
          </div>
          {state.loading && !state.items ? (
            <div className="grid place-items-center py-8"><Spinner label="Loading notifications…" /></div>
          ) : state.error ? (
            <p className="px-4 py-6 text-sm text-muted">Couldn't load upcoming items. Try again in a moment.</p>
          ) : !state.items?.length ? (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto size-6 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-ink">You're all caught up</p>
              <p className="mt-0.5 text-xs text-muted">Interviews, reminders and follow-ups show up here.</p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {state.items.map((item) => {
                const meta = TYPE_META[item.type] ?? TYPE_META.reminder
                return (
                  <li key={`${item.type}-${item.id}`} className="flex gap-3 px-4 py-3">
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', meta.tint)}><meta.icon className="size-4" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{item.title}</p>
                      <p className="truncate text-xs text-muted">
                        {meta.label} · {item.all_day ? formatDate(item.at) : formatDateTime(item.at)}
                        {item.application && ` · ${item.application.company_name}`}
                      </p>
                    </div>
                    {item.overdue && <span className="self-start rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">Overdue</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
