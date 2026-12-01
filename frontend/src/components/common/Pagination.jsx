import { ChevronLeft, ChevronRight } from 'lucide-react'
import Button from './Button'

// "Showing 21–40 of 57" + Previous / Next. Renders nothing when everything fits on one page.
export default function Pagination({ page, pageSize, total, onPageChange }) {
  const pages = Math.ceil(total / pageSize)
  if (pages <= 1) return null
  const first = (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 border-t border-slate-100 px-4 py-3">
      <p className="text-sm text-muted">
        Showing <span className="font-medium text-ink">{first}–{last}</span> of <span className="font-medium text-ink">{total}</span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" leftIcon={ChevronLeft} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          Next <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}
