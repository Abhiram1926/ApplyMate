import { Search, X } from 'lucide-react'
import { cn } from '../../utils/cn'
import Dropdown from './Dropdown'

// Search box used on list pages: icon, clear button, accessible label.
export default function SearchInput({ value, onChange, label, placeholder, className }) {
  return (
    <div className={cn('relative min-w-0 flex-1', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-9 text-sm text-ink shadow-card transition-colors placeholder:text-slate-400 hover:border-slate-300 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="focus-ring absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-slate-100 hover:text-ink">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

// Toolbar dropdown (custom menu with a gap below the box; see Dropdown).
export function FilterSelect({ label, value, onChange, options, allLabel, className }) {
  const items = allLabel ? [{ value: '', label: allLabel }, ...options] : options
  return (
    <div className={cn('min-w-0 sm:w-44', className)}>
      <Dropdown aria-label={label} value={value} onChange={(next) => onChange(String(next))} options={items} />
    </div>
  )
}

// The row of search + filters above a list.
export function FilterBar({ children, className }) {
  return <div className={cn('mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center', className)}>{children}</div>
}
