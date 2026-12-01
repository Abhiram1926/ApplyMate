import { useCallback, useState } from 'react'
import { validate } from '../utils/validation'
import { getErrorMessage, getFieldErrors } from '../utils/apiError'

/*
  Shared form logic: values, field errors, a form-level error, submitting state.

    const form = useForm({ email: '', password: '' }, schema)
    <Input name="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} />
    <form onSubmit={form.handleSubmit(async (values) => { await login(values) })}>

  handleSubmit(onValid):
    1. prevents the browser's page reload
    2. validates with the schema; stops if there are errors
    3. runs onValid(values) with submitting=true (disables the submit button)
    4. if the API fails: maps validation details onto fields, or shows a general error
*/
export function useForm(initialValues, schema = {}) {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = useCallback((event) => {
    const { name, value, type, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }, [])

  const setValue = useCallback((name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
  }, [])

  const reset = useCallback((nextValues = initialValues) => {
    setValues(nextValues)
    setErrors({})
    setFormError('')
  }, [initialValues])

  function handleSubmit(onValid, { fieldMap = {} } = {}) {
    return async (event) => {
      event?.preventDefault()
      setFormError('')
      const found = validate(values, schema)
      setErrors(found)
      if (Object.keys(found).length > 0) return

      setSubmitting(true)
      try {
        await onValid(values)
      } catch (error) {
        // API field names (snake_case) -> form field names, e.g. { full_name: 'fullName' }
        const apiFieldErrors = getFieldErrors(error)
        const mapped = Object.fromEntries(
          Object.entries(apiFieldErrors).map(([field, message]) => [fieldMap[field] ?? field, message]),
        )
        const knownFields = Object.keys(mapped).filter((field) => field in values)
        if (knownFields.length > 0) {
          setErrors(Object.fromEntries(knownFields.map((field) => [field, mapped[field]])))
        } else {
          setFormError(getErrorMessage(error))
        }
      } finally {
        setSubmitting(false)
      }
    }
  }

  return { values, errors, formError, submitting, handleChange, setValue, setValues, setErrors, setFormError, reset, handleSubmit }
}
