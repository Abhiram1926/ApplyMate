import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import ErrorBoundary from '../components/common/ErrorBoundary'
import Spinner from '../components/common/Spinner'

/*
  The shell around every logged-in page:

    ┌────────────┬──────────────────────────────┐
    │            │ Topbar                       │
    │  Sidebar   ├──────────────────────────────┤
    │  (≥1024px) │ <Outlet />  ← current page   │
    └────────────┴──────────────────────────────┘

  Below 1024px (Tailwind's `lg`) the sidebar is hidden and opens as a drawer
  from the menu button. <Outlet /> is where React Router renders the matching child route.
*/
export default function AppLayout() {
  const { pathname } = useLocation()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const closeButtonRef = useRef(null)

  useEffect(() => {
    if (!mobileNavOpen) return undefined
    const menuButton = menuButtonRef.current
    closeButtonRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') setMobileNavOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      menuButton?.focus() // return focus to where the user was
    }
  }, [mobileNavOpen])

  return (
    <div className="min-h-screen lg:pl-64">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileNavOpen(false)} data-testid="drawer-backdrop" />
          <div className="relative h-full w-72 max-w-[85%] shadow-xl">
            <Sidebar onNavigate={() => setMobileNavOpen(false)} />
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="focus-ring absolute right-3 top-4 rounded-lg p-1.5 text-primary-100 hover:bg-white/10"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <Topbar onOpenMenu={() => setMobileNavOpen(true)} menuButtonRef={menuButtonRef} />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {/* key: a new page gets a fresh boundary; Suspense shows a spinner while a page's code downloads */}
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Spinner label="Loading page…" />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
