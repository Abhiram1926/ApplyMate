import { Activity, Boxes, CheckCircle2, Database, KeyRound, Mail, Monitor, Server, Sparkles, XCircle } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import { MiniStat, QueryState, RefreshButton, dateTime, ms, number, percent } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getSystemStatus } from '../../services/adminService'
import { cn } from '../../utils/cn'

const CHECKS = [
  { key: 'frontend', label: 'Frontend', icon: Monitor },
  { key: 'backend', label: 'Backend API', icon: Server },
  { key: 'database', label: 'Database', icon: Database },
  { key: 'pgvector', label: 'Vector search', icon: Boxes },
  { key: 'authentication', label: 'Authentication', icon: KeyRound },
  { key: 'ai_service', label: 'AI service', icon: Sparkles },
  { key: 'email', label: 'Email', icon: Mail },
]

/*
  Live health of every part of ApplyMate. Only administrators can see this page and its API;
  job seekers only ever get a friendly "temporary difficulties" message.
*/
export default function AdminSystemStatusPage() {
  const query = useApiQuery(getSystemStatus, [])
  return (
    <>
      <PageHeader icon={Activity} eyebrow="Admin portal" title="System status" description="Each check runs on the server when you open or refresh this page." actions={<RefreshButton query={query} />} />
      <QueryState query={query} skeletons={6}>
        {(data) => (
          <div className="space-y-6">
            <div className={cn('flex flex-wrap items-center gap-3 rounded-2xl border px-5 py-4', data.overall === 'ok' ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50')}>
              {data.overall === 'ok' ? <CheckCircle2 className="size-6 text-emerald-600" aria-hidden="true" /> : <XCircle className="size-6 text-amber-600" aria-hidden="true" />}
              <p className="font-semibold text-ink">{data.overall === 'ok' ? 'All core systems are working' : 'Some systems need attention'}</p>
              <p className="text-sm text-muted sm:ml-auto">Checked {dateTime(data.checked_at)}</p>
            </div>

            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {CHECKS.map(({ key, label, icon: Icon }) => {
                const check = data.checks[key]
                if (!check) return null
                return (
                  <li key={key} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink">{label}</p>
                      <p className="mt-0.5 break-words text-xs text-muted">{check.detail}</p>
                      <div className="mt-2.5 flex items-center gap-2">
                        {check.ok ? (
                          <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden="true" /> Working</Badge>
                        ) : (
                          <Badge tone="danger"><XCircle className="size-3.5" aria-hidden="true" /> Problem</Badge>
                        )}
                        {key !== 'backend' && <span className="text-xs tabular-nums text-muted">{ms(check.latency_ms)}</span>}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            <section aria-label="Last hour">
              <h2 className="mb-3 text-sm font-semibold text-ink">API traffic, last hour</h2>
              <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <MiniStat label="Requests" value={number(data.last_hour.requests)} />
                <MiniStat label="Server errors" value={number(data.last_hour.server_errors)} detail={`error rate ${percent(data.last_hour.error_rate, 2)}`} />
                <MiniStat label="Typical response (p50)" value={ms(data.last_hour.p50_ms)} />
                <MiniStat label="Slowest 5% (p95)" value={ms(data.last_hour.p95_ms)} />
                <MiniStat label="Last successful AI call" value={data.last_successful_ai_call ? dateTime(data.last_successful_ai_call) : 'None yet'} className="col-span-2 lg:col-span-1 [&_dd]:text-base" />
              </dl>
            </section>
          </div>
        )}
      </QueryState>
    </>
  )
}
