import { cn } from '../../utils/cn'

// Grey placeholder shapes shown while data loads, so the layout doesn't jump when it arrives.
export default function Skeleton({ className }) {
  return <div className={cn('skeleton', className)} aria-hidden="true" />
}

export function SkeletonCard({ lines = 3, className }) {
  return (
    <div className={cn('rounded-2xl border border-line bg-surface p-6 shadow-card', className)} aria-hidden="true">
      <Skeleton className="h-4 w-1/3" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: lines }, (_, index) => <Skeleton key={index} className={cn('h-3', index % 2 ? 'w-4/5' : 'w-full')} />)}
      </div>
    </div>
  )
}
