import { useState } from 'react'
import { Server } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Dropdown from '../../components/common/Dropdown'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import { MiniStat, QueryState, SimpleTable, TrendChart, ms, number, percent } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getApiMonitoring } from '../../services/adminService'

const WINDOWS = [
  { value: 1, label: 'Last hour' },
  { value: 24, label: 'Last 24 hours' },
  { value: 168, label: 'Last 7 days' },
  { value: 720, label: 'Last 30 days' },
]
const hourLabel = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric' })
const codeTone = (code) => (code >= 500 ? 'danger' : code >= 400 ? 'warning' : code >= 300 ? 'info' : 'success')

// Every API request is recorded by the server (route template, status, duration; no data or ids).
export default function AdminApiMonitoringPage() {
  const [hours, setHours] = useState(24)
  const query = useApiQuery(() => getApiMonitoring({ hours }), [hours])

  return (
    <>
      <PageHeader
        icon={Server}
        eyebrow="Admin portal"
        title="API monitoring"
        description="Requests, response times and failures per endpoint."
        actions={<Dropdown aria-label="Time window" value={hours} onChange={(next) => setHours(Number(next))} options={WINDOWS} className="w-44" />}
      />
      <QueryState query={query}>
        {(data) => (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <MiniStat label="Requests" value={number(data.totals.requests)} />
              <MiniStat label="Availability" value={percent(data.totals.availability, 2)} detail="requests without a server error" />
              <MiniStat label="Client errors (4xx)" value={number(data.totals.client_errors)} detail="bad input, expired sessions, not found" />
              <MiniStat label="Server errors (5xx)" value={number(data.totals.server_errors)} />
            </dl>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <TrendChart title="Requests per hour" data={data.timeline} x="hour" y="requests" name="Requests" xLabel="Hour" format={hourLabel} />
              <Card>
                <CardHeader title="Status codes" />
                <CardBody className="pt-2">
                  <SimpleTable
                    caption="Responses by status code"
                    rows={data.status_codes}
                    getKey={(r) => r.status_code}
                    empty="No requests in this window."
                    columns={[
                      { key: 'status_code', header: 'Status', render: (r) => <Badge tone={codeTone(r.status_code)}>{r.status_code}</Badge> },
                      { key: 'count', header: 'Responses', align: 'right', render: (r) => number(r.count) },
                    ]}
                  />
                </CardBody>
              </Card>
            </div>

            <Card>
              <CardHeader title="Endpoints" description="Busiest first" />
              <CardBody className="pt-2">
                <SimpleTable
                  caption="Endpoint performance"
                  rows={data.endpoints}
                  getKey={(r) => `${r.method} ${r.route}`}
                  empty="No requests in this window."
                  columns={[
                    { key: 'route', header: 'Endpoint', render: (r) => <span className="font-mono text-xs"><span className="font-semibold text-primary-700">{r.method}</span> {r.route}</span> },
                    { key: 'requests', header: 'Requests', align: 'right', render: (r) => number(r.requests) },
                    { key: 'avg_ms', header: 'Avg', align: 'right', render: (r) => ms(r.avg_ms) },
                    { key: 'p95_ms', header: 'p95', align: 'right', render: (r) => ms(r.p95_ms) },
                    { key: 'client_errors', header: '4xx', align: 'right', render: (r) => number(r.client_errors) },
                    { key: 'server_errors', header: '5xx', align: 'right', render: (r) => <span className={r.server_errors > 0 ? 'font-medium text-red-700' : undefined}>{number(r.server_errors)}</span> },
                    { key: 'availability', header: 'Available', align: 'right', render: (r) => percent(r.availability, 1) },
                  ]}
                />
              </CardBody>
            </Card>
          </div>
        )}
      </QueryState>
    </>
  )
}
