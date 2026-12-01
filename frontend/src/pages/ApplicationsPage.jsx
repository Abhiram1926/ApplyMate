import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, Columns3, Plus, Search, Table2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card } from '../components/common/Card'
import Button from '../components/common/Button'
import DataTable from '../components/common/DataTable'
import EmptyState from '../components/common/EmptyState'
import Pagination from '../components/common/Pagination'
import Alert from '../components/common/Alert'
import Spinner from '../components/common/Spinner'
import { StatusBadge } from '../components/common/Badge'
import ApplicationFormModal from '../components/applications/ApplicationFormModal'
import ApplicationsBoard from '../components/applications/ApplicationsBoard'
import { useApiQuery } from '../hooks/useApiQuery'
import { useDebounce } from '../hooks/useDebounce'
import { useToast } from '../hooks/useToast'
import { listApplications, updateApplicationStatus } from '../services/applicationsService'
import { APPLICATION_STATUSES, getStatusMeta } from '../utils/applicationStatus'
import { formatDate } from '../utils/format'
import { getErrorMessage } from '../utils/apiError'
import { cn } from '../utils/cn'

const PAGE_SIZE = 20
const BOARD_LIMIT = 100

const COLUMNS = [
  {
    key: 'job_title',
    header: 'Role',
    sortable: true,
    render: (row) => (
      <Link to={`/applications/${row.id}`} className="focus-ring rounded font-medium text-ink hover:text-primary-700">
        {row.job_title}
      </Link>
    ),
  },
  { key: 'company', header: 'Company', sortable: true, render: (row) => row.company.name },
  { key: 'status', header: 'Status', sortable: true, render: (row) => <StatusBadge status={row.status} /> },
  { key: 'location', header: 'Location', className: 'text-muted', render: (row) => row.location ?? '-' },
  { key: 'applied_on', header: 'Applied', sortable: true, className: 'text-muted', render: (row) => formatDate(row.applied_on) },
  { key: 'follow_up_on', header: 'Follow up', sortable: true, className: 'text-muted', render: (row) => formatDate(row.follow_up_on) },
]

export default function ApplicationsPage() {
  const { showToast } = useToast()
  const [view, setView] = useState('table')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sort, setSort] = useState({ key: 'applied_on', direction: 'desc' })
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const debouncedSearch = useDebounce(search.trim())

  const isBoard = view === 'board'
  const query = useApiQuery(
    () =>
      listApplications({
        search: debouncedSearch,
        statuses: !isBoard && statusFilter ? [statusFilter] : undefined,
        sort: sort.key,
        direction: sort.direction,
        page: isBoard ? 1 : page,
        pageSize: isBoard ? BOARD_LIMIT : PAGE_SIZE,
      }),
    [debouncedSearch, statusFilter, sort.key, sort.direction, page, isBoard],
  )

  // Any filter change goes back to page 1.
  function changeFilter(setter) {
    return (value) => {
      setter(value)
      setPage(1)
    }
  }

  async function handleStatusChange(application, nextStatus) {
    const previous = application.status
    setUpdatingId(application.id)
    // Optimistic update: move the card immediately, undo if the API fails.
    query.setData((data) => ({ ...data, items: data.items.map((item) => (item.id === application.id ? { ...item, status: nextStatus } : item)) }))
    try {
      await updateApplicationStatus(application.id, nextStatus)
      showToast({ title: `Moved to ${getStatusMeta(nextStatus).label}` })
    } catch (error) {
      query.setData((data) => ({ ...data, items: data.items.map((item) => (item.id === application.id ? { ...item, status: previous } : item)) }))
      showToast({ title: 'Could not update status', description: getErrorMessage(error), tone: 'error' })
    } finally {
      setUpdatingId(null)
    }
  }

  const data = query.data
  const hasFilters = Boolean(debouncedSearch || statusFilter)
  const isEmpty = data && data.total === 0

  return (
    <>
      <PageHeader
        title="Applications"
        description="Every job you're tracking, in one place."
        actions={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add application</Button>}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search applications"
            placeholder="Search by role, company or location"
            value={search}
            onChange={(event) => changeFilter(setSearch)(event.target.value)}
            className="focus-ring h-10 w-full rounded-lg border border-slate-300 bg-surface pl-9 pr-3 text-sm placeholder:text-slate-400"
          />
        </div>
        {!isBoard && (
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => changeFilter(setStatusFilter)(event.target.value)}
            className="focus-ring h-10 rounded-lg border border-slate-300 bg-surface px-3 text-sm"
          >
            <option value="">All statuses</option>
            {APPLICATION_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </select>
        )}
        <div role="group" aria-label="View" className="inline-flex rounded-lg border border-slate-300 bg-surface p-0.5">
          {[
            { id: 'table', label: 'Table', icon: Table2 },
            { id: 'board', label: 'Board', icon: Columns3 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={cn('focus-ring inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium', view === id ? 'bg-primary-50 text-primary-800' : 'text-muted hover:text-ink')}
            >
              <Icon className="size-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>

      {query.error && (
        <Alert className="mb-4" title="Could not load applications">
          {getErrorMessage(query.error)}{' '}
          <button type="button" className="font-medium underline" onClick={() => query.reload()}>Try again</button>
        </Alert>
      )}

      {isEmpty && !hasFilters ? (
        <Card>
          <EmptyState
            icon={Briefcase}
            title="No applications yet"
            description="Add the first job you've applied to, or one you plan to apply to (status: Wishlist)."
            action={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add application</Button>}
          />
        </Card>
      ) : isBoard ? (
        query.loading && !data ? <Spinner label="Loading board…" /> : <ApplicationsBoard applications={data?.items ?? []} onStatusChange={handleStatusChange} updatingId={updatingId} />
      ) : (
        <Card className="overflow-hidden">
          <DataTable
            caption="Job applications"
            columns={COLUMNS}
            rows={data?.items ?? []}
            loading={query.loading && !data}
            sort={sort}
            onSortChange={changeFilter(setSort)}
            emptyState={<EmptyState icon={Search} title="No matches" description="Try a different search or status filter." />}
          />
          {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />}
        </Card>
      )}

      {isBoard && data && data.total > BOARD_LIMIT && (
        <p className="mt-2 text-sm text-muted">Showing the {BOARD_LIMIT} most recent applications. Use the table view to see all.</p>
      )}

      <ApplicationFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          showToast({ title: 'Application added', description: `${saved.job_title} at ${saved.company.name}` })
          query.reload({ silent: true })
        }}
      />
    </>
  )
}
