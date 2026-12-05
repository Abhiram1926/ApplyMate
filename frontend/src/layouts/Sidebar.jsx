import { NavLink } from 'react-router-dom'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import Tooltip from '../components/common/Tooltip'
import { useAuth } from '../hooks/useAuth'
import { cn } from '../utils/cn'
import { getVisibleSections } from './navigation'

export function BrandMark({ className, compact = false, tagline = false }) {
  return (
    <span className={cn('flex items-center gap-3', className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary-500 to-secondary-600 shadow-lg shadow-primary-900/40 ring-1 ring-white/15">
        <img src="/favicon.svg" alt="" className="size-6" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="block font-display text-[17px] font-bold leading-tight tracking-tight text-white">ApplyMate</span>
          {tagline && <span className="block truncate text-[11px] font-medium text-white/50">AI job search companion</span>}
        </span>
      )}
    </span>
  )
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

/*
  The navigation panel. Used twice by AppLayout: permanently on desktop (collapsible to an
  icon rail), and inside the slide-in drawer on mobile (onNavigate closes the drawer).

  NavLink is React Router's <Link> that knows whether it matches the current URL,
  so we can style the active page. Navigating with it does NOT reload the page.
*/
export default function Sidebar({ onNavigate, collapsed = false, onToggleCollapse }) {
  const { user } = useAuth()

  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className={cn('flex h-16 shrink-0 items-center', collapsed ? 'justify-center px-2' : 'px-5')}>
        <BrandMark compact={collapsed} tagline />
      </div>

      <nav aria-label="Main" className={cn('flex-1 space-y-6 overflow-y-auto overflow-x-hidden py-4', collapsed ? 'px-2' : 'px-3')}>
        {getVisibleSections().map((section) => (
          <div key={section.title}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden="true" />
            ) : (
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.label}>
                  {item.to ? <ActiveItem item={item} onNavigate={onNavigate} collapsed={collapsed} /> : <PlannedItem item={item} collapsed={collapsed} />}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0 space-y-2 border-t border-white/10', collapsed ? 'p-2' : 'p-3')}>
        {user && !collapsed && (
          <NavLink
            to="/settings"
            onClick={onNavigate}
            className="focus-ring flex items-center gap-3 rounded-xl bg-white/5 p-2.5 transition-colors hover:bg-white/10"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-400 to-secondary-500 text-xs font-semibold text-white" aria-hidden="true">
              {initials(user.full_name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-white">{user.full_name}</span>
              <span className="block truncate text-xs text-white/50">{user.target_role || user.email}</span>
            </span>
          </NavLink>
        )}
        {onToggleCollapse && (
          <Tooltip label="Expand sidebar" disabled={!collapsed}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className={cn(
                'focus-ring flex h-9 items-center gap-2 rounded-lg text-xs font-medium text-white/50 transition-colors hover:bg-white/5 hover:text-white',
                collapsed ? 'w-full justify-center' : 'w-full px-3',
              )}
            >
              {collapsed ? <ChevronsRight className="size-4" aria-hidden="true" /> : <><ChevronsLeft className="size-4" aria-hidden="true" />Collapse</>}
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

const itemBase = 'group relative flex items-center gap-3 rounded-lg text-sm font-medium'

function ActiveItem({ item, onNavigate, collapsed }) {
  const Icon = item.icon
  return (
    <Tooltip label={item.label} disabled={!collapsed} className="w-full">
      <NavLink
        to={item.to}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            itemBase,
            'focus-ring w-full transition-colors duration-150',
            collapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2',
            isActive ? 'bg-white/[0.08] text-white' : 'text-white/60 hover:bg-white/[0.04] hover:text-white',
          )
        }
      >
        {({ isActive }) => (
          <>
            <span
              aria-hidden="true"
              className={cn('absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary-400 transition-opacity', isActive ? 'opacity-100' : 'opacity-0')}
            />
            <Icon
              className={cn('size-[18px] shrink-0 transition-colors', isActive ? 'text-primary-300' : 'text-white/45 group-hover:text-white/80')}
              aria-hidden="true"
            />
            <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
          </>
        )}
      </NavLink>
    </Tooltip>
  )
}

// Not a link: there is nothing to navigate to yet. aria-disabled tells screen readers why it does nothing.
function PlannedItem({ item, collapsed }) {
  const Icon = item.icon
  return (
    <span aria-disabled="true" title={`Coming in Phase ${item.phase}`} className={cn(itemBase, 'cursor-not-allowed px-3 py-2 text-white/30')}>
      <Icon className="size-[18px]" aria-hidden="true" />
      <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
      {!collapsed && <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/50">Soon</span>}
    </span>
  )
}
