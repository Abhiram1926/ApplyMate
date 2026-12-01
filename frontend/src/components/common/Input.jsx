import FormField, { controlClasses } from './FormField'
import { cn } from '../../utils/cn'

// <Input label="Email" type="email" value={email} onChange={...} error={errors.email} required />
export default function Input({ id, label, hint, error, required, className, ...rest }) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      {(fieldProps) => <input {...fieldProps} {...rest} className={cn(controlClasses(error), 'h-10', className)} />}
    </FormField>
  )
}
