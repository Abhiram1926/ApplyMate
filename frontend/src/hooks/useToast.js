import { useContext } from 'react'
import { ToastContext } from '../context/ToastContext'

/*
  A custom hook = a function starting with "use" that calls other hooks.
  It hides HOW toasts work; components just call showToast().
  The error makes a missing <ToastProvider> obvious instead of failing with "cannot read properties of null".
*/
export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used inside <ToastProvider>')
  }
  return context
}
