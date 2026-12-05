import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Search } from 'lucide-react'
import { allPages } from './navigation'
import { cn } from '../utils/cn'

/*
  Ctrl+K / ⌘K "jump to" palette. It only navigates between real pages (no fake search
  results): type to filter, arrow keys to move, Enter to open, Escape to close.
*/
export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const pages = useMemo(() => allPages(), [])

  const results = pages.filter((page) => `${page.label} ${page.section}`.toLowerCase().includes(query.trim().toLowerCase()))

  useEffect(() => {
    if (!open) return undefined
    setQuery('')
    setActive(0)
    const previouslyFocused = document.activeElement
    requestAnimationFrame(() => inputRef.current?.focus())
    return () => previouslyFocused?.focus?.()
  }, [open])

  if (!open) return null

  function go(page) {
    onClose()
    navigate(page.to)
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, results.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      go(results[active])
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center bg-slate-900/40 p-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label="Go to page" className="w-full max-w-lg animate-pop overflow-hidden rounded-2xl border border-line bg-surface shadow-overlay">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="size-4 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0) }}
            onKeyDown={onKeyDown}
            placeholder="Go to a page…"
            aria-label="Search pages"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={results[active] ? `command-${results[active].to}` : undefined}
            className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-muted">Esc</kbd>
        </div>
        <ul id="command-results" role="listbox" className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No page matches "{query}".</li>}
          {results.map((page, index) => (
            <li
              key={page.to}
              id={`command-${page.to}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => go(page)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm', index === active ? 'bg-primary-50 text-primary-800' : 'text-ink')}
            >
              <page.icon className={cn('size-4', index === active ? 'text-primary-600' : 'text-muted')} aria-hidden="true" />
              <span className="flex-1 font-medium">{page.label}</span>
              <span className="text-xs text-muted">{page.section}</span>
              {index === active && <CornerDownLeft className="size-3.5 text-primary-600" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
