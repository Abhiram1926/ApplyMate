import { cn } from '../../utils/cn'

// Initials tile: we have no company logos, so we never fake one.
export default function CompanyAvatar({ name = '', className }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('') || '?'
  const palette = ['bg-primary-50 text-primary-700', 'bg-sky-50 text-sky-700', 'bg-emerald-50 text-emerald-700', 'bg-amber-50 text-amber-800', 'bg-secondary-50 text-secondary-700', 'bg-rose-50 text-rose-700']
  const tint = palette[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length]
  return <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-xs font-semibold', tint, className)} aria-hidden="true">{letters}</span>
}
