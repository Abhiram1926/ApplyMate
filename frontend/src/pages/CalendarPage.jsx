import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, ExternalLink, Trash2, Video } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import Alert from '../components/common/Alert'
import Spinner from '../components/common/Spinner'
import InterviewFormModal from '../components/scheduling/InterviewFormModal'
import ReminderFormModal from '../components/scheduling/ReminderFormModal'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteReminder, getCalendarEvents, setInterviewStatus, setReminderDone } from '../services/schedulingService'
import { dayAtTen, formatTime, localDayKey, monthGrid, userTimeZone } from '../utils/datetime'
import { formatDate } from '../utils/format'
import { getErrorMessage } from '../utils/apiError'
import { cn } from '../utils/cn'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Event types are identities, so they get fixed categorical colors, a label and an icon (never color alone).
export const EVENT_TYPES = {
  interview: { label: 'Interview', dot: 'bg-[var(--color-chart-1)]', chip: 'bg-sky-50 text-sky-900', edge: 'border-l-[var(--color-chart-1)]' },
  reminder: { label: 'Reminder', dot: 'bg-[var(--color-chart-2)]', chip: 'bg-orange-50 text-orange-900', edge: 'border-l-[var(--color-chart-2)]' },
  follow_up: { label: 'Follow-up', dot: 'bg-[var(--color-chart-3)]', chip: 'bg-emerald-50 text-emerald-900', edge: 'border-l-[var(--color-chart-3)]' },
}

function eventDayKey(event) {
  return event.date ?? localDayKey(new Date(event.start))
}

