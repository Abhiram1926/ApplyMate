import FormField, { controlClasses } from './FormField'
import { cn } from '../../utils/cn'

/*
  <Select label="Status" options={[{ value: 'applied', label: 'Applied' }]} placeholder="Choose…" />
  We use the native <select>: keyboard, mobile pickers and screen readers work for free.
*/
export default function Select({ id, label, hint, error, required, options, placeholder, className, ...rest }) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      {(fieldProps) => (
        <select {...fieldProps} {...rest} className={cn(controlClasses(error), 'h-10 pr-8', className)}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  )
}
