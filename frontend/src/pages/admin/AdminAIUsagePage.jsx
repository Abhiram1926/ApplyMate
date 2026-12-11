import { useState } from 'react'
import { AlertTriangle, Sparkles } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Dropdown from '../../components/common/Dropdown'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import { MiniStat, QueryState, SimpleTable, TrendChart, dateTime, ms, number, percent } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getAIUsageOverview } from '../../services/adminService'
import { errorName, featureName } from '../../utils/aiNames'

const PERIODS = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
]

const GROUP_COLUMNS = (label, name = (row) => row.name) => [
  { key: 'name', header: label, render: (row) => <span className="text-ink">{name(row)}</span> },
  { key: 'calls', header: 'Calls', align: 'right', render: (row) => number(row.calls) },
  { key: 'total_tokens', header: 'Tokens', align: 'right', render: (row) => number(row.total_tokens) },
  { key: 'avg_latency_ms', header: 'Avg time', align: 'right', render: (row) => ms(row.avg_latency_ms) },
  { key: 'errors', header: 'Errors', align: 'right', render: (row) => <span className={row.errors > 0 ? 'font-medium text-red-700' : undefined}>{number(row.errors)}</span> },
]

// Every AI call on the platform: tokens, speed, failures, and who uses AI the most.
export default function AdminAIUsagePage() {
  const [days, setDays] = useState(30)
  const query = useApiQuery(() => getAIUsageOverview({ days }), [days])

  return (
    <>
      <PageHeader
        icon={Sparkles}
        eyebrow="Admin portal"
        title="AI usage analytics"
        description="Every call to the AI service is measured on the server."
        actions={<Dropdown aria-label="Period" value={days} onChange={(next) => setDays(Number(next))} options={PERIODS} className="w-40" />}
      />
      <QueryState query={query}>
        {(data) => (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <MiniStat label="AI calls" value={number(data.totals.calls)} />
              <MiniStat label="Tokens" value={number(data.totals.total_tokens)} />
              <MiniStat label="Tokens today" value={number(data.tokens_today)} detail="all users, resets 00:00 UTC" />
              <MiniStat label="Error rate" value={percent(data.totals.error_rate, 1)} detail={`${number(data.totals.errors)} failed calls`} />
              <MiniStat label="Average time" value={ms(data.totals.avg_latency_ms)} />
              <MiniStat label="Slowest 5% (p95)" value={ms(data.totals.p95_latency_ms)} />
            </dl>
            <p className="text-xs text-muted">
              Models: main <span className="font-mono">{data.models.main}</span>, backup when busy <span className="font-mono">{data.models.backup}</span>, embeddings{' '}
              <span className="font-mono">{data.models.embedding}</span>. Daily limit per user: {data.daily_token_limit ? `${number(data.daily_token_limit)} tokens` : 'none'}.
            </p>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <TrendChart title="AI calls per day" data={data.daily} x="date" y="calls" name="Calls" />
              <TrendChart title="Tokens per day" data={data.daily} x="date" y="total_tokens" name="Tokens" />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader title="By feature" />
                <CardBody className="pt-2">
                  <SimpleTable caption="AI usage by feature" rows={data.by_endpoint} getKey={(r) => r.name} empty="No AI calls in this period." columns={GROUP_COLUMNS('Feature', (r) => featureName(r.name))} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Top users" description="By tokens used in this period" />
                <CardBody className="pt-2">
                  <SimpleTable
                    caption="Top AI users"
                    rows={data.top_users}
                    getKey={(r) => r.email}
                    empty="No AI calls in this period."
                    columns={[
                      { key: 'full_name', header: 'User', render: (r) => <span className="block"><span className="block font-medium text-ink">{r.full_name}</span><span className="block text-xs text-muted">{r.email}</span></span> },
                      { key: 'calls', header: 'Calls', align: 'right', render: (r) => number(r.calls) },
                      { key: 'total_tokens', header: 'Tokens', align: 'right', render: (r) => number(r.total_tokens) },
                    ]}
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="By model" />
                <CardBody className="pt-2">
                  <SimpleTable caption="AI usage by model" rows={data.by_model} getKey={(r) => r.name} empty="No AI calls in this period." columns={GROUP_COLUMNS('Model', (r) => <span className="font-mono text-xs">{r.name}</span>)} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Recent failures" />
                <CardBody className="pt-2">
                  {data.recent_errors.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">No failed AI calls in this period.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.recent_errors.map((e, i) => (
                        <li key={`${e.created_at}-${i}`} className="flex items-start gap-3 py-2.5">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-500" aria-hidden="true" />
                          <div className="min-w-0 flex-1 text-sm">
                            <p className="font-medium text-ink">{featureName(e.endpoint)}</p>
                            <p className="text-xs text-muted">
                              {errorName(e.error_code)} · <span className="font-mono text-red-700">{e.error_code ?? 'error'}</span> · {e.model}
                            </p>
                          </div>
                          <time dateTime={e.created_at} className="shrink-0 text-xs tabular-nums text-muted">{dateTime(e.created_at)}</time>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
