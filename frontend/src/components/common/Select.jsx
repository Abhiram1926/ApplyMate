import FormField from './FormField'
import Dropdown from './Dropdown'

/*
  <Select label="Status" name="status" value={…} onChange={handleChange} options={[{ value: 'applied', label: 'Applied' }]} placeholder="Choose…" />

  A labelled custom dropdown. onChange receives an event-like object ({ target: { name, value } })
  so it plugs into useForm's handleChange exactly like a native <select> did.
  placeholder becomes a real "empty" choice (value ''), as it was with the native select.
*/
export default function Select({ id, label, hint, error, required, options, placeholder, name, value, onChange, className, disabled, ...rest }) {
  const items = placeholder ? [{ value: '', label: placeholder }, ...options] : options
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      {(fieldProps) => (
        <Dropdown
          {...fieldProps}
          {...rest}
          name={name}
          value={value ?? ''}
          options={items}
          placeholder={placeholder}
          disabled={disabled}
          invalid={Boolean(error)}
          className={className}
          onChange={(next) => onChange?.({ target: { name, value: String(next), type: 'select-one' } })}
        />
      )}
    </FormField>
  )
}
