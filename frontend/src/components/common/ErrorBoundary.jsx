import { Component } from 'react'
import { AlertTriangle } from 'lucide-react'
import Button from './Button'

/*
  If any component below throws while rendering, React unmounts the WHOLE app
  (a blank white page). An error boundary catches that and shows a fallback instead.

  It must be a class component: there is no hook equivalent of
  getDerivedStateFromError / componentDidCatch yet.
  AppLayout gives it key={pathname}, so navigating to another page resets it.
*/
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    // In production you would send this to a monitoring service (e.g. Sentry).
    console.error('UI crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md py-16 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-red-50 text-red-600">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-semibold">This page ran into a problem</h2>
        <p className="mt-1 text-sm text-muted">Your data is safe. Try reloading the page, or go to another section.</p>
        <Button className="mt-5" onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    )
  }
}
