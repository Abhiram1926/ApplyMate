import { useState } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import { Card, CardHeader } from '../common/Card'
import { cn } from '../../utils/cn'

/*
  Wraps every chart with a "View as table" toggle.
  Charts are visual; the table gives screen-reader users, color-blind users and anyone
  who wants exact numbers the same information. Identity is never color-only.

  columns: [{ key, header, format? }]   rows: data objects
*/
export default function ChartCard({ title, description, columns, rows, children, className, chartClassName = 'h-64' }) {
  const [asTable, setAsTable] = useState(false)

  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader
        title={title}
        description={description}
        action={
          <button
            type="button"
            onClick={() => setAsTable((value) => !value)}
            aria-pressed={asTable}
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted hover:bg-slate-100 hover:text-ink"
          >
            {asTable ? <BarChart3 className="size-3.5" aria-hidden="true" /> : <Table2 className="size-3.5" aria-hidden="true" />}
            {asTable ? 'View as chart' : 'View as table'}
          </button>
        }
      />
      <div className="flex-1 p-4">
        {asTable ? (
          <div className="max-h-80 overflow-auto">
            <table className="min-w-full text-sm">
              <caption className="sr-only">{title}</caption>
              <thead className="sticky top-0 bg-surface text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>{columns.map((column) => <th key={column.key} scope="col" className="px-2 py-1.5">{column.header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => (
                  <tr key={index}>
                    {columns.map((column) => (
                      <td key={column.key} className="px-2 py-1.5 tabular-nums">{column.format ? column.format(row[column.key], row) : row[column.key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={cn('h-full', chartClassName)}>{children}</div>
        )}
      </div>
    </Card>
  )
}
