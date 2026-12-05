import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, Award, BarChart3, Briefcase, CalendarCheck, CalendarDays, Eye, FileText, GraduationCap,
  Plus, ScanSearch, Sparkles, Star, TrendingUp, Upload, XCircle,
} from 'lucide-react'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'
import Alert from '../components/common/Alert'
import Skeleton, { SkeletonCard } from '../components/common/Skeleton'
import { StatusBadge } from '../components/common/Badge'
import CompanyAvatar from '../components/common/CompanyAvatar'
import StatCard from '../components/dashboard/StatCard'
import StatusPipeline from '../components/dashboard/StatusPipeline'
import UpcomingList from '../components/dashboard/UpcomingList'
import { ApplicationsTrendChart } from '../components/dashboard/Charts'
import { useApiQuery } from '../hooks/useApiQuery'
import { useAuth } from '../hooks/useAuth'
import { getDashboardAnalytics, getDashboardSummary } from '../services/dashboardService'
import { getErrorMessage } from '../utils/apiError'
import { workModeLabel } from '../utils/applicationStatus'
import { formatDate } from '../utils/format'
import { cn } from '../utils/cn'

const GETTING_STARTED = [
  { icon: Briefcase, title: 'Track your first application', text: 'Company, role, status and follow-up date.', to: '/applications?new=1' },
  { icon: FileText, title: 'Upload your resume', text: 'Keep versions and choose a default.', to: '/resumes' },
  { icon: ScanSearch, title: 'Analyze resume vs. job', text: 'See matching and missing skills.', to: '/ai/analyzer' },
]

const QUICK_ACTIONS = [
  { icon: Plus, label: 'Add application', text: 'Track a new role', to: '/applications?new=1', tint: 'bg-primary-50 text-primary-600' },
  { icon: Upload, label: 'Upload a resume', text: 'PDF, keep versions', to: '/resumes', tint: 'bg-sky-50 text-sky-600' },
  { icon: Sparkles, label: 'Smart search', text: 'Search your jobs & resumes', to: '/ai/search', tint: 'bg-secondary-50 text-secondary-600' },
  { icon: GraduationCap, label: 'Prepare for an interview', text: '51 questions per job', to: '/ai/interview-prep', tint: 'bg-emerald-50 text-emerald-600' },
]

function greeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function DashboardPage() {
  const { user } = useAuth()
  const summary = useApiQuery(() => getDashboardSummary(), [])
  const analytics = useApiQuery(() => getDashboardAnalytics(), [])
  const firstName = user?.full_name?.split(' ')[0]

  if (summary.error) return <Alert title="Could not load your dashboard">{getErrorMessage(summary.error)}</Alert>
  const s = summary.data

  return (
    <div className="space-y-6">
      <Welcome firstName={firstName} />

      {!s ? (
        <DashboardSkeleton />
      ) : s.total_applications === 0 ? (
        <div className="space-y-6">
          <Card>
            <EmptyState icon={BarChart3} title="No applications tracked yet" description="Once you add applications, this page shows your totals, interviews, offers, response rate and charts, all calculated from your own data." />
          </Card>
          <Card>
            <CardHeader title="Getting started" description="Three steps to set up your job search" />
            <CardBody>
              <ol className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
                {GETTING_STARTED.map((step, index) => (
                  <li key={step.title}>
                    <Link to={step.to} className="focus-ring group flex h-full gap-3 rounded-xl border border-line p-4 transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-raised">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600"><step.icon className="size-5" aria-hidden="true" /></span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">{index + 1}. {step.title}</span>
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
        <>
          <KeyNumbers s={s} />

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
            {analytics.data ? (
              <ApplicationsTrendChart className="xl:col-span-2" data={analytics.data.applications_over_time} />
            ) : (
              <SkeletonCard lines={6} className="xl:col-span-2" />
            )}
            {analytics.data ? <StatusPipeline data={analytics.data.status_distribution} /> : <SkeletonCard lines={6} />}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
            <RecentApplications items={s.recent_applications} className="xl:col-span-2" />
            <Card>
              <CardHeader title="Upcoming activities" description="Interviews, reminders, follow-ups" action={<HeaderLink to="/calendar">Calendar</HeaderLink>} />
              <UpcomingList items={s.upcoming} />
            </Card>
          </div>
        </>
      )}

      <QuickActions />
    </div>
  )
}

function Welcome({ firstName }) {
  const today = new Date()
  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-gradient-to-br from-primary-100 via-secondary-50 to-transparent opacity-80 blur-2xl" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary-600">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-ink sm:text-[30px]">
            {greeting(today)}{firstName ? `, ${firstName}` : ''}!
          </h1>
          <p className="mt-1.5 text-sm text-muted sm:text-[15px]">Here&apos;s an overview of your job search journey.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/ai/search" className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink shadow-card transition-colors hover:bg-slate-50">
            <Sparkles className="size-4 text-secondary-600" aria-hidden="true" /> Smart search
          </Link>
          <Link to="/applications?new=1" className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white shadow-sm shadow-primary-600/20 transition-colors hover:bg-primary-700">
            <Plus className="size-4" aria-hidden="true" /> Track an application
          </Link>
        </div>
      </div>
    </section>
  )
}

function ResponseRing({ value }) {
  const radius = 30
  const circumference = 2 * Math.PI * radius
  return (
    <svg viewBox="0 0 72 72" className="size-[72px] shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="36" cy="36" r={radius} fill="none" stroke="var(--color-primary-100)" strokeWidth="7" />
      <circle
        cx="36" cy="36" r={radius} fill="none" stroke="var(--color-primary-600)" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - (value ?? 0) / 100)}
        className="transition-[stroke-dashoffset] duration-700"
      />
    </svg>
  )
}

