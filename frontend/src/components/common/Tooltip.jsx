import { cn } from '../../utils/cn'

/*
  CSS-only tooltip for icon buttons and the collapsed sidebar. The trigger keeps its own
  aria-label (the tooltip is visual only), and it appears on hover AND keyboard focus.
*/
export default function Tooltip({ label, side = 'right', children, className, disabled = false }) {
  if (disabled) return children
  return (
    <span className={cn('group/tooltip relative inline-flex', className)}>
      {children}
      <span
        role="presentation"
        className={cn(
          'pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-raised transition-opacity duration-150',
          'group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100',
          side === 'right' && 'left-full top-1/2 ml-3 -translate-y-1/2',
          side === 'bottom' && 'left-1/2 top-full mt-2 -translate-x-1/2',
        )}
      >
        {label}
      </span>
    </span>
  )
}
