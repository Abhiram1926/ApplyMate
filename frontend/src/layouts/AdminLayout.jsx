import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, LogOut, Menu, ShieldCheck, X } from 'lucide-react'
import ErrorBoundary from '../components/common/ErrorBoundary'
import Spinner from '../components/common/Spinner'
import { useAuth } from '../hooks/useAuth'
import { cn } from '../utils/cn'
import { BrandMark, initials } from './Sidebar'
import { ADMIN_NAV_SECTIONS, findAdminPage } from './adminNavigation'

/*
  The ADMIN portal shell: its own sidebar, top bar and colors. Nothing here is shared with
  the job seeker layout (no Buddy, no job-search menu, no notifications).
  Below 1024px the sidebar opens as a drawer from the menu button.
*/
export default function AdminLayout() {
  const { pathname } = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const closeButtonRef = useRef(null)
  const page = findAdminPage(pathname)
  const { user } = useAuth()

  useEffect(() => {
    if (!drawerOpen) return undefined
    const menuButton = menuButtonRef.current
    closeButtonRef.current?.focus()
    const onKeyDown = (event) => event.key === 'Escape' && setDrawerOpen(false)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      menuButton?.focus()
    }
  }, [drawerOpen])

  return (
    <div className="min-h-screen bg-slate-50 lg:pl-64">
      <a href="#admin-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <AdminSidebar />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation menu">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/50 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <div className="relative h-full w-72 max-w-[85%] animate-slide-in shadow-overlay">
            <AdminSidebar onNavigate={() => setDrawerOpen(false)} />
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="focus-ring absolute right-3 top-4 rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="focus-ring -ml-2 rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-ink lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex items-center gap-1.5 text-sm">
              <li className="hidden text-muted sm:block">Admin · {page?.section ?? 'Portal'}</li>
              {page && (
                <>
                  <li aria-hidden="true" className="hidden text-slate-300 sm:block"><ChevronRight className="size-4" /></li>
                  <li className="truncate font-semibold text-ink" aria-current="page">{page.label}</li>
                </>
              )}
            </ol>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-amber-200 shadow-sm">
              <ShieldCheck className="size-3.5" aria-hidden="true" /> Administrator
            </span>
            {user && (
              <span title={user.email} className="hidden size-9 place-items-center rounded-full bg-gradient-to-br from-primary-500 to-secondary-600 text-xs font-semibold text-white ring-2 ring-white shadow-sm sm:grid" aria-hidden="true">
                {initials(user.full_name)}
              </span>
            )}
          </div>
        </header>

        <main id="admin-content" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 pt-6 outline-none sm:px-6 lg:px-8 lg:pt-8">
          <ErrorBoundary key={pathname}>
            <div key={pathname} className="animate-rise">
              <Suspense fallback={<Spinner label="Loading page…" />}>
                <Outlet />
              </Suspense>
            </div>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}

function AdminSidebar({ onNavigate }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)

  async function signOut() {
    setLeaving(true)
    await logout()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="selection-on-dark flex h-full flex-col bg-gradient-to-b from-[#0b1020] via-[#0e1430] to-[#0b1020] text-white">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-5">
        <BrandMark />
        <span className="rounded-md bg-amber-300/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">Admin</span>
      </div>

      <nav aria-label="Admin" className="sidebar-scroll flex-1 space-y-4 overflow-y-auto px-3 py-2.5">
        {ADMIN_NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/35">{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'focus-ring group relative flex items-center gap-3 rounded-lg px-3 py-[7px] text-[13.5px] font-medium transition-colors',
                        isActive ? 'bg-gradient-to-r from-amber-300/[0.12] to-white/[0.04] text-white ring-1 ring-inset ring-white/[0.06]' : 'text-white/60 hover:bg-white/[0.05] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span aria-hidden="true" className={cn('absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-amber-300 transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
                        <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-amber-200' : 'text-white/45 group-hover:text-white/80')} aria-hidden="true" />
                        {item.label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/[0.08] p-3">
        {user && (
          <div className="mb-2 flex items-center gap-2.5 px-1.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-300/20 text-[11px] font-semibold text-amber-100" aria-hidden="true">
              {initials(user.full_name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium leading-tight">{user.full_name}</span>
              <span className="block truncate text-[11px] leading-tight text-white/45">{user.email}</span>
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={signOut}
          disabled={leaving}
          className="focus-ring flex w-full items-center gap-3 rounded-lg px-3 py-[7px] text-[13.5px] font-medium text-red-300 transition-colors hover:bg-red-500/10 hover:text-red-200 disabled:opacity-60"
        >
          <LogOut className="size-[18px]" aria-hidden="true" /> {leaving ? 'Signing out…' : 'Logout'}
        </button>
      </div>
    </div>
  )
}