function KeyNumbers({ s }) {
  return (
    <section aria-label="Key numbers" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
      <StatCard label="Total applications" value={s.total_applications} icon={Briefcase} tone="primary" />
      <StatCard label="This month" value={s.applications_this_month} icon={CalendarDays} tone="sky" hint="Applications added this month" />
      <StatCard label="Shortlisted" value={s.shortlisted} icon={Star} tone="violet" hint="Assessment, interview or offer" />
      <div className="order-last col-span-2 flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-card md:col-span-3 xl:order-none xl:col-span-1 xl:row-span-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-muted">Response rate</p>
          <span className="grid size-9 place-items-center rounded-xl bg-primary-50 text-primary-600 ring-1 ring-inset ring-primary-100"><TrendingUp className="size-[18px]" aria-hidden="true" /></span>
        </div>
        <div className="my-4 flex items-center gap-4">
          <ResponseRing value={s.response_rate} />
          <p className="font-display text-[36px] font-bold leading-none tabular-nums tracking-tight text-ink">{s.response_rate == null ? '–' : `${s.response_rate}%`}</p>
        </div>
        <p className="text-xs leading-relaxed text-muted">{s.response_rate == null ? 'Submit an application to see your response rate.' : s.response_rate_explained}</p>
      </div>
      <StatCard label="Interviews scheduled" value={s.interviews_scheduled} icon={CalendarCheck} tone="amber" hint="Upcoming" />
      <StatCard label="Offers received" value={s.offers} icon={Award} tone="emerald" />
      <StatCard label="Rejected" value={s.rejected} icon={XCircle} tone="red" />
    </section>
  )
}

function HeaderLink({ to, children }) {
  return (
    <Link to={to} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-800">
      {children} <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  )
}

function RecentApplications({ items, className }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader title="Recent applications" description="Your latest five" action={<HeaderLink to="/applications">View all</HeaderLink>} />
      {/* Table on wider screens, stacked cards on phones */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full text-sm">
          <caption className="sr-only">Recent applications</caption>
          <thead className="bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
            <tr>
              <th scope="col" className="py-3 pl-6 pr-3">Company &amp; role</th>
              <th scope="col" className="px-3 py-3">Applied</th>
              <th scope="col" className="px-3 py-3">Status</th>
              <th scope="col" className="px-3 py-3">Job type</th>
              <th scope="col" className="py-3 pl-3 pr-6 text-right"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((application) => (
              <tr key={application.id} className="transition-colors hover:bg-primary-50/40">
                <td className="max-w-[18rem] py-3 pl-6 pr-3">
                  <span className="flex items-center gap-3">
                    <CompanyAvatar name={application.company_name} />
                    <span className="min-w-0">
                      <Link to={`/applications/${application.id}`} className="focus-ring block truncate rounded font-medium text-ink hover:text-primary-700">{application.job_title}</Link>
                      <span className="block truncate text-xs text-muted">{application.company_name}</span>
                    </span>
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-muted">{application.applied_on ? formatDate(application.applied_on) : 'Not applied yet'}</td>
                <td className="px-3 py-3.5"><StatusBadge status={application.status} /></td>
                <td className="whitespace-nowrap px-3 py-3.5 text-muted">{application.work_mode ? workModeLabel(application.work_mode) : '–'}</td>
                <td className="py-3.5 pl-3 pr-6 text-right">
                  <Link to={`/applications/${application.id}`} aria-label={`Open ${application.job_title} at ${application.company_name}`} className="focus-ring inline-grid size-8 place-items-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink">
                    <Eye className="size-4" aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-slate-100 md:hidden">
        {items.map((application) => (
          <li key={application.id} className="flex items-center gap-3 px-5 py-3.5">
            <CompanyAvatar name={application.company_name} />
            <div className="min-w-0 flex-1">
              <Link to={`/applications/${application.id}`} className="focus-ring block truncate rounded text-sm font-medium text-ink" aria-label={`${application.job_title} at ${application.company_name}`}>{application.job_title}</Link>
              <p className="truncate text-xs text-muted">{application.company_name} · {application.applied_on ? formatDate(application.applied_on) : 'Not applied yet'}</p>
            </div>
            <StatusBadge status={application.status} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function QuickActions() {
  return (
    <section aria-labelledby="quick-actions">
      <h2 id="quick-actions" className="mb-3 text-[15px] font-semibold text-ink">Quick actions</h2>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {QUICK_ACTIONS.map((action) => (
          <li key={action.label}>
            <Link to={action.to} className="focus-ring group flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-raised">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105', action.tint)}><action.icon className="size-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{action.label}</span>
                <span className="block truncate text-xs text-muted">{action.text}</span>
              </span>
              <ArrowUpRight className="size-4 text-slate-300 transition-colors group-hover:text-primary-600" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading dashboard…">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-7 w-14" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
        <SkeletonCard lines={6} className="xl:col-span-2" />
        <SkeletonCard lines={6} />
      </div>
    </div>
  )
}
