import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ToastContext } from './ToastContext'
import ToastViewport from '../components/common/ToastViewport'

const DEFAULT_DURATION_MS = 4000

/*
  Owns the list of visible toasts. Wrap the app once:  <ToastProvider><App /></ToastProvider>
  Then anywhere:  const { showToast } = useToast();  showToast({ title: 'Saved', tone: 'success' })
*/
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextIdRef = useRef(1)
  const timersRef = useRef(new Map()) // toast id -> timeout id, so we can cancel timers

  const dismissToast = useCallback((id) => {
    clearTimeout(timersRef.current.get(id))
    timersRef.current.delete(id)
    // Functional update: compute the new list from the LATEST list,
    // which is safe even if several toasts are dismissed at the same moment.
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback(
    ({ title, description, tone = 'success', duration = DEFAULT_DURATION_MS }) => {
      const id = nextIdRef.current++
      setToasts((current) => [...current, { id, title, description, tone }])
      if (duration > 0) {
        timersRef.current.set(id, setTimeout(() => dismissToast(id), duration))
      }
      return id
    },
    [dismissToast],
  )

  // Cancel pending timers if the provider unmounts.
  useEffect(() => {
    const timers = timersRef.current
    return () => timers.forEach((timerId) => clearTimeout(timerId))
  }, [])

  // useMemo keeps the same object between renders, so consumers don't re-render needlessly.
  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  )
}