export default function CalendarPage() {
  const { showToast } = useToast()
  const today = new Date()
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState(localDayKey(today))
  const [interviewOpen, setInterviewOpen] = useState(false)
  const [reminderOpen, setReminderOpen] = useState(false)

  const days = useMemo(() => monthGrid(month), [month])
  const rangeStart = days[0]
  const rangeEnd = new Date(days[41].getFullYear(), days[41].getMonth(), days[41].getDate() + 1)

  const query = useApiQuery(() => getCalendarEvents(rangeStart, rangeEnd), [month.getTime()])

  const eventsByDay = useMemo(() => {
    const groups = {}
    for (const event of query.data ?? []) (groups[eventDayKey(event)] ??= []).push(event)
    return groups
  }, [query.data])

  function shiftMonth(delta) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))
  }

  async function act(action, message) {
    try {
      await action()
      showToast({ title: message })
      query.reload({ silent: true })
    } catch (error) {
      showToast({ title: 'Something went wrong', description: getErrorMessage(error), tone: 'error' })
    }
  }

  const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)
  const selectedEvents = eventsByDay[selectedDay] ?? []

  return (
    <>
      <PageHeader
        title="Calendar"
        icon={CalendarDays}
        description={`Interviews, reminders and follow-ups, shown in your timezone (${userTimeZone}).`}
        actions={
          <>
            <Button variant="outline" leftIcon={Bell} onClick={() => setReminderOpen(true)}>Add reminder</Button>
            <Button leftIcon={CalendarPlus} onClick={() => setInterviewOpen(true)}>Schedule interview</Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
            <h2 className="text-lg font-bold tracking-tight" aria-live="polite">{monthTitle}</h2>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDay(localDayKey(today)) }}>Today</Button>
              <Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft className="size-4" aria-hidden="true" /></Button>
              <Button size="icon" variant="ghost" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight className="size-4" aria-hidden="true" /></Button>
            </div>
          </div>

          {query.error && <Alert className="m-4">{getErrorMessage(query.error)}</Alert>}

          <div role="grid" aria-label={monthTitle} className="grid grid-cols-7">
            {WEEKDAYS.map((day) => (
              <div key={day} role="columnheader" className="border-b border-slate-100 bg-slate-50/60 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">{day}</div>
            ))}
            {days.map((day) => {
              const key = localDayKey(day)
              const events = eventsByDay[key] ?? []
              const inMonth = day.getMonth() === month.getMonth()
              const isToday = key === localDayKey(today)
              const isSelected = key === selectedDay
              return (
                <button
                  key={key}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`${formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' })}, ${events.length} event${events.length === 1 ? '' : 's'}`}
                  onClick={() => setSelectedDay(key)}
                  className={cn(
                    'focus-ring flex min-h-16 flex-col items-stretch gap-1 border-b border-r border-slate-100 p-1.5 text-left transition-colors hover:bg-slate-50 sm:min-h-28',
                    !inMonth && 'bg-slate-50/70 text-slate-400',
                    isSelected && 'bg-primary-50/70 ring-2 ring-inset ring-primary-300 hover:bg-primary-50',
                  )}
                >
                  <span className={cn('grid size-7 place-items-center self-start rounded-full text-xs font-semibold', isToday && 'bg-primary-600 text-white shadow-sm shadow-primary-600/30')}>{day.getDate()}</span>
                  <span className="hidden flex-col gap-0.5 sm:flex">
                    {events.slice(0, 2).map((event) => (
                      <span key={event.id} className={cn('flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium', EVENT_TYPES[event.type].chip)}>
                        <span className={cn('size-1.5 shrink-0 rounded-full', EVENT_TYPES[event.type].dot)} aria-hidden="true" />
                        <span className="truncate" title={`${event.start ? `${formatTime(event.start)} · ` : ''}${event.title}`}>{event.title}</span>
                      </span>
                    ))}
                    {events.length > 2 && <span className="px-1 text-[11px] text-muted">+{events.length - 2} more</span>}
                  </span>
                  {/* Phones: dots only */}
                  {events.length > 0 && (
                    <span className="flex gap-0.5 sm:hidden" aria-hidden="true">
                      {events.slice(0, 3).map((event) => <span key={event.id} className={cn('size-1.5 rounded-full', EVENT_TYPES[event.type].dot)} />)}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap gap-4 px-4 py-3 text-xs text-muted" aria-label="Legend">
            {Object.entries(EVENT_TYPES).map(([type, meta]) => (
              <span key={type} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', meta.dot)} aria-hidden="true" />{meta.label}</span>
            ))}
          </div>
        </Card>

        <Card className="h-fit xl:sticky xl:top-24">
          <CardHeader title={formatDate(selectedDay, { weekday: 'long', day: 'numeric', month: 'long' })} description={`${selectedEvents.length} event(s)`} />
          <CardBody className="space-y-3">
            {query.loading && !query.data && <Spinner />}
            {selectedEvents.length === 0 && !query.loading && (
              <div className="py-6 text-center">
                <CalendarDays className="mx-auto size-6 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-sm text-muted">Nothing on this day.</p>
              </div>
            )}
            {selectedEvents.map((event) => {
              const [, id] = event.id.split(':')
              return (
                <div key={event.id} className={cn('rounded-xl border border-l-4 border-line p-3.5 transition-shadow hover:shadow-raised', EVENT_TYPES[event.type].edge)}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-ink">{event.title}</p>
                    <Badge tone={event.status === 'completed' || event.status === 'done' ? 'success' : event.status === 'cancelled' ? 'neutral' : 'primary'}>
                      {EVENT_TYPES[event.type].label}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {event.start ? formatTime(event.start) : 'All day'}
                    {event.duration_minutes ? ` · ${event.duration_minutes} min` : ''}
                    {event.type !== 'follow_up' && event.status ? ` · ${event.status}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {event.link && (
                      <a href={event.link} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary-700 hover:bg-primary-50">
                        <Video className="size-3.5" aria-hidden="true" /> Join <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    )}
                    {event.type === 'interview' && event.status === 'scheduled' && (
                      <Button size="sm" variant="ghost" leftIcon={Check} onClick={() => act(() => setInterviewStatus(id, 'completed'), 'Interview marked as completed')}>Completed</Button>
                    )}
                    {event.type === 'reminder' && (
                      <>
                        <Button size="sm" variant="ghost" leftIcon={Check} onClick={() => act(() => setReminderDone(id, event.status !== 'done'), event.status === 'done' ? 'Reminder reopened' : 'Reminder done')}>
                          {event.status === 'done' ? 'Reopen' : 'Done'}
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={Trash2} className="text-red-700" aria-label={`Delete reminder ${event.title}`} onClick={() => act(() => deleteReminder(id), 'Reminder deleted')}>Delete</Button>
                      </>
                    )}
                    {event.application_id && (
                      <Link to={`/applications/${event.application_id}`} className="focus-ring inline-flex h-8 items-center rounded-lg px-2 text-xs font-medium text-muted hover:bg-slate-100 hover:text-ink">Open application</Link>
                    )}
                  </div>
                </div>
              )
            })}
          </CardBody>
        </Card>
      </div>

      <InterviewFormModal
        open={interviewOpen}
        onClose={() => setInterviewOpen(false)}
        defaultStart={dayAtTen(selectedDay)}
        onSaved={() => { showToast({ title: 'Interview scheduled' }); query.reload({ silent: true }) }}
      />
      <ReminderFormModal
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        defaultDue={dayAtTen(selectedDay)}
        onSaved={() => { showToast({ title: 'Reminder added' }); query.reload({ silent: true }) }}
      />
    </>
  )
}
