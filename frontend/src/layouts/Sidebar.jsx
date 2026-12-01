import { NavLink } from 'react-router-dom'
import { cn } from '../utils/cn'
import { getVisibleSections } from './navigation'

export function BrandMark({ className }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <img src="/favicon.svg" alt="" className="size-8" />
      <span className="text-lg font-semibold tracking-tight text-white">ApplyMate</span>
    </span>
  )
}

/*
  The navigation panel. Used twice by AppLayout: permanently on desktop,
  and inside the slide-in drawer on mobile (onNavigate closes the drawer).

  NavLink is React Router's <Link> that knows whether it matches the current URL,
  so we can style the active page. Navigating with it does NOT reload the page:
  React Router just swaps the component inside <Outlet />.
*/
export default function Sidebar({ onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-primary-950 text-primary-100">
      <div className="flex h-16 shrink-0 items-center px-5">
        <BrandMark />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {getVisibleSections().map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-primary-300/70">
              {section.title}
            </p>
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.label}>{item.to ? <ActiveItem item={item} onNavigate={onNavigate} /> : <PlannedItem item={item} />}</li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <p className="border-t border-white/10 px-5 py-4 text-xs text-primary-300/70">Your AI-powered job search companion</p>
    </div>
  )
}

const itemBase = 'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium'

function ActiveItem({ item, onNavigate }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          itemBase,
          'focus-ring transition-colors',
          isActive ? 'bg-white/10 text-white' : 'text-primary-100/80 hover:bg-white/5 hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-5', isActive ? 'text-accent-400' : 'text-primary-300')} aria-hidden="true" />
          {item.label}
        </>
      )}
    </NavLink>
  )
}

// Not a link: there is nothing to navigate to yet. aria-disabled tells screen readers why it does nothing.
function PlannedItem({ item }) {
  const Icon = item.icon
  return (
    <span
      aria-disabled="true"
      title={`Coming in Phase ${item.phase}`}
      className={cn(itemBase, 'cursor-not-allowed text-primary-100/40')}
    >
      <Icon className="size-5" aria-hidden="true" />
      {item.label}
      <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-200/70">
        Soon
      </span>
    </span>
  )
}
