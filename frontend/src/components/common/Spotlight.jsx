import { useEffect, useRef } from 'react'

/*
  A soft glow that follows the pointer inside its parent (the parent needs `relative`).
  It writes CSS variables directly, so moving the mouse never re-renders React.
*/
export default function Spotlight({ color = 'rgb(129 140 248 / 0.16)', size = 560 }) {
  const ref = useRef(null)

  useEffect(() => {
    const layer = ref.current
    const parent = layer?.parentElement
    if (!parent || window.matchMedia?.('(pointer: coarse)').matches) return undefined
    function onMove(event) {
      const rect = parent.getBoundingClientRect()
      layer.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
      layer.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
      layer.style.opacity = '1'
    }
    function onLeave() {
      layer.style.opacity = '0'
    }
    parent.addEventListener('pointermove', onMove)
    parent.addEventListener('pointerleave', onLeave)
    return () => {
      parent.removeEventListener('pointermove', onMove)
      parent.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-0 opacity-0 transition-opacity duration-500"
      style={{ background: `radial-gradient(${size}px circle at var(--spot-x, 50%) var(--spot-y, 30%), ${color}, transparent 45%)` }}
    />
  )
}
