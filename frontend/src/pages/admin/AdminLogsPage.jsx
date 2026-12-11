import { useState } from 'react'
import { ScrollText } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Alert from '../../components/common/Alert'
import Pagination from '../../components/common/Pagination'
import Spinner from '../../components/common/Spinner'
import SearchInput, { FilterBar, FilterSelect } from '../../components/common/SearchInput'
import { Card } from '../../components/common/Card'
import { RefreshButton, SimpleTable, dateTime } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useDebounce } from '../../hooks/useDebounce'
import { getLogs } from '../../services/adminService'
import { getErrorMessage } from '../../utils/apiError'

const PAGE_SIZE = 25
const CATEGORIES = [
  { value: 'auth', label: 'Authentication' },
  { value: 'api', label: 'API errors (5xx)' },
  { value: 'ai', label: 'AI failures' },
  { value: 'app', label: 'Application errors' },
  { value: 'admin', label: 'Admin actions' },
]
const LEVELS = [
  { value: 'error', label: 'Errors' },
  { value: 'warning', label: 'Warnings' },
  { value: 'info', label: 'Info' },
]
const LEVEL_TONE = { info: 'info', warning: 'warning', error: 'danger' }

// Errors and security events, newest first. Logs never contain passwords, tokens or API keys.
export default function AdminLogsPage() {
  const [category, setCategory] = useState('')
  const [level, setLevel] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search.trim())
  const query = useApiQuery(() => getLogs({ category, level, search: debounced, page, pageSize: PAGE_SIZE }), [category, level, debounced, page])
  const filter = (setter) => (value) => {
    setter(value)
    setPage(1)
  }

  return (
    <>
      <PageHeader icon={ScrollText} eyebrow="Admin portal" title="Error logs" description="Failed sign-ins, server errors, AI failures and admin actions." actions={<RefreshButton query={query} />} />
      <FilterBar>
        <SearchInput value={search} onChange={filter(setSearch)} label="Search logs" placeholder="Search message, event or route…" className="sm:max-w-xs" />
        <FilterSelect label="Category" value={category} onChange={filter(setCategory)} allLabel="All categories" options={CATEGORIES} className="sm:w-52" />
        <FilterSelect label="Level" value={level} onChange={filter(setLevel)} allLabel="All levels" options={LEVELS} />
      </FilterBar>
      <Card>
        {query.error ? (
          <div className="p-5"><Alert>{getErrorMessage(query.error)}</Alert></div>
        ) : query.loading && !query.data ? (
          <div className="p-8"><Spinner label="Loading logs" /></div>
        ) : (
          <>
            <div className="px-5 pt-2 sm:px-6">
              <SimpleTable
                caption="Logs"
                rows={query.data.items}
                empty="No log entries match these filters."
                columns={[
                  { key: 'created_at', header: 'Time', render: (r) => <time dateTime={r.created_at} className="whitespace-nowrap tabular-nums text-muted">{dateTime(r.created_at)}</time> },
                  { key: 'level', header: 'Level', render: (r) => <Badge tone={LEVEL_TONE[r.level] ?? 'neutral'}>{r.level}</Badge> },
                  { key: 'category', header: 'Category', render: (r) => <span className="capitalize">{r.category}</span> },
                  { key: 'event', header: 'Event', render: (r) => <span className="font-mono text-xs">{r.event}</span> },
                  { key: 'message', header: 'Details', render: (r) => <span className="block max-w-md text-ink">{r.message || '-'}{r.route && <span className="block font-mono text-xs text-muted">{r.route}</span>}</span> },
                ]}
              />
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
          </>
        )}
      </Card>
    </>
  )
}
