import { useState } from 'react'
import { Activity } from 'lucide-react'
import { Card, CardBody, CardHeader } from '../common/Card'
import Alert from '../common/Alert'
import Spinner from '../common/Spinner'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getAIUsage } from '../../services/aiService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

// Route template -> a name people understand.
const FEATURES = {
  'POST /ai/chat': 'Career Assistant',
  'POST /ai/resume-analysis': 'Resume analysis',
  'POST /ai/job-match': 'Job match',
  'POST /ai/interview-questions': 'Interview questions',
  'POST /ai/evaluate-answer': 'Answer feedback',
  'POST /ai/ask': 'Ask my documents',
  'POST /search': 'Smart Search',
  'POST /search/reindex': 'Reindex documents',
  'POST /applications': 'Indexing (new application)',
  'PUT /applications/{application_id}': 'Indexing (edited application)',
  'POST /resumes': 'Indexing (resume upload)',
}

export const featureName = (endpoint) => FEATURES[endpoint] ?? endpoint
const number = (value) => (value ?? 0).toLocaleString()
const ms = (value) => (value == null ? '-' : value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${value} ms`)

/*
  "Your AI usage": the monitoring data recorded for every Gemini call (Phase 16).
  Numbers come straight from GET /ai/usage; nothing is estimated in the browser.
*/
export default function AIUsageCard() {
  const [days, setDays] = useState(30)
  const usage = useApiQuery(() => getAIUsage({ days }), [days])
  const data = usage.data

  return (
    <Card>
      <CardHeader
        title="Your AI usage"
        description="Every AI call is measured: tokens, speed and errors."
        action={
          <label className="flex items-center gap-2 text-xs text-muted">
            <span>Period</span>
            <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="focus-ring rounded-md border border-slate-300 bg-surface px-2 py-1 text-xs text-ink">
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </label>
        }
      />
      <CardBody className="space-y-5">
        {usage.loading && !data ? (
          <Spinner label="Loading AI usage" />
        ) : usage.error ? (
          <Alert>{getErrorMessage(usage.error)}</Alert>
        ) : (
          <>
            <BudgetMeter used={data.tokens_today} limit={data.daily_token_limit} />

            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="AI calls" value={number(data.totals.calls)} />
              <Stat label="Tokens" value={number(data.totals.total_tokens)} />
              <Stat
                label="Errors"
                value={data.totals.error_rate == null ? '-' : `${Math.round(data.totals.error_rate * 100)}%`}
                detail={`${number(data.totals.errors)} failed`}
              />
              <Stat label="Speed (p95)" value={ms(data.totals.p95_latency_ms)} detail={`average ${ms(data.totals.avg_latency_ms)}`} />
            </dl>

            {data.by_endpoint.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Activity className="size-4" aria-hidden="true" />
                No AI calls in this period yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">AI usage by feature</caption>
                  <thead className="text-xs text-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-medium">Feature</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Calls</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Tokens</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Avg time</th>
                      <th scope="col" className="py-2 text-right font-medium">Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.by_endpoint.map((row) => (
                      <tr key={row.name}>
                        <th scope="row" className="py-2 pr-3 font-normal">{featureName(row.name)}</th>
                        <td className="py-2 pr-3 text-right tabular-nums">{number(row.calls)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{number(row.total_tokens)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{ms(row.avg_latency_ms)}</td>
                        <td className={cn('py-2 text-right tabular-nums', row.errors > 0 && 'font-medium text-red-700')}>{number(row.errors)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.recent_errors.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Recent errors</h3>
                <ul className="space-y-1 text-xs">
                  {data.recent_errors.slice(0, 5).map((error, index) => (
                    <li key={`${error.created_at}-${index}`} className="flex flex-wrap gap-x-2">
                      <time dateTime={error.created_at} className="tabular-nums text-muted">{new Date(error.created_at).toLocaleString()}</time>
                      <span>{featureName(error.endpoint)}</span>
                      <span className="text-red-700">{error.error_code ?? 'error'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}

function Stat({ label, value, detail }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
      {detail && <dd className="text-xs text-muted">{detail}</dd>}
    </div>
  )
}

function BudgetMeter({ used, limit }) {
  if (!limit) return <p className="text-sm text-muted">Today: {number(used)} tokens (no daily limit set).</p>
  const percent = Math.min(100, Math.round((used / limit) * 100))
  const high = percent >= 80
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span id="ai-budget-label" className="font-medium">Today&apos;s AI budget</span>
        <span className="tabular-nums text-muted">
          {number(used)} of {number(limit)} tokens ({percent}%){high && <span className="ml-1 font-medium text-amber-800">· nearly used up</span>}
        </span>
      </div>
      <div role="meter" aria-labelledby="ai-budget-label" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', high ? 'bg-amber-500' : 'bg-primary-600')} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">Resets at midnight UTC. Protects against runaway costs.</p>
    </div>
  )
}
