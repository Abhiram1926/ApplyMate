import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import ErrorBoundary from '../components/common/ErrorBoundary'
import Spinner from '../components/common/Spinner'
import Buddy from '../components/buddy/Buddy'
import AnnouncementBanner from '../components/common/AnnouncementBanner'
import { cn } from '../utils/cn'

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
const COLLAPSE_KEY = 'applymate.sidebarCollapsed'

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false // storage blocked (private mode): just start expanded
  }
}

export default function AppLayout() {
  const { pathname } = useLocation()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)

  function toggleCollapsed() {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1')
      } catch {
        // not critical: the choice just won't be remembered
      }
      return !value
    })
  }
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
    <div className={cn('min-h-screen transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block', collapsed ? 'w-[76px]' : 'w-64')}>
        <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/50 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} data-testid="drawer-backdrop" />
          <div className="relative h-full w-72 max-w-[85%] animate-slide-in shadow-overlay">
            <Sidebar onNavigate={() => setMobileNavOpen(false)} />
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="focus-ring absolute right-3 top-4 rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <Topbar onOpenMenu={() => setMobileNavOpen(true)} menuButtonRef={menuButtonRef} />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-8 lg:pt-8">
          <AnnouncementBanner />
          {/* key: a new page gets a fresh boundary; Suspense shows a spinner while a page's code downloads */}
          <ErrorBoundary key={pathname}>
            <div key={pathname} className="animate-rise">
            <Suspense fallback={<Spinner label="Loading page…" />}>
              <Outlet />
            </Suspense>
            </div>
          </ErrorBoundary>
        </main>
      </div>
      <Buddy />
    </div>
  )
}
