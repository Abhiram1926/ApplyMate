import { cn } from '../../utils/cn'

/*
  Composable card pieces:
    <Card>
      <CardHeader title="Recent applications" description="Last 30 days" action={<Button size="sm">View all</Button>} />
      <CardBody>…</CardBody>
    </Card>
*/
export function Card({ className, children, ...rest }) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-surface shadow-sm', className)} {...rest}>
      {children}
    </div>
  )
}

export function CardHeader({ title, description, action, className }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function CardBody({ className, children }) {
  return <div className={cn('p-5', className)}>{children}</div>
}
