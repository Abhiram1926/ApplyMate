import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import ChartCard from './ChartCard'
import { getStatusMeta } from '../../utils/applicationStatus'
import { formatDate } from '../../utils/format'

/*
  Chart rules used here (from our data-viz guidelines):
  - single series -> one hue, no legend box (the title names it)
  - two series    -> fixed categorical slots 1 & 2 + a legend
  - thin bars with 4px rounded data-ends, a gap between bars, recessive grid/axes
  - a hover tooltip on every chart, and a table view for exact values
  - text always uses text colors (ink/muted), never the series color
*/
const AXIS = { stroke: '#94a3b8', fontSize: 12, tickLine: false, axisLine: false }
const GRID = <CartesianGrid vertical={false} stroke="var(--color-chart-grid)" />
const SINGLE = 'var(--color-primary-600)'
const CURSOR = { fill: 'rgba(81,69,205,0.06)' }

const shortDate = (iso) => formatDate(iso, { day: 'numeric', month: 'short' })
const monthLabel = (iso) => formatDate(iso, { month: 'short', year: '2-digit' })

function ChartTooltip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
      <p className="mb-1 font-medium text-ink">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((item) => (
        <p key={item.dataKey} className="flex items-center gap-2 text-muted">
          <span className="size-2 rounded-full" style={{ background: item.color }} aria-hidden="true" />
          {item.name}: <span className="font-medium tabular-nums text-ink">{item.value}</span>
        </p>
      ))}
    </div>
  )
}

export function ApplicationsOverTimeChart({ data, className }) {
  return (
    <ChartCard
      className={className}
      title="Applications over time"
      description="Applications per week, last 12 weeks"
      columns={[{ key: 'week_start', header: 'Week of', format: shortDate }, { key: 'applications', header: 'Applications' }]}
      rows={data}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barCategoryGap={4}>
          {GRID}
          <XAxis dataKey="week_start" tickFormatter={shortDate} {...AXIS} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip cursor={CURSOR} content={<ChartTooltip labelFormatter={(value) => `Week of ${shortDate(value)}`} />} />
          <Bar dataKey="applications" name="Applications" fill={SINGLE} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function StatusDistributionChart({ data, className }) {
  const rows = data.map((row) => ({ ...row, label: getStatusMeta(row.status).label }))
  return (
    <ChartCard
      className={className}
      title="Status distribution"
      description="Where your applications are right now"
      columns={[{ key: 'label', header: 'Status' }, { key: 'count', header: 'Applications' }]}
      rows={rows}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 8 }} barCategoryGap={6}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={84} {...AXIS} tick={{ fill: '#111827', fontSize: 12 }} />
          <Tooltip cursor={CURSOR} content={<ChartTooltip />} />
          <Bar dataKey="count" name="Applications" fill={SINGLE} radius={[0, 4, 4, 0]} maxBarSize={18}>
            {/* Direct value labels: few bars, so every value can be read without hovering. */}
            <LabelList dataKey="count" position="right" fill="#111827" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function MonthlyActivityChart({ data, className }) {
  return (
    <ChartCard
      className={className}
      title="Monthly job search activity"
      description="Applications and interviews per month, last 6 months"
      columns={[
        { key: 'month', header: 'Month', format: monthLabel },
        { key: 'applications', header: 'Applications' },
        { key: 'interviews', header: 'Interviews' },
        { key: 'ai_sessions', header: 'AI sessions' },
      ]}
      rows={data}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barGap={2} barCategoryGap="25%">
          {GRID}
          <XAxis dataKey="month" tickFormatter={monthLabel} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip cursor={CURSOR} content={<ChartTooltip labelFormatter={monthLabel} />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#64748b' }} />
          <Bar dataKey="applications" name="Applications" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="interviews" name="Interviews" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

/*
  Weekly applications as a soft area: one series, one hue (no legend: the title names it).
  `summary` shows real numbers derived from the same data: this week and the 12-week average.
*/
export function ApplicationsTrendChart({ data, className }) {
  const thisWeek = data.at(-1)?.applications ?? 0
  const average = data.length ? data.reduce((sum, row) => sum + row.applications, 0) / data.length : 0
  return (
    <ChartCard
      className={className}
      title="Applications over time"
      description={`${thisWeek} this week · ${average.toFixed(1)} per week on average (last 12 weeks)`}
      chartClassName="h-full min-h-64"
      columns={[{ key: 'week_start', header: 'Week of', format: shortDate }, { key: 'applications', header: 'Applications' }]}
      rows={data}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary-600)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--color-primary-600)" stopOpacity={0} />
            </linearGradient>
          </defs>
          {GRID}
          <XAxis dataKey="week_start" tickFormatter={shortDate} {...AXIS} interval="preserveStartEnd" minTickGap={24} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip cursor={{ stroke: 'var(--color-primary-200)', strokeWidth: 1 }} content={<ChartTooltip labelFormatter={(value) => `Week of ${shortDate(value)}`} />} />
          <Area
            type="monotone"
            dataKey="applications"
            name="Applications"
            stroke={SINGLE}
            strokeWidth={2}
            fill="url(#trendFill)"
            activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
            dot={false}
            animationDuration={600}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}
