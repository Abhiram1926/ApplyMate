import { Loader2 } from 'lucide-react'
import { cn } from '../../utils/cn'

// role="status" makes screen readers announce the label ("Loading…") without moving focus.
export default function Spinner({ label = 'Loading…', className }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-muted', className)}>
      <Loader2 className="size-5 animate-spin text-primary-600" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}
