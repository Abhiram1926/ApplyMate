import { Link } from 'react-router-dom'
import { BarChart3, Briefcase, FileText, ScanSearch, ArrowRight } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'
import Badge from '../components/common/Badge'
import Spinner from '../components/common/Spinner'
import { useSystemHealth } from '../hooks/useSystemHealth'

/*
  Dashboard: honest until real data exists.
  No made-up numbers. Stats and charts are computed from PostgreSQL once
  applications exist (Phase 6 data, Phase 10 analytics).
*/

const GETTING_STARTED = [
  { icon: Briefcase, title: 'Track your first application', text: 'Company, role, status and follow-up date.', phase: 6 },
  { icon: FileText, title: 'Upload your resume', text: 'Keep multiple versions and pick a default.', phase: 7 },
  { icon: ScanSearch, title: 'Analyze resume vs. job', text: 'AI highlights matching and missing skills.', phase: 8 },
]

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Your job search at a glance." />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Job search overview" description="Totals, response rate and activity over time." />
          <EmptyState
            icon={BarChart3}
            title="No applications tracked yet"
            description="Once you start adding applications, this area shows your totals, interviews, offers and response rate, all calculated from your own data."
          />
        </Card>

        <SystemCard />

        <Card className="lg:col-span-3">
          <CardHeader title="Getting started" description="The core workflow ApplyMate is being built around." />
          <CardBody>
            <ol className="grid gap-4 md:grid-cols-3">
              {GETTING_STARTED.map((step, index) => (
                <li key={step.title} className="flex gap-3 rounded-lg border border-slate-100 p-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700">
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {index + 1}. {step.title}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">{step.text}</p>
                    <Badge className="mt-2">Coming in Phase {step.phase}</Badge>
                  </div>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>
    </>
  )
}

// Small live card: real data from /api/v1/health.
function SystemCard() {
  const { health, loading } = useSystemHealth()
  const allOk = health?.api === 'ok' && health?.database === 'ok'

  return (
    <Card>
      <CardHeader title="System" description="API and database connection." />
      <CardBody className="space-y-4">
        {loading ? (
          <Spinner label="Checking system status…" />
        ) : (
          <Badge tone={allOk ? 'success' : 'danger'} dot>
            {allOk ? 'All systems connected' : 'Connection problem'}
          </Badge>
        )}
        <Link to="/status" className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
          View details <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </CardBody>
    </Card>
  )
}
