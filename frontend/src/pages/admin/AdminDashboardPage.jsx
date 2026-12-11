import { Link } from 'react-router-dom'
import { AlertTriangle, Award, Briefcase, CalendarCheck, LayoutDashboard, Send, Sparkles, UserCheck, UserX, Users } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import StatCard from '../../components/dashboard/StatCard'
import { CategoryChart, QueryState, RefreshButton, SimpleTable, TrendChart, dateTime, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getAdminDashboard } from '../../services/adminService'
import { getStatusMeta } from '../../utils/applicationStatus'

const LEVEL_TONE = { info: 'info', warning: 'warning', error: 'danger' }

export default function AdminDashboardPage() {
  const query = useApiQuery(getAdminDashboard, [])

  return (
    <>
      <PageHeader icon={LayoutDashboard} eyebrow="Admin portal" title="Platform dashboard" description="Live numbers from the ApplyMate database." actions={<RefreshButton query={query} />} />
      <QueryState query={query} skeletons={6}>
        {(data) => {
          const c = data.cards
          return (
            <div className="space-y-6">
              <section aria-label="Key numbers" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <StatCard label="Total users" value={number(c.total_users)} icon={Users} hint={`${number(c.users_seen_last_30_days)} seen in the last 30 days`} />
                <StatCard label="Active users" value={number(c.active_users)} icon={UserCheck} tone="emerald" />
                <StatCard label="Inactive users" value={number(c.inactive_users)} icon={UserX} tone="amber" />
                <StatCard label="Total applications" value={number(c.total_applications)} icon={Briefcase} tone="sky" />
                <StatCard label="Applications submitted" value={number(c.applications_submitted)} icon={Send} tone="violet" hint="Everything past Wishlist" />
                <StatCard label="Interviews scheduled" value={number(c.interviews_scheduled)} icon={CalendarCheck} tone="violet" />
                <StatCard label="Offers received" value={number(c.offers_received)} icon={Award} tone="emerald" />
                <StatCard label="AI requests" value={number(c.total_ai_requests)} icon={Sparkles} tone="primary" hint="All time" />
                <StatCard label="Platform errors" value={number(c.platform_errors_30_days)} icon={AlertTriangle} tone="red" hint="Server errors + failed AI calls, 30 days" className="sm:col-span-2 xl:col-span-2" />
              </section>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <TrendChart title="New registrations" description="Job seeker accounts per day, last 30 days" data={data.registrations_daily} x="date" y="count" name="Registrations" />
                <TrendChart title="Applications created" description="Across all users, per day, last 30 days" data={data.applications_daily} x="date" y="count" name="Applications" />
                <TrendChart title="AI requests" description="Calls to the AI service per day, last 30 days" data={data.ai_requests_daily} x="date" y="count" name="AI requests" />
                <CategoryChart
                  title="Applications by status"
                  description="Every application on the platform"
                  data={data.applications_by_status.map((row) => ({ ...row, label: getStatusMeta(row.status).label }))}
                  labelKey="label"
                  labelHeader="Status"
                  name="Applications"
                />
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeader title="Newest users" action={<Link to="/admin/users" className="focus-ring rounded text-sm font-medium text-primary-700 hover:text-primary-900">All users</Link>} />
                  <CardBody className="pt-2">
                    <SimpleTable
                      caption="Newest users"
                      rows={data.recent_users}
                      empty="No job seekers have registered yet."
                      columns={[
                        { key: 'full_name', header: 'Name', render: (u) => <span className="font-medium text-ink">{u.full_name}</span> },
                        { key: 'email', header: 'Email', className: 'max-w-[14rem] truncate text-muted' },
                        { key: 'is_active', header: 'Status', render: (u) => <Badge tone={u.is_active ? 'success' : 'neutral'} dot>{u.is_active ? 'Active' : 'Inactive'}</Badge> },
                        { key: 'created_at', header: 'Joined', align: 'right', render: (u) => dateTime(u.created_at) },
                      ]}
                    />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Recent activity" description="Sign-ins, admin actions and errors" action={<Link to="/admin/logs" className="focus-ring rounded text-sm font-medium text-primary-700 hover:text-primary-900">All logs</Link>} />
                  <CardBody className="pt-2">
                    {data.recent_activity.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted">No activity recorded yet.</p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {data.recent_activity.map((row) => (
                          <li key={row.id} className="flex items-start gap-3 py-2.5">
                            <Badge tone={LEVEL_TONE[row.level] ?? 'neutral'}>{row.category}</Badge>
                            <p className="min-w-0 flex-1 text-sm text-ink">{row.message || row.event}</p>
                            <time dateTime={row.created_at} className="shrink-0 text-xs tabular-nums text-muted">{dateTime(row.created_at)}</time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
