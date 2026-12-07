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
          {tagline && <span className="block truncate text-[11px] font-medium tracking-wide text-white/50">Track · Tailor · Prepare</span>}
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
    <div className="selection-on-dark flex h-full flex-col bg-sidebar text-white">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-white/[0.06]', collapsed ? 'justify-center px-2' : 'px-5')}>
        <BrandMark compact={collapsed} tagline />
      </div>

      <nav
        aria-label="Main"
        className={cn('sidebar-scroll flex-1 space-y-4 overflow-y-auto overflow-x-hidden py-2.5', collapsed ? 'px-2' : 'px-3')}
      >
        {getVisibleSections().map((section) => (
          <div key={section.title}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden="true" />
            ) : (
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/35">{section.title}</p>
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

      <div className={cn('flex shrink-0 items-center gap-2 border-t border-white/[0.08]', collapsed ? 'flex-col px-2 py-3' : 'px-3 py-3')}>
        {user && (
          <Tooltip label={user.full_name} disabled={!collapsed} className={cn(!collapsed && 'min-w-0 flex-1')}>
            <NavLink
              to="/settings"
              onClick={onNavigate}
              aria-label={collapsed ? `Settings for ${user.full_name}` : undefined}
              className={cn('focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-white/[0.06]', collapsed && 'justify-center')}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-400 to-secondary-500 text-[11px] font-semibold text-white" aria-hidden="true">
                {initials(user.full_name)}
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium leading-tight text-white">{user.full_name}</span>
                  <span className="block truncate text-[11px] leading-tight text-white/45">{user.target_role || 'View profile'}</span>
                </span>
              )}
            </NavLink>
          </Tooltip>
        )}
        {onToggleCollapse && (
          <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              {collapsed ? <ChevronsRight className="size-4" aria-hidden="true" /> : <ChevronsLeft className="size-4" aria-hidden="true" />}
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

const itemBase = 'group relative flex select-none items-center gap-3 rounded-lg text-[13.5px] font-medium'

function ActiveItem({ item, onNavigate, collapsed }) {
  const Icon = item.icon
  return (
    <Tooltip label={item.label} disabled={!collapsed} className="w-full">
      <NavLink
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            itemBase,
            'focus-ring w-full transition-colors duration-150',
            collapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-[7px]',
            isActive ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.04)]' : 'text-white/60 hover:bg-white/[0.05] hover:text-white',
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
