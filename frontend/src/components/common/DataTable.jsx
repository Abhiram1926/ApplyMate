import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import Spinner from './Spinner'
import { cn } from '../../utils/cn'
import { nextSort } from '../../utils/sorting'

/*
  Generic, reusable table driven by a `columns` config:

    const columns = [
      { key: 'company', header: 'Company', sortable: true },
      { key: 'status',  header: 'Status',  render: (row) => <StatusBadge status={row.status} /> },
    ]
    <DataTable columns={columns} rows={rows} sort={sort} onSortChange={setSort} />

  The table does NOT sort the data itself, it only reports what the user clicked
  (onSortChange). The parent decides how to sort: in the browser now (sortRows),
  or by asking the API with ?sort=... in Phase 6, when data comes from PostgreSQL.
*/
export default function DataTable({
  columns,
  rows,
  caption,
  getRowId = (row) => row.id,
  sort,
  onSortChange,
  loading = false,
  emptyState,
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-line text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-slate-50/80">
          <tr>
            {columns.map((column) => {
              const isSorted = sort?.key === column.key
              const canSort = column.sortable && onSortChange
              let ariaSort
              if (isSorted) ariaSort = sort.direction === 'asc' ? 'ascending' : 'descending'
              else if (canSort) ariaSort = 'none'

              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={cn(
                    'whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted first:pl-6',
                    column.headerClassName,
                  )}
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(nextSort(sort, column.key))}
                      className="focus-ring -mx-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-ink"
                    >
                      {column.header}
                      <SortIcon active={isSorted} direction={sort?.direction} />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100 bg-surface">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="py-12 text-center">
                <Spinner label="Loading rows…" />
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{emptyState ?? <p className="py-10 text-center text-muted">No records.</p>}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={getRowId(row)} className="transition-colors hover:bg-primary-50/40">
                {columns.map((column) => (
                  <td key={column.key} className={cn('whitespace-nowrap px-4 py-3.5 text-ink first:pl-6', column.className)}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function SortIcon({ active, direction }) {
  if (!active) return <ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />
  const Icon = direction === 'asc' ? ArrowUp : ArrowDown
  return <Icon className="size-3.5 text-primary-700" aria-hidden="true" />
}
