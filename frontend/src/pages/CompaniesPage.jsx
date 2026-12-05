import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, Building2, ExternalLink, Globe, MapPin, Plus, Search, UserRound } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card } from '../components/common/Card'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import Pagination from '../components/common/Pagination'
import Alert from '../components/common/Alert'
import CompanyFormModal from '../components/companies/CompanyFormModal'
import SearchInput, { FilterBar } from '../components/common/SearchInput'
import { SkeletonCard } from '../components/common/Skeleton'
import CompanyAvatar from '../components/common/CompanyAvatar'
import { useApiQuery } from '../hooks/useApiQuery'
import { useDebounce } from '../hooks/useDebounce'
import { useToast } from '../hooks/useToast'
import { listCompanies } from '../services/companiesService'
import { getErrorMessage } from '../utils/apiError'

const PAGE_SIZE = 20

function websiteHost(url) {
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

function CompanyCard({ company }) {
  const recruiter = company.recruiter_name ?? company.recruiter_email
  return (
    <li className="group relative flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-raised">
      <div className="flex items-start gap-3">
        <CompanyAvatar name={company.name} className="size-11 rounded-xl text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-ink">
            {/* The stretched link makes the whole card clickable while keeping one real link. */}
            <Link to={`/companies/${company.id}`} className="focus-ring rounded after:absolute after:inset-0 after:rounded-2xl group-hover:text-primary-700">{company.name}</Link>
          </h2>
          <p className="truncate text-sm text-muted">{company.industry ?? 'Industry not set'}</p>
        </div>
        <span className="shrink-0 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-primary-700" title="Applications">
          {company.application_count} <span className="sr-only">applications</span><Briefcase className="ml-1 inline size-3.5 -translate-y-px" aria-hidden="true" />
        </span>
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center gap-2 text-muted"><dt><MapPin className="size-4" aria-label="Location" /></dt><dd className="truncate">{company.location ?? '–'}</dd></div>
        <div className="flex items-center gap-2 text-muted"><dt><UserRound className="size-4" aria-label="Recruiter" /></dt><dd className="truncate">{recruiter ?? 'No recruiter contact'}</dd></div>
        {company.website && (
          <div className="flex items-center gap-2">
            <dt><Globe className="size-4 text-muted" aria-label="Website" /></dt>
            <dd className="min-w-0">
              <a href={company.website.startsWith('http') ? company.website : `https://${company.website}`} target="_blank" rel="noreferrer noopener" className="focus-ring relative z-10 inline-flex max-w-full items-center gap-1 truncate rounded font-medium text-primary-700 hover:text-primary-800">
                {websiteHost(company.website)} <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </a>
            </dd>
          </div>
        )}
      </dl>
      {company.notes && <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-3 text-xs text-muted">{company.notes}</p>}
    </li>
  )
}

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
        icon={Building2}
        description={data ? `${data.total} compan${data.total === 1 ? 'y' : 'ies'}. The places you're applying to, with recruiter contacts.` : "Companies you're applying to, with recruiter contacts."}
        actions={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add company</Button>}
      />

      <FilterBar>
        <SearchInput
          label="Search companies"
          placeholder="Search by name, industry or location"
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
      </FilterBar>

      {query.error && <Alert className="mb-4" title="Could not load companies">{getErrorMessage(query.error)}</Alert>}

      {query.loading && !data ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <SkeletonCard key={index} lines={3} />)}</div>
      ) : data?.items.length ? (
        <>
          <ul aria-label="Companies" className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((company) => <CompanyCard key={company.id} company={company} />)}
          </ul>
          <Card className="mt-4 overflow-hidden empty:hidden">
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
          </Card>
        </>
      ) : (
        <Card>
          {debouncedSearch ? (
            <EmptyState icon={Search} title="No matches" description="Try a different search." />
          ) : (
            <EmptyState
              icon={Building2}
              title="No companies yet"
              description="Companies are also created automatically when you add an application."
              action={<Button leftIcon={Plus} onClick={() => setFormOpen(true)}>Add company</Button>}
            />
          )}
        </Card>
      )}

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
