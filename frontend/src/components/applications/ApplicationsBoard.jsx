import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { GripVertical, MapPin } from 'lucide-react'
import StatusSelect from './StatusSelect'
import { APPLICATION_STATUSES, getStatusMeta } from '../../utils/applicationStatus'
import { formatDate } from '../../utils/format'
import { StatusBadge } from '../common/Badge'
import { cn } from '../../utils/cn'

/*
  Kanban board: one column per status. Two ways to move a card:

  1. Drag and drop. Mouse: drag the card from anywhere. Touch: drag it by its grip handle, so
     scrolling the page with a finger still works everywhere else. A tilted copy follows the pointer,
     the column under it lights up, Esc cancels, and the board scrolls sideways near its edges.
  2. The status dropdown on each card: the keyboard and screen-reader way (drag and drop is
     mouse/touch only), announced through the live region below.

  Either way the page calls onStatusChange, which moves the card optimistically and undoes it if
  the API fails.
*/

const DRAG_THRESHOLD = 6
const EDGE = 80 // px from the board edge where auto-scrolling starts

export default function ApplicationsBoard({ applications, onStatusChange, updatingId }) {
  const boardRef = useRef(null)
  const [drag, setDrag] = useState(null) // { application, x, y, offsetX, offsetY, width, overStatus }
  const pending = useRef(null)
  const suppressClick = useRef(false)
  const [announcement, setAnnouncement] = useState('')

  function columnAt(x, y) {
    return document.elementFromPoint?.(x, y)?.closest('[data-status-column]')?.getAttribute('data-status-column') ?? null
  }

  function onPointerDown(event, application) {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (updatingId === application.id) return
    const fromHandle = Boolean(event.target.closest('[data-drag-handle]'))
    // Interactive parts keep working; on touch only the handle starts a drag (so the page can scroll).
    if (!fromHandle && (event.target.closest('a, button, [role="combobox"]') || event.pointerType !== 'mouse')) return
    const card = event.currentTarget.getBoundingClientRect()
    pending.current = {
      application,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - card.left,
      offsetY: event.clientY - card.top,
      width: card.width,
    }
    if (fromHandle) event.preventDefault()
  }

  useEffect(() => {
    function onMove(event) {
      const start = pending.current
      if (!start || event.pointerId !== start.pointerId) return
      if (!drag && Math.hypot(event.clientX - start.startX, event.clientY - start.startY) < DRAG_THRESHOLD) return
      event.preventDefault()
      window.getSelection?.()?.removeAllRanges()
      setDrag({ ...start, x: event.clientX, y: event.clientY, overStatus: columnAt(event.clientX, event.clientY) })

      // Scroll the board sideways when dragging near its edges.
      const board = boardRef.current
      if (board) {
        const rect = board.getBoundingClientRect()
        if (event.clientX < rect.left + EDGE) board.scrollLeft -= 18
        else if (event.clientX > rect.right - EDGE) board.scrollLeft += 18
      }
    }
    function onUp(event) {
      const start = pending.current
      if (!start || event.pointerId !== start.pointerId) return
      pending.current = null
      if (!drag) return
      suppressClick.current = true // the click after a drag must not open the card's link
      const target = columnAt(event.clientX, event.clientY)
      setDrag(null)
      if (target && target !== start.application.status) {
        setAnnouncement(`Moved ${start.application.job_title} at ${start.application.company.name} to ${getStatusMeta(target).label}.`)
        onStatusChange(start.application, target)
      }
    }
    function onKey(event) {
      if (event.key === 'Escape' && pending.current) {
        pending.current = null
        setDrag(null)
      }
    }
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [drag, onStatusChange])

  function onClickCapture(event) {
    if (suppressClick.current) {
      suppressClick.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const dragging = Boolean(drag)

  return (
    <>
      <p className="mb-3 text-xs text-muted">Drag a card to another column to change its status, or use the status menu on the card.</p>
      <div
        ref={boardRef}
        onClickCapture={onClickCapture}
        className={cn('flex gap-4 overflow-x-auto pb-4', dragging && 'cursor-grabbing select-none')}
      >
        {APPLICATION_STATUSES.map((status) => {
          const cards = applications.filter((application) => application.status === status.value)
          const isTarget = dragging && drag.overStatus === status.value && drag.application.status !== status.value
          return (
            <section
              key={status.value}
              data-status-column={status.value}
              aria-label={`${status.label} column`}
              className={cn(
                'flex w-72 shrink-0 flex-col rounded-2xl p-3 transition-colors duration-150',
                isTarget ? 'bg-primary-50 ring-2 ring-primary-300 ring-offset-2 ring-offset-canvas' : 'bg-slate-100/70',
              )}
            >
              <header className="mb-3 flex items-center justify-between px-1">
                <StatusBadge status={status.value} />
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-muted shadow-card">{cards.length}</span>
              </header>
              <ul className="flex min-h-16 flex-col gap-2">
                {cards.map((application) => {
                  const lifted = dragging && drag.application.id === application.id
                  return (
                    <li
                      key={application.id}
                      onPointerDown={(event) => onPointerDown(event, application)}
                      className={cn(
                        'group rounded-xl border bg-surface p-3 shadow-card transition-[opacity,box-shadow,border-color] duration-150',
                        lifted ? 'border-dashed border-primary-300 opacity-40' : 'border-line hover:border-slate-300 hover:shadow-raised',
                        !dragging && 'cursor-grab',
                        updatingId === application.id && 'animate-pulse',
                      )}
                    >
                      <CardBody application={application} updatingId={updatingId} onStatusChange={onStatusChange} />
                    </li>
                  )
                })}
                {cards.length === 0 && (
                  <li className={cn('rounded-xl border-2 border-dashed p-4 text-center text-xs transition-colors', isTarget ? 'border-primary-300 text-primary-700' : 'border-slate-300 text-muted')}>
                    {dragging ? 'Drop here' : 'Empty'}
                  </li>
                )}
                {isTarget && cards.length > 0 && (
                  <li aria-hidden="true" className="rounded-xl border-2 border-dashed border-primary-300 p-3 text-center text-xs font-medium text-primary-700">Drop here</li>
                )}
              </ul>
            </section>
          )
        })}
      </div>

      {/* The copy that follows the pointer while dragging. */}
      {dragging && createPortal(
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[70] rotate-2 rounded-xl border border-primary-200 bg-surface p-3 shadow-overlay ring-2 ring-primary-200"
          style={{ left: drag.x - drag.offsetX, top: drag.y - drag.offsetY, width: drag.width }}
        >
          <CardBody application={drag.application} preview />
        </div>,
        document.body,
      )}

      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </>
  )
}

function CardBody({ application, updatingId, onStatusChange, preview = false }) {
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {preview ? (
            <p className="text-sm font-medium text-ink">{application.job_title}</p>
          ) : (
            <Link to={`/applications/${application.id}`} draggable={false} className="focus-ring block rounded text-sm font-medium text-ink hover:text-primary-700">
              {application.job_title}
            </Link>
          )}
          <p className="truncate text-sm text-muted">{application.company.name}</p>
        </div>
        <span
          data-drag-handle
          title="Drag to move"
          className="-mr-1 -mt-0.5 grid size-7 shrink-0 touch-none place-items-center rounded-md text-slate-300 transition-colors group-hover:text-slate-500"
        >
          <GripVertical aria-hidden="true" />
        </span>
      </div>
      {application.location && (
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
          <MapPin aria-hidden="true" /> {application.location}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="shrink-0 whitespace-nowrap text-xs text-muted">{formatDate(application.applied_on)}</span>
        {!preview && (
          <div className="w-32 min-w-0">
            <StatusSelect
              label={`Status for ${application.job_title} at ${application.company.name}`}
              value={application.status}
              disabled={updatingId === application.id}
              onChange={(next) => onStatusChange(application, next)}
            />
          </div>
        )}
      </div>
    </>
  )
}
