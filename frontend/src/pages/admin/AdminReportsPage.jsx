import { useState } from 'react'
import { BarChart3, Download } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import Dropdown from '../../components/common/Dropdown'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import { CategoryChart, QueryState, number, percent } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useToast } from '../../hooks/useToast'
import { downloadReport, getReports } from '../../services/adminService'
import { getErrorMessage } from '../../utils/apiError'
import { getStatusMeta } from '../../utils/applicationStatus'
import { cn } from '../../utils/cn'

const PERIODS = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 365, label: 'Last 12 months' },
]
const ROWS = [
  { key: 'new_users', label: 'New users' },
  { key: 'new_applications', label: 'Applications created' },
  { key: 'new_resumes', label: 'Resumes uploaded' },
  { key: 'interviews_scheduled', label: 'Interviews added' },
  { key: 'ai_requests', label: 'AI requests' },
  { key: 'server_errors', label: 'Server errors', lowerIsBetter: true },
]
const EXPORTS = [
  { kind: 'users', label: 'Users', detail: 'Name, email, role, status, dates and counts (no passwords)' },
  { kind: 'applications', label: 'Applications', detail: 'Totals by status and per week' },
  { kind: 'ai', label: 'AI usage', detail: 'Calls and tokens per day, last 90 days' },
]

function change({ current, previous }) {
  if (!previous) return current ? 'new' : '-'
  return `${current >= previous ? '+' : ''}${Math.round(((current - previous) / previous) * 100)}%`
}

// This period vs the one before it, plus CSV downloads.
export default function AdminReportsPage() {
  const [days, setDays] = useState(30)
  const [busy, setBusy] = useState('')
  const { showToast } = useToast()
  const query = useApiQuery(() => getReports({ days }), [days])

  async function exportCsv(kind) {
    setBusy(kind)
    try {
      const name = await downloadReport(kind)
      showToast({ title: `Downloaded ${name}`, tone: 'success' })
    } catch (err) {
      showToast({ title: getErrorMessage(err), tone: 'error' })
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <PageHeader
        icon={BarChart3}
        eyebrow="Admin portal"
        title="Reports"
        description="Growth and usage compared with the previous period, and CSV exports."
        actions={<Dropdown aria-label="Period" value={days} onChange={(next) => setDays(Number(next))} options={PERIODS} className="w-44" />}
      />
      <div className="space-y-6">
        <QueryState query={query}>
          {(data) => (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader title="Period comparison" description={`Last ${data.days} days vs the ${data.days} days before`} />
                <CardBody className="pt-2">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Period comparison</caption>
                    <thead className="text-[11px] uppercase tracking-wider text-muted">
                      <tr>
                        <th scope="col" className="py-2.5 text-left font-semibold">Metric</th>
                        <th scope="col" className="py-2.5 text-right font-semibold">This period</th>
                        <th scope="col" className="py-2.5 text-right font-semibold">Previous</th>
                        <th scope="col" className="py-2.5 text-right font-semibold">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 border-t border-line">
                      {ROWS.map(({ key, label, lowerIsBetter }) => {
                        const row = data[key]
                        const up = row.current > row.previous
                        const down = row.current < row.previous
                        const good = lowerIsBetter ? down : up
                        const bad = lowerIsBetter ? up : down
                        return (
                          <tr key={key}>
                            <th scope="row" className="py-2.5 text-left font-normal text-ink">{label}</th>
                            <td className="py-2.5 text-right font-semibold tabular-nums">{number(row.current)}</td>
                            <td className="py-2.5 text-right tabular-nums text-muted">{number(row.previous)}</td>
                            <td className={cn('py-2.5 text-right tabular-nums', good && 'text-emerald-700', bad && 'text-red-700')}>{change(row)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <p className="mt-3 text-xs text-muted">
                    All time: {number(data.applications.total)} applications, interview rate {percent(data.applications.engagement.interview_rate, 1)}, offer rate{' '}
                    {percent(data.applications.engagement.offer_rate, 1)}.
                  </p>
                </CardBody>
              </Card>
              <CategoryChart
                title="Application pipeline (all time)"
                data={data.applications.by_status.map((r) => ({ ...r, label: getStatusMeta(r.status).label }))}
                labelKey="label"
                labelHeader="Status"
                name="Applications"
              />
            </div>
          )}
        </QueryState>

        <Card>
          <CardHeader title="Export CSV" description="Opens in Excel or Google Sheets. Generated from live data when you click." />
          <CardBody>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {EXPORTS.map((item) => (
                <li key={item.kind} className="flex flex-col gap-3 rounded-xl border border-line p-4">
                  <div>
                    <p className="font-medium text-ink">{item.label}</p>
                    <p className="text-xs text-muted">{item.detail}</p>
                  </div>
                  <Button variant="outline" size="sm" leftIcon={Download} onClick={() => exportCsv(item.kind)} loading={busy === item.kind} disabled={!!busy} className="mt-auto self-start">
                    Download {item.label.toLowerCase()} CSV
                  </Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  )
}
