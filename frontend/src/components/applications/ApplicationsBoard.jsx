import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import StatusSelect from './StatusSelect'
import { APPLICATION_STATUSES } from '../../utils/applicationStatus'
import { formatDate } from '../../utils/format'
import { StatusBadge } from '../common/Badge'

/*
  Kanban board: one column per status.
  Cards move between columns with the status dropdown. It's keyboard and screen-reader
  friendly, unlike drag-and-drop, which needs a lot of extra work to be accessible.
*/
export default function ApplicationsBoard({ applications, onStatusChange, updatingId }) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {APPLICATION_STATUSES.map((status) => {
        const cards = applications.filter((application) => application.status === status.value)
        return (
          <section key={status.value} aria-label={`${status.label} column`} className="flex w-72 shrink-0 flex-col rounded-xl bg-slate-100/70 p-3">
            <header className="mb-3 flex items-center justify-between px-1">
              <StatusBadge status={status.value} />
              <span className="text-xs font-medium text-muted">{cards.length}</span>
            </header>
            <ul className="flex flex-col gap-2">
              {cards.map((application) => (
                <li key={application.id} className="rounded-lg border border-slate-200 bg-surface p-3 shadow-sm">
                  <Link to={`/applications/${application.id}`} className="focus-ring block rounded text-sm font-medium text-ink hover:text-primary-700">
                    {application.job_title}
                  </Link>
                  <p className="text-sm text-muted">{application.company.name}</p>
                  {application.location && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                      <MapPin className="size-3" aria-hidden="true" /> {application.location}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">{formatDate(application.applied_on)}</span>
                    <StatusSelect
                      label={`Status for ${application.job_title} at ${application.company.name}`}
                      value={application.status}
                      disabled={updatingId === application.id}
                      onChange={(next) => onStatusChange(application, next)}
                    />
                  </div>
                </li>
              ))}
              {cards.length === 0 && <li className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-muted">Empty</li>}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
