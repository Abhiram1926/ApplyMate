import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../utils/cn'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }

/*
  Accessible modal dialog.

    <Modal open={isOpen} onClose={() => setIsOpen(false)} title="Add company" footer={<Button>Save</Button>}>
      …form…
    </Modal>

  What makes it accessible:
  - role="dialog" + aria-modal + aria-labelledby -> screen readers announce "Add company, dialog".
  - Focus moves INTO the dialog on open, and back to the button that opened it on close.
  - Tab / Shift+Tab are trapped inside the dialog (you can't tab to the page behind it).
  - Escape and clicking the dark backdrop both close it.
  - The page behind can't scroll while it's open.

  createPortal renders the modal at the end of <body>, outside the page's DOM tree,
  so parent styles like overflow:hidden or z-index can't clip it.
*/
export default function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const panelRef = useRef(null)
  const bodyRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  // Keep the latest onClose in a ref. If we put onClose in the effect's dependency list,
  // a parent that passes an inline arrow function would re-run the effect on EVERY render,
  // jumping focus back to the first field while the user types.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return undefined

    const panel = panelRef.current
    const previouslyFocused = document.activeElement
    const firstField = bodyRef.current?.querySelector(FOCUSABLE)
    ;(firstField ?? panel).focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const items = panel.querySelectorAll(FOCUSABLE)
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Cleanup runs when the modal closes or unmounts.
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = originalOverflow
      previouslyFocused?.focus?.()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center"
      // Close only when the press starts on the backdrop itself, not inside the panel.
      onMouseDown={(event) => event.target === event.currentTarget && onCloseRef.current()}
      data-testid="modal-backdrop"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn('flex max-h-[90vh] w-full animate-pop flex-col rounded-2xl border border-line bg-surface shadow-overlay outline-none', SIZES[size])}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-0.5 text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close dialog"
            className="focus-ring -m-1 rounded-lg p-1 text-muted hover:bg-slate-100 hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div ref={bodyRef} className="overflow-y-auto px-6 py-5">
          {children}
        </div>

        {footer && (
          <div className="flex flex-col-reverse gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
