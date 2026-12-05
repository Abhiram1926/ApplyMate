import { useId } from 'react'
import { cn } from '../../utils/cn'

// Shared look for <input>, <select> and <textarea>.
export function controlClasses(hasError) {
  return cn(
    'focus-ring block w-full rounded-lg border bg-surface px-3 text-sm text-ink transition-colors',
    'placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-muted',
    hasError ? 'border-red-500 bg-red-50/30' : 'border-line shadow-card hover:border-slate-300 focus:border-primary-400',
  )
}

/*
  FormField = label + control + hint/error, wired together for screen readers.

  It uses a "render prop": `children` is a FUNCTION. FormField calls it with the
  accessibility props (id, aria-invalid, aria-describedby) and the control spreads them:

    <FormField label="Email" error={errors.email}>
      {(fieldProps) => <input {...fieldProps} />}
    </FormField>

  - htmlFor={id} on the label + id on the input -> clicking the label focuses the input,
    and screen readers announce "Email, edit text".
  - aria-describedby points to the hint/error text so it is read out too.
  - aria-invalid tells assistive tech the value is wrong.
*/
export default function FormField({ id: providedId, label, hint, error, required, children: renderControl }) {
  const generatedId = useId() // unique, stable id like ":r3:" even if the same form renders twice
  const id = providedId ?? generatedId
  const messageId = `${id}-message`
  const message = error || hint

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required && (
          <span className="text-red-600" aria-hidden="true">
            {' '}*
          </span>
        )}
      </label>

      {renderControl({
        id,
        required,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
      })}

      {message && (
        <p id={messageId} className={cn('text-sm', error ? 'text-red-600' : 'text-muted')}>
          {message}
        </p>
      )}
    </div>
  )
}
