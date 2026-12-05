import { BarChart3, Briefcase, Handshake, MessagesSquare, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/common/PageHeader'
import Alert from '../components/common/Alert'
import { Card, CardHeader } from '../components/common/Card'
import CompanyAvatar from '../components/common/CompanyAvatar'
import Skeleton, { SkeletonCard } from '../components/common/Skeleton'
import StatCard from '../components/dashboard/StatCard'
import StatusPipeline from '../components/dashboard/StatusPipeline'
import { ApplicationsTrendChart, MonthlyActivityChart } from '../components/dashboard/Charts'
import { useApiQuery } from '../hooks/useApiQuery'
import { getDashboardAnalytics, getDashboardSummary } from '../services/dashboardService'
import { listCompanies } from '../services/companiesService'
import { getErrorMessage } from '../utils/apiError'
import { userTimeZone } from '../utils/datetime'

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–')

/*
  Conversion numbers are derived from the CURRENT status of each application (the API
  doesn't keep stage history), and every card says so: no invented trends.
*/
function conversions(distribution) {
  const count = (status) => distribution.find((row) => row.status === status)?.count ?? 0
  const total = distribution.reduce((sum, row) => sum + row.count, 0)
  const submitted = total - count('wishlist')
  const interviewing = count('interview') + count('offer')
  return { submitted, interviewing, offers: count('offer') }
}

export default function AnalyticsPage() {
  const analytics = useApiQuery(() => getDashboardAnalytics(), [])
  const summary = useApiQuery(() => getDashboardSummary(), [])
  const companies = useApiQuery(() => listCompanies({ pageSize: 100 }), [])
  const data = analytics.data
  const c = data ? conversions(data.status_distribution) : null

  return (
    <>
      <PageHeader title="Analytics" icon={BarChart3} description={`Trends calculated from your own data (timezone: ${userTimeZone}).`} />
      {analytics.error && <Alert title="Could not load analytics">{getErrorMessage(analytics.error)}</Alert>}

      <div className="space-y-6">
        <section aria-label="Conversion" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {!data || !summary.data ? (
            Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-2xl border border-line bg-surface p-5 shadow-card"><Skeleton className="h-3 w-24" /><Skeleton className="mt-4 h-7 w-16" /></div>
            ))
          ) : (
            <>
              <StatCard label="Submitted applications" value={c.submitted} icon={Briefcase} tone="primary" hint="Everything except Wishlist" />
              <StatCard label="Response rate" value={summary.data.response_rate == null ? '–' : `${summary.data.response_rate}%`} icon={TrendingUp} tone="sky" hint="Got any reply (assessment, interview, offer or rejection)" />
              <StatCard label="Interview rate" value={percent(c.interviewing, c.submitted)} icon={MessagesSquare} tone="violet" hint={`${c.interviewing} of ${c.submitted} are at interview or offer now`} />
              <StatCard label="Offer rate" value={percent(c.offers, c.submitted)} icon={Handshake} tone="emerald" hint={`${c.offers} of ${c.submitted} submitted became offers`} />
            </>
          )}
        </section>

        {!data ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3"><SkeletonCard lines={7} className="xl:col-span-2" /><SkeletonCard lines={7} /></div>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
              <ApplicationsTrendChart className="xl:col-span-2" data={data.applications_over_time} />
              <StatusPipeline data={data.status_distribution} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
              <MonthlyActivityChart className="xl:col-span-2" data={data.monthly_activity} />
              <TopCompanies companies={companies.data?.items} />
            </div>
          </>
        )}
      </div>
    </>
  )
}

function TopCompanies({ companies }) {
  const top = (companies ?? []).filter((company) => company.application_count > 0).sort((a, b) => b.application_count - a.application_count).slice(0, 6)
  const max = Math.max(1, ...top.map((company) => company.application_count))
  return (
    <Card>
      <CardHeader title="Applications by company" description="Where you've applied the most" />
      {!companies ? (
        <div className="space-y-4 p-6">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-6 w-full" />)}</div>
      ) : top.length === 0 ? (
        <p className="px-6 py-8 text-sm text-muted">No applications linked to companies yet.</p>
      ) : (
        <ol className="space-y-3.5 px-5 py-5 sm:px-6">
          {top.map((company) => (
            <li key={company.id} className="flex items-center gap-3">
              <CompanyAvatar name={company.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <Link to={`/companies/${company.id}`} className="focus-ring truncate rounded font-medium text-ink hover:text-primary-700">{company.name}</Link>
                  <span className="font-semibold tabular-nums text-ink">{company.application_count}</span>
                </div>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-primary-500" style={{ width: `${(company.application_count / max) * 100}%` }} />
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
