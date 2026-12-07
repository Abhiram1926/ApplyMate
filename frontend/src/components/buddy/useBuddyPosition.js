import { useCallback, useEffect, useRef, useState } from 'react'

/*
  Lets the user drag Buddy anywhere on the screen (mouse, pen or finger), and remembers the spot.

    const drag = useBuddyPosition(launcherRef)
    <button {...drag.handlers} style={drag.style} onClick={() => { if (drag.consumeDrag()) return; ... }}>

  - position is { x, y }: Buddy's top-left corner in pixels, or null for the default bottom-right corner.
  - A press that moves less than DRAG_THRESHOLD px is a normal click (opens the chat).
  - Buddy is kept fully on screen, also when the window is resized.
  - Keyboard: Alt + arrow keys move it, Alt + Home puts it back in the corner.
  - Saved in localStorage (per browser), so Buddy stays where you put it between visits.
*/

const STORAGE_KEY = 'applymate.buddyPosition'
const DRAG_THRESHOLD = 5
const MARGIN = 8
const KEY_STEP = 24

function readSaved() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
    return saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved : null
  } catch {
    return null
  }
}

function save(position) {
  try {
    if (position) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage blocked: Buddy just won't remember the spot */
  }
}

export function clampToViewport({ x, y }, size) {
  const maxX = Math.max(MARGIN, window.innerWidth - size - MARGIN)
  const maxY = Math.max(MARGIN, window.innerHeight - size - MARGIN)
  return { x: Math.min(Math.max(MARGIN, x), maxX), y: Math.min(Math.max(MARGIN, y), maxY) }
}

/*
  Where to open something (the chat window, the greeting bubble) next to Buddy:
  on the side of the screen with more room, aligned with Buddy's outer edge.
*/
export function placeNear(position, size, { width, height, gap = 12 }) {
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const panelWidth = Math.min(width, viewportWidth - MARGIN * 2)
  const centerX = position.x + size / 2
  const left = viewportWidth < 640
    ? MARGIN
    : centerX > viewportWidth / 2
      ? Math.max(MARGIN, position.x + size - panelWidth)
      : Math.min(viewportWidth - panelWidth - MARGIN, position.x)
  const below = position.y + size / 2 < viewportHeight / 2
  const room = below ? viewportHeight - (position.y + size + gap) - MARGIN : position.y - gap - MARGIN
  const style = { left, width: panelWidth, maxHeight: Math.max(220, room) }
  if (height) style.height = Math.min(height, style.maxHeight)
  if (below) style.top = position.y + size + gap
  else style.bottom = viewportHeight - position.y + gap
  return style
}

export default function useBuddyPosition(elementRef) {
  const [position, setPosition] = useState(readSaved)
  const [dragging, setDragging] = useState(false)
  const drag = useRef(null)
  const justDragged = useRef(false)

  const size = () => elementRef.current?.offsetWidth || 80

  // Keep Buddy on screen when the window shrinks (or a saved spot came from a bigger screen).
  useEffect(() => {
    if (!position) return undefined
    function keepInside() {
      setPosition((current) => (current ? clampToViewport(current, size()) : current))
    }
    keepInside()
    window.addEventListener('resize', keepInside)
    return () => window.removeEventListener('resize', keepInside)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position === null])

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return
    const rect = elementRef.current?.getBoundingClientRect()
    if (!rect) return
    if (event.pointerType === 'mouse') event.preventDefault() // no text selection while dragging
    elementRef.current?.focus?.({ preventScroll: true })
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: rect.left, originY: rect.top, moved: false }
    elementRef.current?.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!state.moved) {
      state.moved = true
      setDragging(true)
    }
    setPosition(clampToViewport({ x: state.originX + dx, y: state.originY + dy }, size()))
  }

  function onPointerUp(event) {
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    drag.current = null
    elementRef.current?.releasePointerCapture?.(event.pointerId)
    if (state.moved) {
      justDragged.current = true // the click that follows a drag must not open the chat
      setDragging(false)
      setPosition((current) => {
        save(current)
        return current
      })
    }
  }

  function onKeyDown(event) {
    if (!event.altKey) return
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (event.key === 'Home') {
      event.preventDefault()
      reset()
      return
    }
    if (!steps[event.key]) return
    event.preventDefault()
    const rect = elementRef.current?.getBoundingClientRect()
    const from = position ?? { x: rect?.left ?? 0, y: rect?.top ?? 0 }
    const [sx, sy] = steps[event.key]
    const next = clampToViewport({ x: from.x + sx * KEY_STEP, y: from.y + sy * KEY_STEP }, size())
    setPosition(next)
    save(next)
  }

  const reset = useCallback(() => {
    setPosition(null)
    save(null)
  }, [])

  // Returns true (once) if the click being handled is the end of a drag.
  const consumeDrag = useCallback(() => {
    if (!justDragged.current) return false
    justDragged.current = false
    return true
  }, [])

  return {
    position,
    dragging,
    reset,
    consumeDrag,
    size,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown },
    style: position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined,
  }
}
