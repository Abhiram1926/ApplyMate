import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Plus, Search } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card } from '../components/common/Card'
import Button from '../components/common/Button'
import DataTable from '../components/common/DataTable'
import EmptyState from '../components/common/EmptyState'
import Pagination from '../components/common/Pagination'
import Alert from '../components/common/Alert'
import CompanyFormModal from '../components/companies/CompanyFormModal'
import { useApiQuery } from '../hooks/useApiQuery'
import { useDebounce } from '../hooks/useDebounce'
import { useToast } from '../hooks/useToast'
import { listCompanies } from '../services/companiesService'
import { getErrorMessage } from '../utils/apiError'

const PAGE_SIZE = 20

const COLUMNS = [
  {
    key: 'name',
    header: 'Company',
    render: (row) => (
      <Link to={`/companies/${row.id}`} className="focus-ring rounded font-medium text-ink hover:text-primary-700">{row.name}</Link>
    ),
  },
  { key: 'industry', header: 'Industry', className: 'text-muted', render: (row) => row.industry ?? '-' },
  { key: 'location', header: 'Location', className: 'text-muted', render: (row) => row.location ?? '-' },
  { key: 'recruiter', header: 'Recruiter', className: 'text-muted', render: (row) => row.recruiter_name ?? row.recruiter_email ?? '-' },
  { key: 'application_count', header: 'Applications', className: 'text-right tabular-nums', headerClassName: 'text-right', render: (row) => row.application_count },
]

export default function CompaniesPage() {
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const debouncedSearch = useDebounce(search.trim())

  const query = useApiQuery(() => listCompanies({ search: debouncedSearch, page, pageSize: PAGE_SIZE }), [debouncedSearch, page])
  const data = query.data

  return (
    <>
      <PageHeader
        title="Companies"
        description="Companies you're applying to, with recruiter contacts."
        actions={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add company</Button>}
      />

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search companies"
          placeholder="Search by name, industry or location"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          className="focus-ring h-10 w-full rounded-lg border border-slate-300 bg-surface pl-9 pr-3 text-sm placeholder:text-slate-400"
        />
      </div>

      {query.error && <Alert className="mb-4" title="Could not load companies">{getErrorMessage(query.error)}</Alert>}

      <Card className="overflow-hidden">
        <DataTable
          caption="Companies"
          columns={COLUMNS}
          rows={data?.items ?? []}
          loading={query.loading && !data}
          emptyState={
            debouncedSearch ? (
              <EmptyState icon={Search} title="No matches" description="Try a different search." />
            ) : (
              <EmptyState
                icon={Building2}
                title="No companies yet"
                description="Companies are also created automatically when you add an application."
                action={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add company</Button>}
              />
            )
          }
        />
        {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />}
      </Card>

      <CompanyFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          showToast({ title: 'Company added', description: saved.name })
          query.reload({ silent: true })
        }}
      />
    </>
  )
}
