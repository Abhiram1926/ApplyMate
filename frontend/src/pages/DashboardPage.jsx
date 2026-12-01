import { Link } from 'react-router-dom'
import { Award, BarChart3, Briefcase, CalendarCheck, CalendarDays, FileText, Plus, ScanSearch, Star, TrendingUp, XCircle } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import Alert from '../components/common/Alert'
import { StatusBadge } from '../components/common/Badge'
import StatCard from '../components/dashboard/StatCard'
import UpcomingList from '../components/dashboard/UpcomingList'
import { ApplicationsOverTimeChart, StatusDistributionChart } from '../components/dashboard/Charts'
import { useApiQuery } from '../hooks/useApiQuery'
import { useAuth } from '../hooks/useAuth'
import { getDashboardAnalytics, getDashboardSummary } from '../services/dashboardService'
import { getErrorMessage } from '../utils/apiError'
import { formatDate } from '../utils/format'

const GETTING_STARTED = [
  { icon: Briefcase, title: 'Track your first application', text: 'Company, role, status and follow-up date.', to: '/applications' },
  { icon: FileText, title: 'Upload your resume', text: 'Keep versions and choose a default.', to: '/resumes' },
  { icon: ScanSearch, title: 'Analyze resume vs. job', text: 'See matching and missing skills.', to: '/ai/analyzer' },
]

export default function DashboardPage() {
  const { user } = useAuth()
  const summary = useApiQuery(() => getDashboardSummary(), [])
  const analytics = useApiQuery(() => getDashboardAnalytics(), [])
  const firstName = user?.full_name?.split(' ')[0]

  if (summary.loading && !summary.data) return <Spinner label="Loading dashboard…" />
  if (summary.error) return <Alert title="Could not load your dashboard">{getErrorMessage(summary.error)}</Alert>

  const s = summary.data

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={firstName ? `Welcome back, ${firstName}. Here's your job search at a glance.` : 'Your job search at a glance.'}
        actions={<Link to="/applications" className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"><Plus className="size-4" aria-hidden="true" /> Track an application</Link>}
      />

      {s.total_applications === 0 ? (
        <div className="space-y-6">
          <Card>
            <EmptyState icon={BarChart3} title="No applications tracked yet" description="Once you add applications, this page shows your totals, interviews, offers, response rate and charts, all calculated from your own data." />
          </Card>
          <Card>
            <CardHeader title="Getting started" />
            <CardBody>
              <ol className="grid gap-4 md:grid-cols-3">
                {GETTING_STARTED.map((step, index) => (
                  <li key={step.title}>
                    <Link to={step.to} className="focus-ring flex h-full gap-3 rounded-lg border border-slate-100 p-4 hover:border-primary-200 hover:bg-primary-50/40">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700"><step.icon className="size-5" aria-hidden="true" /></span>
                      <span>
                        <span className="block text-sm font-medium text-ink">{index + 1}. {step.title}</span>
                        <span className="mt-0.5 block text-sm text-muted">{step.text}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <section aria-label="Key numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total applications" value={s.total_applications} icon={Briefcase} />
            <StatCard label="This month" value={s.applications_this_month} icon={CalendarDays} />
            <StatCard label="Shortlisted" value={s.shortlisted} icon={Star} hint="Assessment, interview or offer" />
            <StatCard label="Interviews scheduled" value={s.interviews_scheduled} icon={CalendarCheck} hint="Upcoming" />
            <StatCard label="Offers" value={s.offers} icon={Award} />
            <StatCard label="Rejected" value={s.rejected} icon={XCircle} />
            <StatCard
              className="col-span-2"
              label="Response rate"
              value={s.response_rate == null ? '–' : `${s.response_rate}%`}
              icon={TrendingUp}
              hint={s.response_rate == null ? 'Submit an application to see your response rate.' : s.response_rate_explained}
            />
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            {analytics.data ? (
              <ApplicationsOverTimeChart className="lg:col-span-2" data={analytics.data.applications_over_time} />
            ) : (
              <Card className="grid place-items-center lg:col-span-2"><Spinner label="Loading chart…" /></Card>
            )}
            <Card>
              <CardHeader title="Upcoming" description="Interviews, reminders and follow-ups" action={<Link to="/calendar" className="focus-ring rounded text-sm font-medium text-primary-700 hover:text-primary-900">Calendar</Link>} />
              <UpcomingList items={s.upcoming} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {analytics.data && <StatusDistributionChart data={analytics.data.status_distribution} />}
            <Card className="lg:col-span-2">
              <CardHeader title="Recent applications" action={<Link to="/applications" className="focus-ring rounded text-sm font-medium text-primary-700 hover:text-primary-900">View all</Link>} />
              <ul className="divide-y divide-slate-100">
                {s.recent_applications.map((application) => (
                  <li key={application.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <Link to={`/applications/${application.id}`} className="focus-ring block truncate rounded text-sm font-medium text-ink hover:text-primary-700">{application.job_title}</Link>
                      <p className="truncate text-xs text-muted">{application.company_name} · {formatDate(application.applied_on)}</p>
                    </div>
                    <StatusBadge status={application.status} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
