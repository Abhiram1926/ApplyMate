import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import FormField, { controlClasses } from './FormField'
import { cn } from '../../utils/cn'

// Password field with a show/hide toggle. Same props as <Input>.
export default function PasswordInput({ id, label, hint, error, required, className, ...rest }) {
  const [visible, setVisible] = useState(false)
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      {(fieldProps) => (
        <div className="relative">
          <input {...fieldProps} {...rest} type={visible ? 'text' : 'password'} className={cn(controlClasses(error), 'h-10 pr-11', className)} />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="focus-ring absolute inset-y-0 right-1 my-auto grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-slate-100 hover:text-ink"
          >
            {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </FormField>
  )
}
