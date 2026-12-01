import FormField, { controlClasses } from './FormField'
import { cn } from '../../utils/cn'

export default function Textarea({ id, label, hint, error, required, rows = 4, className, ...rest }) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      {(fieldProps) => (
        <textarea {...fieldProps} rows={rows} {...rest} className={cn(controlClasses(error), 'py-2', className)} />
      )}
    </FormField>
  )
}
