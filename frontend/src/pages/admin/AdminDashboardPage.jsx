import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Award, Briefcase, CalendarCheck, LayoutDashboard, RefreshCw, Send, Sparkles, UserCheck, UserX, Users } from 'lucide-react'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import StatCard from '../../components/dashboard/StatCard'
import { CategoryChart, QueryState, SimpleTable, TrendChart, dateTime, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useAuth } from '../../hooks/useAuth'
import { getAdminDashboard } from '../../services/adminService'
import { getStatusMeta } from '../../utils/applicationStatus'

const LEVEL_TONE = { info: 'info', warning: 'warning', error: 'danger' }

export default function AdminDashboardPage() {
  const query = useApiQuery(getAdminDashboard, [])
  const { user } = useAuth()
  const cards = query.data?.cards

  return (
    <>
      <DashboardHero name={user?.full_name} cards={cards} query={query} />
      <QueryState query={query} skeletons={6}>
        {(data) => {
          const c = data.cards
          return (
            <div className="space-y-6">
              <section aria-label="Key numbers" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <StatCard label="Active users" value={number(c.active_users)} icon={UserCheck} tone="emerald" hint={share(c.active_users, c.total_users, 'of all accounts')} />
                <StatCard label="Inactive users" value={number(c.inactive_users)} icon={UserX} tone="amber" hint="Deactivated by an administrator" />
                <StatCard label="Applications submitted" value={number(c.applications_submitted)} icon={Send} tone="violet" hint="Everything past Wishlist" />
                <StatCard label="Interviews scheduled" value={number(c.interviews_scheduled)} icon={CalendarCheck} tone="sky" hint={share(c.interviews_scheduled, c.applications_submitted, 'of submitted applications')} />
                <StatCard label="Offers received" value={number(c.offers_received)} icon={Award} tone="emerald" hint={share(c.offers_received, c.applications_submitted, 'of submitted applications')} />
                <StatCard label="Platform errors" value={number(c.platform_errors_30_days)} icon={AlertTriangle} tone="red" hint="Server errors + failed AI calls, 30 days">
                  <Link to="/admin/logs" className="focus-ring mt-2 inline-flex items-center gap-1 rounded text-xs font-medium text-primary-700 hover:text-primary-900">
                    Open error logs <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                </StatCard>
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

function share(part, whole, suffix) {
  if (!whole) return undefined
  return `${Math.round((part / whole) * 100)}% ${suffix}`
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// The dark banner at the top: title, greeting and the three headline numbers.
function DashboardHero({ name, cards, query }) {
  const firstName = name?.split(' ')[0]
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  const headline = [
    { label: 'Total users', value: cards?.total_users, detail: cards && `${number(cards.users_seen_last_30_days)} seen in the last 30 days`, icon: Users },
    { label: 'Total applications', value: cards?.total_applications, detail: 'Across all job seekers', icon: Briefcase },
    { label: 'AI requests', value: cards?.total_ai_requests, detail: 'All time', icon: Sparkles },
  ]

  return (
    <section className="selection-on-dark relative isolate mb-6 overflow-hidden rounded-3xl bg-[#0b1020] p-6 text-white shadow-raised sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 -z-10 size-96 rounded-full bg-primary-600/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/3 -z-10 size-80 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-amber-200 ring-1 ring-white/10 sm:grid">
            <LayoutDashboard className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-200/90">{today}</p>
            <h1 className="mt-1 font-display text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]">Platform dashboard</h1>
            <p className="mt-1.5 text-sm text-white/60 sm:text-[15px]">
              {greeting()}{firstName ? `, ${firstName}` : ''}. Live numbers from the ApplyMate database.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          leftIcon={RefreshCw}
          onClick={() => query.reload({ silent: true })}
          disabled={query.loading}
          className="shrink-0 border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:text-white"
        >
          Refresh
        </Button>
      </div>

      <dl className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {headline.map(({ label, value, detail, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-5 py-4 backdrop-blur-sm">
            <dt className="flex items-center gap-2 text-[13px] font-medium text-white/60">
              <Icon className="size-4 text-amber-200/80" aria-hidden="true" /> {label}
            </dt>
            <dd className="mt-2 font-display text-[32px] font-bold leading-none tabular-nums tracking-tight">{cards ? number(value) : '–'}</dd>
            {detail && <dd className="mt-2 text-xs text-white/45">{detail}</dd>}
          </div>
        ))}
      </dl>
    </section>
  )
}
