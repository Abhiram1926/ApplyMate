import { useEffect, useState } from 'react'
import { ChevronRight, Menu, Search } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { findPage } from './navigation'
import UserMenu from './UserMenu'
import NotificationsMenu from './NotificationsMenu'
import CommandPalette from './CommandPalette'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')

/*
  Sticky bar above every page: menu button (mobile), breadcrumb, page search (Ctrl+K),
  notifications and the account menu.
*/
export default function Topbar({ onOpenMenu, menuButtonRef }) {
  const { pathname } = useLocation()
  const page = findPage(pathname)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((value) => !value)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation menu"
        className="focus-ring -ml-2 rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-ink lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="hidden text-muted sm:block">{page?.section ?? 'ApplyMate'}</li>
          {page && (
            <>
              <li aria-hidden="true" className="hidden text-slate-300 sm:block"><ChevronRight className="size-4" /></li>
              <li className="truncate font-semibold text-ink" aria-current="page">{page.label}</li>
            </>
          )}
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search pages"
          className="focus-ring flex h-9 items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 text-sm text-muted transition-colors hover:border-slate-300 hover:text-ink sm:w-56 md:w-64"
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="hidden flex-1 text-left sm:block">Search pages…</span>
          <kbd className="hidden rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium sm:block">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <NotificationsMenu />
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
        <UserMenu />
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  )
}
