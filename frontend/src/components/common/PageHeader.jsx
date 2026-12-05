import { cn } from '../../utils/cn'

/*
  Every page starts with the same header: one <h1>, a short description, optional action buttons.
  icon: an optional Lucide icon shown in a soft brand tile next to the title.
*/
export default function PageHeader({ title, description, actions, icon: Icon, eyebrow, className }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="flex min-w-0 items-start gap-4">
        {Icon && (
          <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600 ring-1 ring-primary-100 sm:grid">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary-600">{eyebrow}</p>}
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-muted sm:text-[15px]">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
