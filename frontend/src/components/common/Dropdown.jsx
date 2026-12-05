import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../utils/cn'

const GAP = 8 // space between the box and its menu
const MAX_MENU_HEIGHT = 320

/*
  Custom select ("combobox + listbox") used everywhere instead of the native <select>,
  whose menu is drawn by the browser glued to the box and can't be styled.

    <Dropdown value={status} onChange={setStatus} options={[{ value, label }]} aria-label="Status" />

  - Keyboard: Enter / Space / ↓ open; ↑ ↓ Home End move; Enter picks; Esc or Tab closes;
    typing a letter jumps to the next option starting with it.
  - The menu is portalled to <body> with fixed positioning, so dialogs and scroll areas
    can't clip it, and it opens upward when there isn't room below.
  - `...rest` (id, aria-label, aria-invalid, aria-describedby from FormField) goes on the button,
    so <label htmlFor> and screen readers work as with a native select.
*/
export default function Dropdown({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  size = 'md',
  disabled = false,
  invalid = false,
  className,
  menuClassName,
  ...rest
}) {
  const listId = useId()
  const buttonRef = useRef(null)
  const listRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [position, setPosition] = useState(null)
  const typeahead = useRef({ text: '', time: 0 })

  const selectedIndex = options.findIndex((option) => String(option.value) === String(value))
  const selected = options[selectedIndex]

  const place = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    const below = window.innerHeight - rect.bottom - GAP
    const above = rect.top - GAP
    const upward = below < Math.min(MAX_MENU_HEIGHT, options.length * 40 + 8) && above > below
    setPosition({
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(MAX_MENU_HEIGHT, (upward ? above : below) - 8)),
      ...(upward ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
    })
  }, [options.length])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (!buttonRef.current?.contains(event.target) && !listRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true) // true: also scrolls inside containers
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, place])

  // Keep the highlighted option visible while moving with the keyboard.
  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  function openMenu(index = selectedIndex >= 0 ? selectedIndex : 0) {
    if (disabled) return
    setActive(index)
    setOpen(true)
  }

  function choose(index) {
    const option = options[index]
    if (!option || option.disabled) return
    setOpen(false)
    buttonRef.current?.focus()
    if (String(option.value) !== String(value)) onChange(option.value)
  }

  function move(delta) {
    setActive((current) => {
      let next = current
      for (let step = 0; step < options.length; step += 1) {
        next = (next + delta + options.length) % options.length
        if (!options[next].disabled) return next
      }
      return current
    })
  }

  function jumpTo(letter) {
    const now = Date.now()
    const memory = typeahead.current
    memory.text = now - memory.time < 700 ? memory.text + letter : letter
    memory.time = now
    const start = open ? active + (memory.text.length === 1 ? 1 : 0) : selectedIndex + 1
    for (let step = 0; step < options.length; step += 1) {
      const index = (Math.max(start, 0) + step) % options.length
      if (String(options[index].label).toLowerCase().startsWith(memory.text)) {
        if (open) setActive(index)
        else onChange(options[index].value)
        return
      }
    }
  }

  function onKeyDown(event) {
    const { key } = event
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
        event.preventDefault()
        openMenu(key === 'ArrowUp' ? Math.max(selectedIndex - 1, 0) : undefined)
      } else if (key.length === 1 && /\S/.test(key)) {
        jumpTo(key.toLowerCase())
      }
      return
    }
    if (key === 'Escape') {
      event.preventDefault()
      event.stopPropagation() // close the menu, not the dialog around it
      setOpen(false)
    } else if (key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault()
      setActive(key === 'Home' ? 0 : options.length - 1)
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      choose(active)
    } else if (key === 'Tab') {
      setOpen(false)
    } else if (key.length === 1 && /\S/.test(key)) {
      jumpTo(key.toLowerCase())
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        data-value={value ?? ''}
        className={cn(
          'focus-ring flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border bg-surface text-left text-ink shadow-card transition-colors',
          'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-muted',
          size === 'sm' ? 'h-8 px-2.5 text-xs font-medium' : 'h-10 px-3 text-sm',
          invalid ? 'border-red-500' : open ? 'border-primary-400 ring-3 ring-primary-600/15' : 'border-line hover:border-slate-300',
          className,
        )}
        {...rest}
      >
        <span className={cn('truncate', !selected && 'text-slate-400')}>{selected ? selected.label : placeholder}</span>
        <ChevronDown className={cn('shrink-0 text-muted transition-transform duration-150', size === 'sm' ? 'size-3.5' : 'size-4', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && position && createPortal(
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={rest['aria-label']}
          aria-labelledby={rest['aria-label'] ? undefined : rest.id}
          style={{ position: 'fixed', left: position.left, top: position.top, bottom: position.bottom, minWidth: position.width, maxHeight: position.maxHeight }}
          className={cn('z-[70] max-w-[min(32rem,calc(100vw-1rem))] animate-pop overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-1 shadow-overlay', menuClassName)}
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex
            return (
              <li
                key={String(option.value)}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                data-index={index}
                data-value={option.value}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()} // keep focus on the button
                onClick={() => choose(index)}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm',
                  index === active ? 'bg-primary-50 text-primary-800' : 'text-ink',
                  isSelected && 'font-medium',
                  option.disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate" title={String(option.label)}>{option.label}</span>
                  {option.description && <span className="block truncate text-xs font-normal text-muted">{option.description}</span>}
                </span>
                {isSelected && <Check className="size-4 shrink-0 text-primary-600" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>,
        document.body,
      )}
    </>
  )
}
