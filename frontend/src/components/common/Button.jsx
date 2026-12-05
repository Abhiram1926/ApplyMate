import { Loader2 } from 'lucide-react'
import { cn } from '../../utils/cn'

const VARIANTS = {
  primary: 'bg-primary-600 text-white shadow-sm shadow-primary-600/20 hover:bg-primary-700',
  secondary: 'bg-secondary-600 text-white shadow-sm hover:bg-secondary-700',
  outline: 'border border-line bg-surface text-ink shadow-card hover:border-slate-300 hover:bg-slate-50',
  ghost: 'text-ink hover:bg-slate-100',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700',
  // for buttons placed on the dark brand gradient
  light: 'bg-white text-primary-800 shadow-sm hover:bg-primary-50',
  onDark: 'border border-white/30 bg-white/10 text-white hover:bg-white/20',
}

const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-sm',
  md: 'h-10 gap-2 px-4 text-sm',
  icon: 'size-10', // icon-only button: ALWAYS pass aria-label
}

/*
  <Button variant="primary" leftIcon={Plus} onClick={...}>Add application</Button>
  <Button loading>Saving…</Button>   -> disabled + spinner, so users can't double-submit

  `...rest` forwards any other prop (onClick, aria-label, form, ...) to the real <button>.
  type defaults to "button" because a <button> inside a <form> is "submit" by default,
  which causes accidental form submissions.
*/
export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon: LeftIcon,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'focus-ring inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-all duration-150 active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon className="size-4" aria-hidden="true" />
      )}
      {children}
    </button>
  )
}
