import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { initials } from './Sidebar'

/*
  Avatar button + dropdown (Settings, Log out).
  Closes on outside click, on Escape, and after choosing an item.
*/
export default function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!user) return null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${user.full_name}`}
        className="focus-ring flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-slate-100"
      >
        <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-primary-500 to-secondary-600 text-xs font-semibold text-white ring-2 ring-primary-100" aria-hidden="true">
          {initials(user.full_name)}
        </span>
        <span className="hidden max-w-[10rem] truncate text-sm font-medium text-ink md:block">{user.full_name}</span>
        <ChevronDown className="size-4 text-muted" aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-60 animate-pop rounded-xl border border-line bg-surface p-1 shadow-overlay">
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="truncate text-sm font-medium">{user.full_name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="focus-ring mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50">
            <Settings className="size-4 text-muted" aria-hidden="true" /> Settings
          </Link>
          <Link role="menuitem" to="/profile" onClick={() => setOpen(false)} className="focus-ring flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50">
            <UserRound className="size-4 text-muted" aria-hidden="true" /> My profile
          </Link>
          <div className="my-1 h-px bg-slate-100" aria-hidden="true" />
          <button role="menuitem" type="button" onClick={() => { setOpen(false); logout() }} className="focus-ring flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50">
            <LogOut className="size-4" aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  )
}
