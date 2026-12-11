import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RefreshCw } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import { SkeletonCard } from '../common/Skeleton'
import ChartCard from '../dashboard/ChartCard'
import { getErrorMessage } from '../../utils/apiError'
import { formatDate } from '../../utils/format'
import { cn } from '../../utils/cn'

/*
  Small pieces shared by the admin pages. Every number they show comes from the API.
*/

export const number = (value) => (value == null ? '-' : Number(value).toLocaleString())
export const percent = (ratio, digits = 0) => (ratio == null ? '-' : `${(ratio * 100).toFixed(digits)}%`)
export const ms = (value) => (value == null ? '-' : value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${value} ms`)
export const shortDate = (iso) => formatDate(iso, { day: 'numeric', month: 'short' })
export const dateTime = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-'

export function bytes(value) {
  if (value == null) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let size = Number(value)
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

// Loading / error / data for a useApiQuery result.
export function QueryState({ query, children, skeletons = 3 }) {
  if (query.loading && !query.data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
        {Array.from({ length: skeletons }, (_, i) => <SkeletonCard key={i} />)}
      </div>
    )
  }
  if (query.error && !query.data) {
    return (
      <div className="space-y-3">
        <Alert>{getErrorMessage(query.error)}</Alert>
        <Button size="sm" variant="outline" leftIcon={RefreshCw} onClick={() => query.reload()}>Try again</Button>
      </div>
    )
  }
  return children(query.data)
}

export function RefreshButton({ query }) {
  return (
    <Button variant="outline" leftIcon={RefreshCw} onClick={() => query.reload({ silent: true })} disabled={query.loading}>
      Refresh
    </Button>
  )
}

export function MiniStat({ label, value, detail, className }) {
  return (
    <div className={cn('rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-card', className)}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{value}</dd>
      {detail && <dd className="mt-0.5 text-xs text-muted">{detail}</dd>}
    </div>
  )
}

const AXIS = { stroke: '#94a3b8', fontSize: 12, tickLine: false, axisLine: false }
const CURSOR = { fill: 'rgba(81,69,205,0.06)' }

function Tip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
      <p className="mb-1 font-medium text-ink">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((item) => (
        <p key={item.dataKey} className="text-muted">
          {item.name}: <span className="font-medium tabular-nums text-ink">{number(item.value)}</span>
        </p>
      ))}
    </div>
  )
}

// One series over time (a soft area). x: the date key, y: the value key.
export function TrendChart({ title, description, data, x, y, name, xLabel = 'Date', format = shortDate, className }) {
  const gradient = `fill-${y}-${title.replace(/\W/g, '')}`
  return (
    <ChartCard
      className={className}
      title={title}
      description={description}
      columns={[{ key: x, header: xLabel, format }, { key: y, header: name }]}
      rows={data}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary-600)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--color-primary-600)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-chart-grid)" />
          <XAxis dataKey={x} tickFormatter={format} {...AXIS} interval="preserveStartEnd" minTickGap={24} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip cursor={{ stroke: 'var(--color-primary-200)', strokeWidth: 1 }} content={<Tip labelFormatter={format} />} />
          <Area type="monotone" dataKey={y} name={name} stroke="var(--color-primary-600)" strokeWidth={2} fill={`url(#${gradient})`} activeDot={{ r: 4 }} />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// Horizontal bars with direct value labels (categories such as statuses or job titles).
export function CategoryChart({ title, description, data, labelKey, valueKey = 'count', name = 'Count', labelHeader = 'Category', className, labelWidth = 110, chartClassName }) {
  return (
    <ChartCard
      className={className}
      chartClassName={chartClassName}
      title={title}
      description={description}
      columns={[{ key: labelKey, header: labelHeader }, { key: valueKey, header: name }]}
      rows={data}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 8 }} barCategoryGap={6}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey={labelKey} width={labelWidth} {...AXIS} tick={{ fill: '#111827', fontSize: 12 }} />
          <Tooltip cursor={CURSOR} content={<Tip />} />
          <Bar dataKey={valueKey} name={name} fill="var(--color-primary-600)" radius={[0, 4, 4, 0]} maxBarSize={18}>
            <LabelList dataKey={valueKey} position="right" fill="#111827" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// A compact table for admin lists. columns: [{ key, header, align?, render? }]
export function SimpleTable({ caption, columns, rows, getKey = (row, i) => row.id ?? i, empty = 'Nothing to show yet.' }) {
  if (!rows?.length) return <p className="px-1 py-6 text-center text-sm text-muted">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-[11px] uppercase tracking-wider text-muted">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('whitespace-nowrap px-3 py-2.5 font-semibold first:pl-0', c.align === 'right' && 'text-right')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 border-t border-line">
          {rows.map((row, i) => (
            <tr key={getKey(row, i)}>
              {columns.map((c) => (
                <td key={c.key} className={cn('px-3 py-2.5 first:pl-0', c.align === 'right' && 'whitespace-nowrap text-right tabular-nums', c.className)}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
