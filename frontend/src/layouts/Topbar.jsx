import { Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { findPageTitle } from './navigation'
import UserMenu from './UserMenu'

/*
  Sticky bar above every page. On small screens it shows the menu button
  that opens the sidebar drawer. On the right: the user menu (settings, log out).
*/
export default function Topbar({ onOpenMenu, menuButtonRef }) {
  const { pathname } = useLocation()
  const pageTitle = findPageTitle(pathname)

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation menu"
        className="focus-ring -ml-2 rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-ink lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <p className="text-sm text-muted">
        <span className="lg:hidden font-semibold text-ink">ApplyMate</span>
        {pageTitle && (
          <>
            <span className="lg:hidden" aria-hidden="true">
              {' '}/{' '}
            </span>
            <span className="font-medium text-ink lg:text-muted">{pageTitle}</span>
          </>
        )}
      </p>

      <div className="ml-auto">
        <UserMenu />
      </div>
    </header>
  )
}
